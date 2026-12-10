'use client';

import { useQuery } from '@tanstack/react-query';
import { BadgePercent, Download, Loader2, Plus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { FilterBar, SearchInput, SelectFilter } from '@/components/common/filters';
import { EmptyState, PageHeader, RequirePermission, TableState } from '@/components/common/page';
import { Pagination } from '@/components/common/pagination';
import { StatusBadge } from '@/components/common/status-badge';
import { SCOPE_LABEL } from '@/components/marketing/scope-editor';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useListState } from '@/hooks/use-list-state';
import { useSession } from '@/hooks/use-session';
import { api, errorMessage } from '@/lib/api';
import { formatDate, formatNumber, humanize } from '@/lib/format';
import { describeDiscount } from '@/lib/marketing';
import { dateStamp, downloadCsv } from '@/lib/spreadsheet';
import { COUPON_STATES, type Coupon, type Paginated } from '@/types/api';

function CouponsTable() {
  const { can } = useSession();
  const list = useListState({ state: '' });
  const query = useQuery({ queryKey: ['coupons', list.params], queryFn: () => api.get<Paginated<Coupon>>('coupons', list.params), placeholderData: (p) => p });
  const [exporting, setExporting] = useState(false);
  const rows = query.data?.data ?? [];

  async function exportCsv() {
    setExporting(true);
    try {
      const out: Coupon[] = [];
      for (let page = 1; page <= 25; page++) {
        const res = await api.get<Paginated<Coupon>>('coupons', { ...list.params, page, limit: 200 });
        out.push(...res.data);
        if (page >= res.meta.totalPages) break;
      }
      downloadCsv(
        `coupons-${dateStamp()}.csv`,
        out.map((c) => ({
          code: c.code,
          campaign: c.campaignName,
          type: c.discountType,
          value: c.discountValue,
          min_order: c.minOrderValue,
          max_discount: c.maxDiscount ?? '',
          scope: c.scope,
          starts_at: c.startsAt ?? '',
          ends_at: c.endsAt ?? '',
          usage_limit: c.usageLimit ?? '',
          per_customer_limit: c.perCustomerLimit ?? '',
          redemptions: c.redemptionCount,
          state: c.state,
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
        title="Coupons"
        description="Codes customers enter at checkout on mobile and web. One coupon per order; validated and redeemed by the server."
        actions={
          <>
            <Button variant="outline" onClick={() => void exportCsv()} disabled={exporting}>
              {exporting ? <Loader2 className="animate-spin" /> : <Download />} Export CSV
            </Button>
            {can('marketing.write') ? (
              <Button asChild>
                <Link href="/coupons/new">
                  <Plus /> New coupon
                </Link>
              </Button>
            ) : null}
          </>
        }
      />
      <div className="rounded-lg border bg-card">
        <FilterBar>
          <SearchInput value={list.search} onChange={list.setSearch} placeholder="Code or campaign" />
          <SelectFilter value={list.filters.state} onChange={(v) => list.setFilter('state', v)} options={COUPON_STATES.map((s) => ({ value: s, label: humanize(s) }))} allLabel="All except archived" />
        </FilterBar>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Code</TableHead>
              <TableHead>Campaign</TableHead>
              <TableHead>Discount</TableHead>
              <TableHead>Applies to</TableHead>
              <TableHead>Validity</TableHead>
              <TableHead className="text-right">Used</TableHead>
              <TableHead>State</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState
              isLoading={query.isLoading}
              error={query.error}
              isEmpty={rows.length === 0}
              columns={7}
              onRetry={() => void query.refetch()}
              empty={<EmptyState icon={BadgePercent} title={list.isFiltered ? 'No coupons match' : 'No coupons yet'} description="Create a coupon to run a discount campaign." />}
            />
            {rows.map((c) => (
              <TableRow key={c.id}>
                <TableCell>
                  <Link href={`/coupons/${c.id}`} className="font-mono font-medium hover:underline">
                    {c.code}
                  </Link>
                </TableCell>
                <TableCell className="max-w-56 truncate">{c.campaignName}</TableCell>
                <TableCell className="text-sm">{describeDiscount(c)}</TableCell>
                <TableCell className="text-sm">{SCOPE_LABEL[c.scope]}</TableCell>
                <TableCell className="text-xs whitespace-nowrap">
                  {c.startsAt ? formatDate(c.startsAt) : 'Now'} – {c.endsAt ? formatDate(c.endsAt) : 'no end'}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatNumber(c.redemptionCount)}
                  {c.usageLimit ? <span className="text-muted-foreground"> / {formatNumber(c.usageLimit)}</span> : null}
                </TableCell>
                <TableCell>
                  <StatusBadge status={c.state} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Pagination meta={query.data?.meta} onPageChange={list.setPage} onLimitChange={list.setLimit} />
      </div>
    </>
  );
}

export default function CouponsPage() {
  return (
    <RequirePermission permissions={['marketing.read']}>
      <CouponsTable />
    </RequirePermission>
  );
}
