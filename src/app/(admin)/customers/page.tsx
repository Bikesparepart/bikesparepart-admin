'use client';

import { useQuery } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import Link from 'next/link';
import { FilterBar, SearchInput, SelectFilter } from '@/components/common/filters';
import { EmptyState, PageHeader, RequirePermission, TableState } from '@/components/common/page';
import { Pagination } from '@/components/common/pagination';
import { StatusBadge } from '@/components/common/status-badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useListState } from '@/hooks/use-list-state';
import { api } from '@/lib/api';
import { formatDate, formatMoney, formatNumber } from '@/lib/format';
import type { CustomerListItem, Paginated } from '@/types/api';

function CustomersTable() {
  const list = useListState({ status: '' });
  const params = { ...list.params, sortOrder: 'desc' };
  const query = useQuery({ queryKey: ['customers', params], queryFn: () => api.get<Paginated<CustomerListItem>>('customers', params), placeholderData: (p) => p });
  const rows = query.data?.data ?? [];
  return (
    <>
      <PageHeader title="Customers" description="Mechanics and riders registered in the mobile app. Contact details are visible only to roles with customer access." />
      <div className="rounded-lg border bg-card">
        <FilterBar>
          <SearchInput value={list.search} onChange={list.setSearch} placeholder="Name, mobile or workshop" />
          <SelectFilter value={list.filters.status} onChange={(v) => list.setFilter('status', v)} options={[{ value: 'active', label: 'Active' }, { value: 'disabled', label: 'Disabled' }]} allLabel="All accounts" />
        </FilterBar>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Customer</TableHead>
              <TableHead>Workshop</TableHead>
              <TableHead className="text-right">Orders</TableHead>
              <TableHead className="text-right">Spent</TableHead>
              <TableHead>Last order</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead>Account</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState isLoading={query.isLoading} error={query.error} isEmpty={rows.length === 0} columns={7} onRetry={() => void query.refetch()} empty={<EmptyState icon={Users} title={list.isFiltered ? 'No customers match' : 'No customers yet'} />} />
            {rows.map((c) => (
              <TableRow key={c.id}>
                <TableCell>
                  <Link href={`/customers/${c.id}`} className="font-medium hover:underline">
                    {c.fullName}
                  </Link>
                  <span className="block text-xs text-muted-foreground">{c.mobileNumber}</span>
                </TableCell>
                <TableCell className="text-sm">{c.workshopName ?? '—'}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(c.orderCount)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatMoney(c.totalSpent)}</TableCell>
                <TableCell className="text-xs">{formatDate(c.lastOrderAt)}</TableCell>
                <TableCell className="text-xs">{formatDate(c.createdAt)}</TableCell>
                <TableCell>
                  <StatusBadge status={c.isActive ? 'active' : 'disabled'} />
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

export default function CustomersPage() {
  return (
    <RequirePermission permissions={['customers.read']}>
      <CustomersTable />
    </RequirePermission>
  );
}
