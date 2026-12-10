'use client';

import { useQuery } from '@tanstack/react-query';
import { Archive, CheckCircle2, Download, ImageOff, Loader2, Package, PauseCircle, Plus, Upload, X } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { FilterBar, SearchInput, SelectFilter } from '@/components/common/filters';
import { EmptyState, PageHeader, RequirePermission, TableState } from '@/components/common/page';
import { Pagination } from '@/components/common/pagination';
import { SortableHead } from '@/components/common/sortable-head';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAction } from '@/hooks/use-action';
import { useListState } from '@/hooks/use-list-state';
import { categoryOptions, useBrands, useCategories } from '@/hooks/use-lookups';
import { useSession } from '@/hooks/use-session';
import { api, errorMessage } from '@/lib/api';
import { formatMoney, formatNumber, humanize } from '@/lib/format';
import { dateStamp, downloadCsv } from '@/lib/spreadsheet';
import type { Paginated, ProductListItem, ProductStatus } from '@/types/api';

const STATUS_OPTIONS = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'INACTIVE', label: 'Inactive' },
  { value: 'ARCHIVED', label: 'Archived' },
];

function ProductsTable() {
  const { can } = useSession();
  const canWrite = can('catalog.write');
  const canSeeCost = can('pricing.cost');
  const url = useSearchParams();
  const list = useListState(
    { brandId: '', categoryId: url.get('categoryId') ?? '', status: '', quality: '', stock: url.get('stock') ?? '', withoutFitment: url.get('withoutFitment') ?? '', isSample: url.get('isSample') ?? '' },
    { search: url.get('search') ?? undefined },
  );
  const brands = useBrands();
  const categories = useCategories();
  const query = useQuery({
    queryKey: ['products', list.params],
    queryFn: () => api.get<Paginated<ProductListItem>>('products', list.params),
    placeholderData: (previous) => previous,
  });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkTarget, setBulkTarget] = useState<ProductStatus | null>(null);
  const [exporting, setExporting] = useState(false);

  const rows = query.data?.data ?? [];
  const allOnPage = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const bulk = useAction((status: ProductStatus) => api.post<{ updated: number }>('products/bulk/status', { ids: [...selected], status }), {
    success: (r, status) => `${r.updated} product(s) set to ${humanize(status)}`,
    invalidate: [['products'], ['dashboard']],
    onSuccess: () => setSelected(new Set()),
  });

  async function exportCsv() {
    setExporting(true);
    try {
      const params = selected.size ? { ids: [...selected] } : { ...list.params, page: undefined, limit: undefined };
      const data = await api.get<Record<string, unknown>[]>('products/export', params);
      if (data.length === 0) return toast.info('Nothing to export');
      downloadCsv(`products-${dateStamp()}.csv`, data);
      toast.success(`Exported ${data.length} product(s)`);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setExporting(false);
    }
  }

  const columns = canSeeCost ? 10 : 9;
  return (
    <>
      <PageHeader
        title="Products"
        description="One catalogue for the mobile app and the website. Only Active products are visible to customers."
        actions={
          <>
            <Button variant="outline" onClick={exportCsv} disabled={exporting}>
              {exporting ? <Loader2 className="animate-spin" /> : <Download />}
              {selected.size ? `Export ${selected.size} selected` : 'Export CSV'}
            </Button>
            {canWrite ? (
              <>
                <Button variant="outline" asChild>
                  <Link href="/products/import">
                    <Upload /> Bulk import
                  </Link>
                </Button>
                <Button asChild>
                  <Link href="/products/new">
                    <Plus /> Add product
                  </Link>
                </Button>
              </>
            ) : null}
          </>
        }
      />
      <div className="rounded-lg border bg-card">
        <FilterBar actions={list.isFiltered ? <Button variant="ghost" size="sm" onClick={list.reset}><X /> Clear filters</Button> : null}>
          <SearchInput value={list.search} onChange={list.setSearch} placeholder="Name, part number, SKU, keyword" className="sm:w-80" />
          <SelectFilter value={list.filters.status} onChange={(v) => list.setFilter('status', v)} options={STATUS_OPTIONS} allLabel="All except archived" className="sm:w-40" />
          <SelectFilter value={list.filters.brandId} onChange={(v) => list.setFilter('brandId', v)} options={(brands.data ?? []).map((b) => ({ value: b.id, label: b.name }))} allLabel="All brands" className="sm:w-40" />
          <SelectFilter value={list.filters.categoryId} onChange={(v) => list.setFilter('categoryId', v)} options={categoryOptions(categories.data)} allLabel="All categories" className="sm:w-48" />
          <SelectFilter value={list.filters.quality} onChange={(v) => list.setFilter('quality', v)} options={[{ value: 'OEM', label: 'OEM' }, { value: 'AFTERMARKET', label: 'Aftermarket' }]} allLabel="Any quality" className="sm:w-36" />
          <SelectFilter value={list.filters.stock} onChange={(v) => list.setFilter('stock', v)} options={[{ value: 'in', label: 'In stock' }, { value: 'low', label: 'Low stock' }, { value: 'out', label: 'Out of stock' }]} allLabel="Any stock" className="sm:w-36" />
          <SelectFilter value={list.filters.withoutFitment} onChange={(v) => list.setFilter('withoutFitment', v)} options={[{ value: 'true', label: 'Without fitment' }]} allLabel="Any fitment" className="sm:w-40" />
          <SelectFilter value={list.filters.isSample} onChange={(v) => list.setFilter('isSample', v)} options={[{ value: 'true', label: 'Sample data only' }, { value: 'false', label: 'Real products only' }]} allLabel="Sample & real" className="sm:w-40" />
        </FilterBar>

        {selected.size > 0 && canWrite ? (
          <div className="flex flex-wrap items-center gap-2 border-b bg-slate-50 px-4 py-2 text-sm">
            <span className="font-medium">{selected.size} selected</span>
            <Button size="sm" variant="outline" onClick={() => setBulkTarget('ACTIVE')}>
              <CheckCircle2 /> Activate
            </Button>
            <Button size="sm" variant="outline" onClick={() => setBulkTarget('INACTIVE')}>
              <PauseCircle /> Deactivate
            </Button>
            <Button size="sm" variant="outline" onClick={() => setBulkTarget('ARCHIVED')}>
              <Archive /> Archive
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              Clear selection
            </Button>
          </div>
        ) : null}

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <Checkbox
                    aria-label="Select all on this page"
                    checked={allOnPage}
                    onCheckedChange={(checked) =>
                      setSelected((current) => {
                        const next = new Set(current);
                        rows.forEach((r) => (checked ? next.add(r.id) : next.delete(r.id)));
                        return next;
                      })
                    }
                  />
                </TableHead>
                <TableHead className="w-12" />
                <SortableHead field="name" sort={list.sort} onSort={list.toggleSort}>
                  Product
                </SortableHead>
                <SortableHead field="partNumber" sort={list.sort} onSort={list.toggleSort}>
                  Part no. / SKU
                </SortableHead>
                <TableHead>Brand · Category</TableHead>
                <SortableHead field="price" sort={list.sort} onSort={list.toggleSort} className="text-right">
                  Price
                </SortableHead>
                {canSeeCost ? <TableHead className="text-right">Cost</TableHead> : null}
                <SortableHead field="stock" sort={list.sort} onSort={list.toggleSort} className="text-right">
                  Stock
                </SortableHead>
                <TableHead className="text-right">Fitment</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableState
                isLoading={query.isLoading}
                error={query.error}
                isEmpty={rows.length === 0}
                columns={columns}
                onRetry={() => void query.refetch()}
                empty={
                  <EmptyState
                    icon={Package}
                    title={list.isFiltered ? 'No products match these filters' : 'No products yet'}
                    description={list.isFiltered ? 'Clear the filters or try a different search.' : 'Add products one at a time or import a spreadsheet.'}
                    action={
                      !list.isFiltered && canWrite ? (
                        <Button asChild>
                          <Link href="/products/import">
                            <Upload /> Import products
                          </Link>
                        </Button>
                      ) : undefined
                    }
                  />
                }
              />
              {rows.map((p) => (
                <TableRow key={p.id} data-state={selected.has(p.id) ? 'selected' : undefined}>
                  <TableCell>
                    <Checkbox aria-label={`Select ${p.name}`} checked={selected.has(p.id)} onCheckedChange={() => toggle(p.id)} />
                  </TableCell>
                  <TableCell>
                    <div className="flex size-10 items-center justify-center overflow-hidden rounded border bg-white">
                      {p.primaryImageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- storage URL
                        <img src={p.primaryImageUrl} alt="" className="size-full object-cover" loading="lazy" />
                      ) : (
                        <ImageOff className="size-4 text-muted-foreground" />
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="max-w-72">
                    <Link href={`/products/${p.id}`} className="line-clamp-2 font-medium hover:underline">
                      {p.name}
                    </Link>
                    <span className="text-xs text-muted-foreground">
                      {p.qualityGrade === 'OEM' ? 'OEM' : 'Aftermarket'}
                      {p.isSample ? ' · sample data' : ''}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="block font-mono text-xs">{p.partNumber}</span>
                    <span className="block font-mono text-xs text-muted-foreground">{p.sku ?? '—'}</span>
                  </TableCell>
                  <TableCell className="text-sm">
                    <span className="block">{p.brand.name}</span>
                    <span className="block text-xs text-muted-foreground">{p.category.name}</span>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap tabular-nums">
                    <span className="block">{formatMoney(p.price)}</span>
                    {p.mrp > p.price ? <span className="block text-xs text-muted-foreground line-through">{formatMoney(p.mrp)}</span> : null}
                  </TableCell>
                  {canSeeCost ? <TableCell className="text-right tabular-nums">{formatMoney(p.costPrice)}</TableCell> : null}
                  <TableCell className="text-right">
                    <span className="tabular-nums">{formatNumber(p.stock)}</span>
                    {p.stockState !== 'in_stock' ? <StatusBadge status={p.stockState} className="ml-2" /> : null}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{p.fitmentCount === 0 ? <span className="text-amber-600">None</span> : formatNumber(p.fitmentCount)}</TableCell>
                  <TableCell>
                    <StatusBadge status={p.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <Pagination meta={query.data?.meta} onPageChange={list.setPage} onLimitChange={list.setLimit} />
      </div>

      <ConfirmDialog
        open={bulkTarget !== null}
        onOpenChange={(open) => !open && setBulkTarget(null)}
        title={`${bulkTarget === 'ACTIVE' ? 'Activate' : bulkTarget === 'INACTIVE' ? 'Deactivate' : 'Archive'} ${selected.size} product(s)?`}
        description={
          bulkTarget === 'ACTIVE'
            ? 'Activated products become visible to customers immediately. Products priced at zero or above MRP, or in an archived brand/category, are refused.'
            : bulkTarget === 'INACTIVE'
              ? 'Deactivated products are hidden from customers but keep their data.'
              : 'Archived products are hidden everywhere except the Archived filter. Orders keep their history.'
        }
        confirmLabel="Apply"
        onConfirm={() => bulk.mutateAsync(bulkTarget!)}
      />
    </>
  );
}

export default function ProductsPage() {
  return (
    <RequirePermission permissions={['catalog.read']}>
      <Suspense>
        <ProductsTable />
      </Suspense>
    </RequirePermission>
  );
}
