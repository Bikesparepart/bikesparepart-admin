'use client';

import { useQuery } from '@tanstack/react-query';
import { Archive, Copy, Loader2, Pause, Play, RotateCcw, Ticket } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { Field } from '@/components/common/filters';
import { EmptyState, ErrorState, PageHeader, RequirePermission, Section, StatCard, TableState } from '@/components/common/page';
import { Pagination } from '@/components/common/pagination';
import { StatusBadge } from '@/components/common/status-badge';
import { COUPON_CODE_RULE, CouponForm } from '@/components/marketing/coupon-form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAction } from '@/hooks/use-action';
import { useListState } from '@/hooks/use-list-state';
import { useSession } from '@/hooks/use-session';
import { api } from '@/lib/api';
import { formatDateTime, formatMoney, formatNumber } from '@/lib/format';
import { describeDiscount } from '@/lib/marketing';
import type { CouponDetail, CouponRedemption, Paginated } from '@/types/api';

function Redemptions({ couponId }: { couponId: string }) {
  const list = useListState({});
  const query = useQuery({
    queryKey: ['coupons', couponId, 'redemptions', list.params],
    queryFn: () => api.get<Paginated<CouponRedemption>>(`coupons/${couponId}/redemptions`, { page: list.page, limit: list.limit }),
    placeholderData: (p) => p,
  });
  const { can } = useSession();
  const rows = query.data?.data ?? [];
  return (
    <Section title="Redemptions" description="Released redemptions belong to cancelled orders and no longer count towards limits.">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>When</TableHead>
            <TableHead>Order</TableHead>
            <TableHead>Customer</TableHead>
            <TableHead className="text-right">Order total</TableHead>
            <TableHead className="text-right">Discount</TableHead>
            <TableHead>State</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableState isLoading={query.isLoading} error={query.error} isEmpty={rows.length === 0} columns={6} empty={<EmptyState icon={Ticket} title="Not redeemed yet" />} />
          {rows.map((r) => (
            <TableRow key={r.id} className={r.released ? 'text-muted-foreground' : undefined}>
              <TableCell className="text-xs whitespace-nowrap">{formatDateTime(r.createdAt)}</TableCell>
              <TableCell>
                {can('orders.read') ? (
                  <Link href={`/orders/${r.order.id}`} className="font-mono text-xs hover:underline">
                    {r.order.orderCode}
                  </Link>
                ) : (
                  <span className="font-mono text-xs">{r.order.orderCode}</span>
                )}
              </TableCell>
              <TableCell>{r.customer.fullName}</TableCell>
              <TableCell className="text-right tabular-nums">{formatMoney(r.order.total)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatMoney(r.discount)}</TableCell>
              <TableCell>{r.released ? <StatusBadge status="released" label="Released" tone="muted" /> : <StatusBadge status={r.order.status} />}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Pagination meta={query.data?.meta} onPageChange={list.setPage} />
    </Section>
  );
}

function CouponDetailView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { can } = useSession();
  const canWrite = can('marketing.write');
  const query = useQuery({ queryKey: ['coupons', id], queryFn: () => api.get<CouponDetail>(`coupons/${id}`) });
  const [dupOpen, setDupOpen] = useState(false);
  const [dupCode, setDupCode] = useState('');
  const [confirm, setConfirm] = useState<'archive' | 'pause' | null>(null);
  const [formKey, setFormKey] = useState(0);
  const invalidate = [['coupons'], ['dashboard']];

  const save = useAction((body: object) => api.patch<CouponDetail>(`coupons/${id}`, body), {
    success: 'Coupon saved',
    invalidate,
    onSuccess: (c) => {
      for (const w of c.warnings ?? []) toast.warning(w);
      setFormKey((k) => k + 1);
    },
  });
  const status = useAction((isActive: boolean) => api.post(`coupons/${id}/status`, { isActive }), { success: (_r, a) => (a ? 'Coupon enabled' : 'Coupon paused'), invalidate });
  const archive = useAction((archived: boolean) => api.post(`coupons/${id}/${archived ? 'archive' : 'restore'}`), { success: (_r, a) => (a ? 'Coupon archived' : 'Coupon restored'), invalidate });
  const duplicate = useAction(() => api.post<CouponDetail>(`coupons/${id}/duplicate`, { code: dupCode }), {
    success: (c) => `Created ${c.code}`,
    invalidate,
    onSuccess: (c) => {
      setDupOpen(false);
      router.push(`/coupons/${c.id}`);
    },
  });

  if (query.isLoading) return <Skeleton className="h-96 w-full" />;
  if (query.error || !query.data) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const c = query.data;

  return (
    <>
      <PageHeader
        title={c.code}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {c.campaignName} <StatusBadge status={c.state} /> <span>{describeDiscount(c)}</span>
          </span>
        }
        actions={
          canWrite ? (
            <>
              <Button
                variant="outline"
                onClick={() => {
                  setDupCode('');
                  setDupOpen(true);
                }}
              >
                <Copy /> Duplicate
              </Button>
              {!c.archivedAt ? (
                c.isActive ? (
                  <Button variant="outline" onClick={() => setConfirm('pause')}>
                    <Pause /> Pause
                  </Button>
                ) : (
                  <Button variant="outline" onClick={() => status.mutate(true)} disabled={status.isPending}>
                    <Play /> Enable
                  </Button>
                )
              ) : null}
              {c.archivedAt ? (
                <Button variant="outline" onClick={() => archive.mutate(false)} disabled={archive.isPending}>
                  <RotateCcw /> Restore
                </Button>
              ) : (
                <Button variant="outline" onClick={() => setConfirm('archive')}>
                  <Archive /> Archive
                </Button>
              )}
            </>
          ) : null
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Redemptions" value={formatNumber(c.stats.redemptions)} hint={c.usageLimit ? `${formatNumber(c.remaining ?? 0)} of ${formatNumber(c.usageLimit)} left` : 'No total limit'} />
        <StatCard label="Unique customers" value={formatNumber(c.stats.uniqueCustomers)} />
        <StatCard label="Total discount given" value={formatMoney(c.stats.totalDiscount)} />
        <StatCard label="Created" value={<span className="text-base">{formatDateTime(c.createdAt)}</span>} />
      </div>
      <div className="grid gap-6">
        <CouponForm key={`${c.updatedAt}-${formKey}`} coupon={c} readOnly={!canWrite || Boolean(c.archivedAt)} submitting={save.isPending} onSubmit={(body) => save.mutate(body)} />
        <Redemptions couponId={c.id} />
      </div>

      <Dialog open={dupOpen} onOpenChange={setDupOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Duplicate {c.code}</DialogTitle>
            <DialogDescription>Copies the rules and scope into a new, paused coupon with zero redemptions.</DialogDescription>
          </DialogHeader>
          <Field label="New code" htmlFor="dup-code" required error={dupCode && !COUPON_CODE_RULE.test(dupCode) ? '3–30 characters: A–Z, 0–9, "-" or "_"' : undefined}>
            <Input id="dup-code" className="font-mono uppercase" maxLength={30} value={dupCode} onChange={(e) => setDupCode(e.target.value.toUpperCase().replace(/\s/g, ''))} />
          </Field>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDupOpen(false)}>
              Cancel
            </Button>
            <Button disabled={!COUPON_CODE_RULE.test(dupCode) || duplicate.isPending} onClick={() => duplicate.mutate(undefined)}>
              {duplicate.isPending ? <Loader2 className="animate-spin" /> : <Copy />} Duplicate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm === 'archive' ? `Archive ${c.code}?` : `Pause ${c.code}?`}
        description={
          confirm === 'archive'
            ? 'Archived coupons cannot be used and are hidden from the default list. Redemption history is kept.'
            : 'Customers will get "invalid code" at checkout until you enable it again. Orders already placed keep their discount.'
        }
        confirmLabel={confirm === 'archive' ? 'Archive' : 'Pause'}
        onConfirm={() => (confirm === 'archive' ? archive.mutateAsync(true) : status.mutateAsync(false))}
      />
    </>
  );
}

export default function CouponDetailPage() {
  return (
    <RequirePermission permissions={['marketing.read']}>
      <CouponDetailView />
    </RequirePermission>
  );
}
