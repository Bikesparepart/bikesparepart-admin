'use client';

import { useRouter } from 'next/navigation';
import { PageHeader, RequirePermission } from '@/components/common/page';
import { ProductForm, productBody } from '@/components/products/product-form';
import { useAction } from '@/hooks/use-action';
import { useSession } from '@/hooks/use-session';
import { api } from '@/lib/api';
import type { ProductDetail } from '@/types/api';

function NewProduct() {
  const router = useRouter();
  const { can } = useSession();
  const canSeeCost = can('pricing.cost');
  const create = useAction((body: ReturnType<typeof productBody>) => api.post<ProductDetail>('products', body), {
    success: (p) => `${p.name} created`,
    invalidate: [['products'], ['dashboard']],
    onSuccess: (p) => router.push(`/products/${p.id}?tab=images`),
  });
  return (
    <>
      <PageHeader title="New product" description="Save the product first, then add images and bike fitment." />
      <ProductForm mode="create" canSeeCost={canSeeCost} submitting={create.isPending} onSubmit={(values) => create.mutate(productBody(values, 'create', canSeeCost))} />
    </>
  );
}

export default function NewProductPage() {
  return (
    <RequirePermission permissions={['catalog.write']}>
      <NewProduct />
    </RequirePermission>
  );
}
