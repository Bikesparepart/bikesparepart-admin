'use client';

import { useQuery } from '@tanstack/react-query';
import { Download, Loader2, ShoppingCart } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { toast } from 'sonner';
import { FilterBar, SearchInput, SelectFilter } from '@/components/common/filters';
import { EmptyState, PageHeader, RequirePermission, TableState } from '@/components/common/page';
import { Pagination } from '@/components/common/pagination';
import { SortableHead } from '@/components/common/sortable-head';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useListState } from '@/hooks/use-list-state';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime, formatMoney, fromDateInput, humanize } from '@/lib/format';
import { dateStamp, downloadCsv } from '@/lib/spreadsheet';
import { ORDER_STATUSES, PAYMENT_METHODS, PAYMENT_STATUSES, type OrderListItem, type Paginated } from '@/types/api';

function OrdersTable() {
  // The dashboard links here with ?status=PLACED.
  const urlStatus = useSearchParams().get('status') ?? '';
  const status = (ORDER_STATUSES as readonly string[]).includes(urlStatus) ? urlStatus : '';
  const list = useListState({ status, paymentStatus: '', paymentMethod: '' });
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const params = { ...list.params, sortOrder: list.sort?.order ?? 'desc', sortBy: undefined, from: fromDateInput(from), to: fromDateInput(to, true) };
  const query = useQuery({ queryKey: ['orders', params], queryFn: () => api.get<Paginated<OrderListItem>>('orders', params), placeholderData: (p) => p });
  const [exporting, setExporting] = useState(false);
  const rows = query.data?.data ?? [];

  async function exportCsv() {
    setExporting(true);
    try {
      const out: OrderListItem[] = [];
      for (let page = 1; page <= 25; page++) {
        const res = await api.get<Paginated<OrderListItem>>('orders', { ...params, page, limit: 200 });
        out.push(...res.data);
        if (page >= res.meta.totalPages) break;
      }
      downloadCsv(
        `orders-${dateStamp()}.csv`,
        out.map((o) => ({
          order_code: o.orderCode,
          created_at: o.createdAt,
          customer: o.customer.fullName,
          mobile: o.customer.mobileNumber,
          status: o.status,
          payment_status: o.paymentStatus,
          payment_method: o.paymentMethod,
          delivery: o.deliverySpeed,
          items: o.itemCount,
          coupon: o.promoCode ?? '',
          discount: o.discount,
          total: o.total,
        })),
      );
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Orders"
        description="Orders from the mobile app and website. Payment status is set only by the payment system, never from here."
        actions={
          <Button variant="outline" onClick={() => void exportCsv()} disabled={exporting}>
            {exporting ? <Loader2 className="animate-spin" /> : <Download />} Export CSV
          </Button>
        }
      />
      <div className="rounded-lg border bg-card">
        <FilterBar>
          <SearchInput value={list.search} onChange={list.setSearch} placeholder="Order code, customer, mobile" />
          <SelectFilter value={list.filters.status} onChange={(v) => list.setFilter('status', v)} options={ORDER_STATUSES.map((s) => ({ value: s, label: humanize(s) }))} allLabel="Any status" className="sm:w-36" />
          <SelectFilter value={list.filters.paymentStatus} onChange={(v) => list.setFilter('paymentStatus', v)} options={PAYMENT_STATUSES.map((s) => ({ value: s, label: humanize(s) }))} allLabel="Any payment" className="sm:w-36" />
          <SelectFilter value={list.filters.paymentMethod} onChange={(v) => list.setFilter('paymentMethod', v)} options={PAYMENT_METHODS.map((s) => ({ value: s, label: humanize(s) }))} allLabel="Any method" className="sm:w-36" />
          <Input type="date" aria-label="From date" value={from} onChange={(e) => { setFrom(e.target.value); list.setPage(1); }} className="w-40" />
          <Input type="date" aria-label="To date" value={to} onChange={(e) => { setTo(e.target.value); list.setPage(1); }} className="w-40" />
        </FilterBar>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order</TableHead>
                <SortableHead field="createdAt" sort={list.sort ?? { by: 'createdAt', order: 'desc' }} onSort={list.toggleSort}>
                  Placed
                </SortableHead>
                <TableHead>Customer</TableHead>
                <TableHead className="text-right">Items</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead>Payment</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableState isLoading={query.isLoading} error={query.error} isEmpty={rows.length === 0} columns={7} onRetry={() => void query.refetch()} empty={<EmptyState icon={ShoppingCart} title={list.isFiltered || from || to ? 'No orders match' : 'No orders yet'} />} />
              {rows.map((o) => (
                <TableRow key={o.id}>
                  <TableCell>
                    <Link href={`/orders/${o.id}`} className="font-mono text-sm font-medium hover:underline">
                      {o.orderCode}
                    </Link>
                    {o.deliverySpeed === 'EXPRESS' ? <span className="ml-2 text-xs text-amber-600">Express</span> : null}
                  </TableCell>
                  <TableCell className="text-xs whitespace-nowrap">{formatDateTime(o.createdAt)}</TableCell>
                  <TableCell>
                    <span className="block">{o.customer.fullName}</span>
                    <span className="block text-xs text-muted-foreground">{o.customer.mobileNumber}</span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{o.itemCount}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatMoney(o.total)}
                    {o.promoCode ? <span className="block font-mono text-xs text-muted-foreground">{o.promoCode}</span> : null}
                  </TableCell>
                  <TableCell className="text-xs">
                    <StatusBadge status={o.paymentStatus} />
                    <span className="ml-1 text-muted-foreground">{humanize(o.paymentMethod)}</span>
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={o.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <Pagination meta={query.data?.meta} onPageChange={list.setPage} onLimitChange={list.setLimit} />
      </div>
    </>
  );
}

export default function OrdersPage() {
  return (
    <RequirePermission permissions={['orders.read']}>
      <Suspense>
        <OrdersTable />
      </Suspense>
    </RequirePermission>
  );
}
