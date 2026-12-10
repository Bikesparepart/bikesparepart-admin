'use client';

import { useQuery } from '@tanstack/react-query';
import { Archive, Play, RotateCcw } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { ErrorState, PageHeader, RequirePermission, StatCard } from '@/components/common/page';
import { StatusBadge } from '@/components/common/status-badge';
import { CHANNEL_LABEL, PromotionForm } from '@/components/marketing/promotion-form';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAction } from '@/hooks/use-action';
import { useSession } from '@/hooks/use-session';
import { api } from '@/lib/api';
import { formatMoney, formatNumber } from '@/lib/format';
import { describePromotion } from '@/lib/marketing';
import type { PromotionDetail, PromotionStatus } from '@/types/api';

function PromotionDetailView() {
  const { id } = useParams<{ id: string }>();
  const { can } = useSession();
  const canWrite = can('marketing.write');
  const query = useQuery({ queryKey: ['promotions', id], queryFn: () => api.get<PromotionDetail>(`promotions/${id}`) });
  const [archiving, setArchiving] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const invalidate = [['promotions'], ['dashboard']];
  const save = useAction((body: object) => api.patch<PromotionDetail>(`promotions/${id}`, body), { success: 'Promotion saved', invalidate, onSuccess: () => setFormKey((k) => k + 1) });
  const setStatus = useAction((status: PromotionStatus) => api.post(`promotions/${id}/status`, { status }), {
    success: (_r, s) => (s === 'ACTIVE' ? 'Promotion activated' : s === 'ARCHIVED' ? 'Promotion archived' : 'Moved to draft'),
    invalidate,
    onSuccess: () => setFormKey((k) => k + 1),
  });

  if (query.isLoading) return <Skeleton className="h-96 w-full" />;
  if (query.error || !query.data) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const p = query.data;
  return (
    <>
      <PageHeader
        title={p.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={p.state} /> {describePromotion(p)} · {CHANNEL_LABEL[p.channel]}
          </span>
        }
        actions={
          canWrite ? (
            <>
              {p.status !== 'ACTIVE' && p.status !== 'ARCHIVED' ? (
                <Button onClick={() => setStatus.mutate('ACTIVE')} disabled={setStatus.isPending}>
                  <Play /> Activate
                </Button>
              ) : null}
              {p.status === 'ARCHIVED' ? (
                <Button variant="outline" onClick={() => setStatus.mutate('DRAFT')} disabled={setStatus.isPending}>
                  <RotateCcw /> Restore as draft
                </Button>
              ) : (
                <Button variant="outline" onClick={() => setArchiving(true)}>
                  <Archive /> Archive
                </Button>
              )}
            </>
          ) : null
        }
      />
      <div className="mb-6 grid grid-cols-3 gap-3">
        {p.performance ? (
          <>
            <StatCard label="Orders with promoted items" value={formatNumber(p.performance.orders)} hint="Since the start date, cancelled excluded" />
            <StatCard label="Units sold" value={formatNumber(p.performance.units)} />
            <StatCard label="Order value of promoted items" value={formatMoney(p.performance.revenue)} />
          </>
        ) : (
          <p className="col-span-3 rounded-md border bg-card p-4 text-sm text-muted-foreground">Performance appears once the promotion has started.</p>
        )}
      </div>
      <PromotionForm key={`${p.updatedAt}-${formKey}`} promotion={p} readOnly={!canWrite} submitting={save.isPending} onSubmit={(body) => save.mutate(body)} />
      <ConfirmDialog
        open={archiving}
        onOpenChange={setArchiving}
        title={`Archive "${p.title}"?`}
        description="It stops showing in the app and on the website immediately. You can restore it as a draft later."
        confirmLabel="Archive"
        onConfirm={() => setStatus.mutateAsync('ARCHIVED')}
      />
    </>
  );
}

export default function PromotionDetailPage() {
  return (
    <RequirePermission permissions={['marketing.read']}>
      <PromotionDetailView />
    </RequirePermission>
  );
}
