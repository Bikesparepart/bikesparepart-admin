'use client';

import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, ScrollText, X } from 'lucide-react';
import { Fragment, useState } from 'react';
import { FilterBar, SearchInput, SelectFilter } from '@/components/common/filters';
import { EmptyState, PageHeader, RequirePermission, TableState } from '@/components/common/page';
import { Pagination } from '@/components/common/pagination';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useListState } from '@/hooks/use-list-state';
import { useSession } from '@/hooks/use-session';
import { api } from '@/lib/api';
import { formatDateTime, fromDateInput } from '@/lib/format';
import type { AdminUser, AuditLogEntry, Paginated } from '@/types/api';

/** Entity types the API writes to the audit log (see the backend's AuditService callers). */
const ENTITY_TYPES = [
  { value: 'SparePart', label: 'Products, prices & stock' },
  { value: 'BikeBrand', label: 'Brands' },
  { value: 'BikeModel', label: 'Bike models' },
  { value: 'AssemblyCategory', label: 'Categories' },
  { value: 'PartFitment', label: 'Fitment' },
  { value: 'ScheduledPrice', label: 'Scheduled prices' },
  { value: 'Coupon', label: 'Coupons' },
  { value: 'Promotion', label: 'Promotions' },
  { value: 'Order', label: 'Orders' },
  { value: 'User', label: 'Customers' },
  { value: 'AdminUser', label: 'Admin users' },
];

/** Action prefixes; the API filters with "starts with". */
const ACTION_AREAS = [
  { value: 'product.', label: 'Product' },
  { value: 'pricing.', label: 'Pricing' },
  { value: 'inventory.', label: 'Inventory' },
  { value: 'fitment.', label: 'Fitment' },
  { value: 'brand.', label: 'Brand' },
  { value: 'model.', label: 'Model' },
  { value: 'category.', label: 'Category' },
  { value: 'coupon.', label: 'Coupon' },
  { value: 'promotion.', label: 'Promotion' },
  { value: 'order.', label: 'Order' },
  { value: 'admin_user.', label: 'Admin user' },
  { value: 'admin.', label: 'Admin sign-in' },
];

function ChangesView({ changes }: { changes: unknown }) {
  if (changes === null || changes === undefined) return <p className="text-xs text-muted-foreground">No field-level changes were recorded for this action.</p>;
  return <pre className="max-h-80 overflow-auto rounded-md bg-muted p-3 text-xs leading-relaxed">{JSON.stringify(changes, null, 2)}</pre>;
}

function AuditTable() {
  const { can } = useSession();
  const list = useListState({ entityType: '', action: '', adminId: '' });
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [adminName, setAdminName] = useState('');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const params = { ...list.params, sortBy: undefined, sortOrder: undefined, from: fromDateInput(from), to: fromDateInput(to, true) };
  const query = useQuery({
    queryKey: ['audit-logs', params],
    queryFn: () => api.get<Paginated<AuditLogEntry>>('audit-logs', params),
    placeholderData: (p) => p,
  });
  const canListAdmins = can('admins.manage');
  const admins = useQuery({
    queryKey: ['admin-users', 'all'],
    queryFn: () => api.get<Paginated<AdminUser>>('users', { limit: 200 }),
    enabled: canListAdmins,
    staleTime: 60_000,
  });
  const rows = query.data?.data ?? [];

  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function filterByAdmin(admin: { id: string; fullName: string }) {
    setAdminName(admin.fullName);
    list.setFilter('adminId', admin.id);
  }

  const adminOptions = (admins.data?.data ?? []).map((a) => ({ value: a.id, label: a.fullName }));
  const filtered = list.isFiltered || Boolean(from || to);

  return (
    <>
      <PageHeader
        title="Audit logs"
        description="Every change made through the admin API is recorded here with the admin, time and IP address. Entries cannot be edited or deleted."
      />
      <div className="rounded-lg border bg-card">
        <FilterBar>
          <SearchInput value={list.search} onChange={list.setSearch} placeholder="Search summary" />
          <SelectFilter value={list.filters.entityType} onChange={(v) => list.setFilter('entityType', v)} options={ENTITY_TYPES} allLabel="Any record type" className="sm:w-48" />
          <SelectFilter value={list.filters.action} onChange={(v) => list.setFilter('action', v)} options={ACTION_AREAS} allLabel="Any action" className="sm:w-40" />
          {canListAdmins ? (
            <SelectFilter value={list.filters.adminId} onChange={(v) => list.setFilter('adminId', v)} options={adminOptions} allLabel="Any admin" className="sm:w-44" />
          ) : list.filters.adminId ? (
            <Badge variant="secondary" className="gap-1">
              Admin: {adminName || 'selected'}
              <button type="button" aria-label="Clear admin filter" onClick={() => list.setFilter('adminId', '')}>
                <X className="size-3" />
              </button>
            </Badge>
          ) : null}
          <Input type="date" aria-label="From date" value={from} onChange={(e) => { setFrom(e.target.value); list.setPage(1); }} className="w-40" />
          <Input type="date" aria-label="To date" value={to} onChange={(e) => { setTo(e.target.value); list.setPage(1); }} className="w-40" />
          {filtered ? (
            <Button variant="ghost" size="sm" onClick={() => { list.reset(); setFrom(''); setTo(''); }}>
              Clear filters
            </Button>
          ) : null}
        </FilterBar>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8" />
                <TableHead>When</TableHead>
                <TableHead>Admin</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Summary</TableHead>
                <TableHead>Record</TableHead>
                <TableHead>IP address</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableState
                isLoading={query.isLoading}
                error={query.error}
                isEmpty={rows.length === 0}
                columns={7}
                onRetry={() => void query.refetch()}
                empty={<EmptyState icon={ScrollText} title={filtered ? 'No entries match' : 'No audit entries yet'} description={filtered ? 'Try a wider date range or fewer filters.' : 'Changes made in the portal will appear here.'} />}
              />
              {rows.map((entry) => {
                const open = expanded.has(entry.id);
                return (
                  <Fragment key={entry.id}>
                    <TableRow>
                      <TableCell>
                        <Button variant="ghost" size="icon-sm" aria-label={open ? 'Hide changes' : 'Show changes'} aria-expanded={open} onClick={() => toggle(entry.id)}>
                          {open ? <ChevronDown /> : <ChevronRight />}
                        </Button>
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap">{formatDateTime(entry.createdAt)}</TableCell>
                      <TableCell>
                        {entry.admin ? (
                          <button type="button" className="text-left hover:underline" title="Show only this admin's actions" onClick={() => filterByAdmin(entry.admin!)}>
                            <span className="block text-sm">{entry.admin.fullName}</span>
                            <span className="block text-xs text-muted-foreground">{entry.admin.email}</span>
                          </button>
                        ) : (
                          <span className="text-xs text-muted-foreground">System / removed admin</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{entry.action}</code>
                      </TableCell>
                      <TableCell className="max-w-md text-sm">{entry.summary}</TableCell>
                      <TableCell className="text-xs">
                        <span className="block">{ENTITY_TYPES.find((t) => t.value === entry.entityType)?.label ?? entry.entityType}</span>
                        {entry.entityId ? <span className="block font-mono text-muted-foreground">{entry.entityId}</span> : null}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">{entry.ipAddress ?? '—'}</TableCell>
                    </TableRow>
                    {open ? (
                      <TableRow className="bg-muted/30 hover:bg-muted/30">
                        <TableCell />
                        <TableCell colSpan={6}>
                          <ChangesView changes={entry.changes} />
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        </div>
        <Pagination meta={query.data?.meta} onPageChange={list.setPage} onLimitChange={list.setLimit} />
      </div>
    </>
  );
}

export default function AuditLogsPage() {
  return (
    <RequirePermission permissions={['audit.read']}>
      <AuditTable />
    </RequirePermission>
  );
}
