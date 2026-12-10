'use client';

import { useRouter } from 'next/navigation';
import { PageHeader, RequirePermission } from '@/components/common/page';
import { PromotionForm } from '@/components/marketing/promotion-form';
import { useAction } from '@/hooks/use-action';
import { api } from '@/lib/api';
import type { PromotionDetail } from '@/types/api';

function NewPromotion() {
  const router = useRouter();
  const create = useAction((body: object) => api.post<PromotionDetail>('promotions', body), {
    success: (p) => `Promotion "${p.title}" created`,
    invalidate: [['promotions'], ['dashboard']],
    onSuccess: (p) => router.push(`/promotions/${p.id}`),
  });
  return (
    <>
      <PageHeader title="New promotion" description="Banners and campaign offers for the mobile app and website." />
      <PromotionForm submitting={create.isPending} onSubmit={(body) => create.mutate(body)} />
    </>
  );
}

export default function NewPromotionPage() {
  return (
    <RequirePermission permissions={['marketing.write']}>
      <NewPromotion />
    </RequirePermission>
  );
}
