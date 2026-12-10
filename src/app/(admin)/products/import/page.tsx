'use client';

import { useQuery } from '@tanstack/react-query';
import { ImportWizard } from '@/components/common/import-wizard';
import { ErrorState, PageHeader, RequirePermission } from '@/components/common/page';
import { StatusBadge } from '@/components/common/status-badge';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import type { ImportTemplate, ProductStatus, QualityGrade } from '@/types/api';

interface ProductImportData {
  partNumber: string;
  name: string;
  qualityGrade: QualityGrade;
  mrp: number;
  price: number;
  sku: string | null;
  status: ProductStatus;
  stock: number;
}

function ProductImport() {
  const template = useQuery({ queryKey: ['products', 'import-template'], queryFn: () => api.get<ImportTemplate>('products/import/template'), staleTime: Infinity });
  return (
    <>
      <PageHeader
        title="Bulk import products"
        description="Creates new products from a CSV or Excel sheet. Existing part numbers and SKUs are reported as errors and never overwritten."
      />
      {template.error ? (
        <ErrorState error={template.error} onRetry={() => void template.refetch()} />
      ) : (
        <ImportWizard<ProductImportData>
          entity="product"
          template={template.data}
          validatePath="products/import/validate"
          commitPath="products/import/commit"
          invalidate={[['products'], ['dashboard'], ['inventory']]}
          notes={
            <ul className="list-disc space-y-0.5 pl-4">
              <li>brand and category: use the slug or exact name shown in Brands / Categories.</li>
              <li>quality: OEM or AFTERMARKET. status: DRAFT (default), ACTIVE or INACTIVE. Prices include GST; price must not exceed mrp.</li>
              <li>keywords and kit_contents: separate values with | or ;. Images and fitment are added after import.</li>
              <li>cost_price is accepted only from roles allowed to see purchase cost.</li>
            </ul>
          }
          columns={[
            { header: 'Part no.', cell: (d, raw) => <span className="font-mono text-xs">{d?.partNumber ?? raw.part_number ?? ''}</span> },
            { header: 'Name', cell: (d, raw) => d?.name ?? raw.name ?? '' },
            { header: 'Brand', cell: (_d, raw) => raw.brand ?? '' },
            { header: 'Category', cell: (_d, raw) => raw.category ?? '' },
            { header: 'MRP', cell: (d, raw) => (d ? formatMoney(d.mrp) : (raw.mrp ?? '')) },
            { header: 'Price', cell: (d, raw) => (d ? formatMoney(d.price) : (raw.price ?? '')) },
            { header: 'Stock', cell: (d, raw) => d?.stock ?? raw.stock ?? '' },
            { header: 'Status', cell: (d) => (d ? <StatusBadge status={d.status} /> : '') },
          ]}
        />
      )}
    </>
  );
}

export default function ProductImportPage() {
  return (
    <RequirePermission permissions={['catalog.write']}>
      <ProductImport />
    </RequirePermission>
  );
}
