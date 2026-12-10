'use client';

import { useQuery } from '@tanstack/react-query';
import { Ban, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { DetailList, EmptyState, ErrorState, PageHeader, RequirePermission, Section, StatCard } from '@/components/common/page';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAction } from '@/hooks/use-action';
import { useSession } from '@/hooks/use-session';
import { api } from '@/lib/api';
import { formatDate, formatDateTime, formatMoney, formatNumber } from '@/lib/format';
import type { CustomerDetail } from '@/types/api';

function CustomerDetailView() {
  const { id } = useParams<{ id: string }>();
  const { can } = useSession();
  const query = useQuery({ queryKey: ['customers', id], queryFn: () => api.get<CustomerDetail>(`customers/${id}`) });
  const [confirm, setConfirm] = useState(false);
  const setActive = useAction((isActive: boolean) => api.post<CustomerDetail>(`customers/${id}/status`, { isActive }), {
    success: (_r, a) => (a ? 'Account enabled' : 'Account disabled'),
    invalidate: [['customers']],
  });

  if (query.isLoading) return <Skeleton className="h-96 w-full" />;
  if (query.error || !query.data) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const c = query.data;
  return (
    <>
      <PageHeader
        title={c.fullName}
        description={
          <span className="flex items-center gap-2">
            <StatusBadge status={c.isActive ? 'active' : 'disabled'} /> Joined {formatDate(c.createdAt)}
          </span>
        }
        actions={
          can('customers.write') ? (
            c.isActive ? (
              <Button variant="destructive" onClick={() => setConfirm(true)}>
                <Ban /> Disable account
              </Button>
            ) : (
              <Button onClick={() => setActive.mutate(true)} disabled={setActive.isPending}>
                <CheckCircle2 /> Enable account
              </Button>
            )
          ) : null
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Orders" value={formatNumber(c.orderCount)} hint="Excluding cancelled" />
        <StatCard label="Total spent" value={formatMoney(c.totalSpent)} />
        <StatCard label="Last order" value={<span className="text-base">{formatDate(c.lastOrderAt)}</span>} />
        <StatCard label="Bikes in garage" value={formatNumber(c.garage.length)} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="grid content-start gap-6">
          <Section title="Contact">
            <DetailList
              items={[
                { label: 'Mobile', value: c.mobileNumber },
                { label: 'Workshop', value: c.workshopName ?? '—' },
              ]}
            />
          </Section>
          <Section title="Garage">
            {c.garage.length === 0 ? (
              <p className="text-sm text-muted-foreground">No bikes saved.</p>
            ) : (
              <ul className="grid gap-2 text-sm">
                {c.garage.map((g) => (
                  <li key={g.id}>
                    {g.bike}
                    {g.variant ? <span className="text-muted-foreground"> · {g.variant}</span> : null}
                    {g.nickname ? <span className="text-muted-foreground"> ({g.nickname})</span> : null}
                    {g.isPrimary ? <StatusBadge status="primary" label="Primary" tone="info" className="ml-2" /> : null}
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
        <Section title="Recent orders" className="lg:col-span-2">
          {c.orders.length === 0 ? (
            <EmptyState title="No orders yet" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order</TableHead>
                  <TableHead>Placed</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Payment</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {c.orders.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell>
                      {can('orders.read') ? (
                        <Link href={`/orders/${o.id}`} className="font-mono text-sm hover:underline">
                          {o.orderCode}
                        </Link>
                      ) : (
                        <span className="font-mono text-sm">{o.orderCode}</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs">{formatDateTime(o.createdAt)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(o.total)}</TableCell>
                    <TableCell>
                      <StatusBadge status={o.paymentStatus} />
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={o.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Section>
      </div>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Disable ${c.fullName}'s account?`}
        description="They can no longer sign in, and their current session ends at the next token refresh. Orders are kept. You can enable the account again."
        confirmLabel="Disable"
        destructive
        onConfirm={() => setActive.mutateAsync(false)}
      />
    </>
  );
}

export default function CustomerDetailPage() {
  return (
    <RequirePermission permissions={['customers.read']}>
      <CustomerDetailView />
    </RequirePermission>
  );
}
