'use client';

import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { PageHeader, RequirePermission } from '@/components/common/page';
import { CouponForm, type couponBody } from '@/components/marketing/coupon-form';
import { useAction } from '@/hooks/use-action';
import { api } from '@/lib/api';
import type { CouponDetail } from '@/types/api';

function NewCoupon() {
  const router = useRouter();
  const create = useAction((body: ReturnType<typeof couponBody>) => api.post<CouponDetail>('coupons', body), {
    success: (c) => `Coupon ${c.code} created`,
    invalidate: [['coupons'], ['dashboard']],
    onSuccess: (c) => {
      for (const w of c.warnings ?? []) toast.warning(w);
      router.push(`/coupons/${c.id}`);
    },
  });
  return (
    <>
      <PageHeader title="New coupon" />
      <CouponForm submitting={create.isPending} onSubmit={(body) => create.mutate(body)} />
    </>
  );
}

export default function NewCouponPage() {
  return (
    <RequirePermission permissions={['marketing.write']}>
      <NewCoupon />
    </RequirePermission>
  );
}
