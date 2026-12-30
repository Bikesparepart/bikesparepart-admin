'use client';

import { useQuery } from '@tanstack/react-query';
import { Archive, CheckCircle2, Download, ImageOff, Loader2, MoreHorizontal, Package, PauseCircle, Plus, SlidersHorizontal, Upload, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { SearchInput, SelectFilter } from '@/components/common/filters';
import { EmptyState, PageHeader, RequirePermission, TableState } from '@/components/common/page';
import { Pagination } from '@/components/common/pagination';
import { SortableHead } from '@/components/common/sortable-head';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAction } from '@/hooks/use-action';
import { useListState } from '@/hooks/use-list-state';
import { categoryOptions, useBrands, useCategories } from '@/hooks/use-lookups';
import { useSession } from '@/hooks/use-session';
import { api, errorMessage } from '@/lib/api';
import { formatMoney, formatNumber, humanize } from '@/lib/format';
import { dateStamp, downloadCsv } from '@/lib/spreadsheet';
import { cn } from '@/lib/utils';
import type { Paginated, ProductListItem, ProductStatus } from '@/types/api';

/** "" lists everything except archived products. */
const STATUS_TABS = [
  { value: '', label: 'All' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'INACTIVE', label: 'Inactive' },
  { value: 'ARCHIVED', label: 'Archived' },
];

/** Filters tucked behind the "Filters" button; status and search stay on the page. */
const MORE_FILTERS = ['brandId', 'categoryId', 'quality', 'stock', 'withoutFitment', 'isSample'] as const;

function ProductsTable() {
  const { can } = useSession();
  const canWrite = can('catalog.write');
  const router = useRouter();
  const url = useSearchParams();
  const list = useListState(
    {
      brandId: '',
      categoryId: url.get('categoryId') ?? '',
      status: url.get('status') ?? '',
      quality: '',
      stock: url.get('stock') ?? '',
      withoutFitment: url.get('withoutFitment') ?? '',
      isSample: url.get('isSample') ?? '',
      // Deep link only (e.g. "price the new parts of this catalogue"); no visible control.
      modelId: url.get('modelId') ?? '',
    },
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
  const total = query.data?.meta.total;
  const allOnPage = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const activeFilters = MORE_FILTERS.filter((key) => list.filters[key] !== '').length;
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

  async function exportCsv(onlySelected: boolean) {
    setExporting(true);
    try {
      const params = onlySelected ? { ids: [...selected] } : { ...list.params, page: undefined, limit: undefined };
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

  return (
    <>
      <PageHeader
        title="Products"
        description={total === undefined ? 'Your catalogue for the app and the website.' : `${formatNumber(total)} product${total === 1 ? '' : 's'}. Only Active products are shown to customers.`}
        actions={
          <>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label="More actions" disabled={exporting}>
                  {exporting ? <Loader2 className="animate-spin" /> : <MoreHorizontal />}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {canWrite ? (
                  <DropdownMenuItem asChild>
                    <Link href="/products/import">
                      <Upload /> Import from spreadsheet
                    </Link>
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem onSelect={() => void exportCsv(false)}>
                  <Download /> Export {list.isFiltered ? 'these results' : 'all'} to CSV
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {canWrite ? (
              <Button asChild>
                <Link href="/products/new">
                  <Plus /> Add product
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      <div className="rounded-lg border bg-card">
        <div className="flex flex-col gap-3 border-b p-3 sm:flex-row sm:items-center">
          <div className="flex gap-1 overflow-x-auto rounded-md bg-muted p-1" role="tablist" aria-label="Product status">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.label}
                type="button"
                role="tab"
                aria-selected={list.filters.status === tab.value}
                onClick={() => list.setFilter('status', tab.value)}
                className={cn(
                  'rounded px-3 py-1 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground',
                  list.filters.status === tab.value && 'bg-white text-foreground shadow-sm',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="flex flex-1 items-center gap-2 sm:justify-end">
            <SearchInput value={list.search} onChange={list.setSearch} placeholder="Search name, part number or SKU" className="sm:w-72" />
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline">
                  <SlidersHorizontal /> Filters
                  {activeFilters ? <span className="rounded-full bg-slate-900 px-1.5 text-[11px] text-white">{activeFilters}</span> : null}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-72">
                <div className="grid gap-3">
                  <FilterField label="Brand">
                    <SelectFilter value={list.filters.brandId} onChange={(v) => list.setFilter('brandId', v)} options={(brands.data ?? []).map((b) => ({ value: b.id, label: b.name }))} allLabel="All brands" className="sm:w-full" />
                  </FilterField>
                  <FilterField label="Category">
                    <SelectFilter value={list.filters.categoryId} onChange={(v) => list.setFilter('categoryId', v)} options={categoryOptions(categories.data)} allLabel="All categories" className="sm:w-full" />
                  </FilterField>
                  <FilterField label="Stock">
                    <SelectFilter value={list.filters.stock} onChange={(v) => list.setFilter('stock', v)} options={[{ value: 'in', label: 'In stock' }, { value: 'low', label: 'Low stock' }, { value: 'out', label: 'Out of stock' }]} allLabel="Any stock" className="sm:w-full" />
                  </FilterField>
                  <FilterField label="Quality">
                    <SelectFilter value={list.filters.quality} onChange={(v) => list.setFilter('quality', v)} options={[{ value: 'OEM', label: 'OEM' }, { value: 'AFTERMARKET', label: 'Aftermarket' }]} allLabel="Any quality" className="sm:w-full" />
                  </FilterField>
                  <FilterField label="Bike fitment">
                    <SelectFilter value={list.filters.withoutFitment} onChange={(v) => list.setFilter('withoutFitment', v)} options={[{ value: 'true', label: 'Not linked to any bike' }]} allLabel="Any" className="sm:w-full" />
                  </FilterField>
                  <FilterField label="Sample data">
                    <SelectFilter value={list.filters.isSample} onChange={(v) => list.setFilter('isSample', v)} options={[{ value: 'false', label: 'Real products only' }, { value: 'true', label: 'Sample products only' }]} allLabel="Show both" className="sm:w-full" />
                  </FilterField>
                </div>
              </PopoverContent>
            </Popover>
            {list.isFiltered ? (
              <Button variant="ghost" size="icon" onClick={list.reset} aria-label="Clear search and filters" title="Clear search and filters">
                <X />
              </Button>
            ) : null}
          </div>
        </div>

        {selected.size > 0 ? (
          <div className="flex flex-wrap items-center gap-2 border-b bg-slate-50 px-4 py-2 text-sm">
            <span className="font-medium">{selected.size} selected</span>
            {canWrite ? (
              <>
                <Button size="sm" variant="outline" onClick={() => setBulkTarget('ACTIVE')}>
                  <CheckCircle2 /> Activate
                </Button>
                <Button size="sm" variant="outline" onClick={() => setBulkTarget('INACTIVE')}>
                  <PauseCircle /> Deactivate
                </Button>
                <Button size="sm" variant="outline" onClick={() => setBulkTarget('ARCHIVED')}>
                  <Archive /> Archive
                </Button>
              </>
            ) : null}
            <Button size="sm" variant="outline" onClick={() => void exportCsv(true)} disabled={exporting}>
              <Download /> Export
            </Button>
            <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setSelected(new Set())}>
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
                <SortableHead field="name" sort={list.sort} onSort={list.toggleSort}>
                  Product
                </SortableHead>
                <TableHead className="hidden md:table-cell">Brand</TableHead>
                <SortableHead field="price" sort={list.sort} onSort={list.toggleSort} className="text-right">
                  Price
                </SortableHead>
                <SortableHead field="stock" sort={list.sort} onSort={list.toggleSort} className="text-right">
                  Stock
                </SortableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableState
                isLoading={query.isLoading}
                error={query.error}
                isEmpty={rows.length === 0}
                columns={6}
                onRetry={() => void query.refetch()}
                empty={
                  <EmptyState
                    icon={Package}
                    title={list.isFiltered ? 'No products match' : 'No products yet'}
                    description={list.isFiltered ? 'Try a different search or clear the filters.' : 'Add products one at a time or import a spreadsheet.'}
                    action={
                      list.isFiltered ? (
                        <Button variant="outline" onClick={list.reset}>
                          Clear filters
                        </Button>
                      ) : canWrite ? (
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
                <TableRow
                  key={p.id}
                  data-state={selected.has(p.id) ? 'selected' : undefined}
                  className="cursor-pointer"
                  onClick={() => router.push(`/products/${p.id}`)}
                >
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <Checkbox aria-label={`Select ${p.name}`} checked={selected.has(p.id)} onCheckedChange={() => toggle(p.id)} />
                  </TableCell>
                  <TableCell className="max-w-96">
                    <div className="flex items-center gap-3">
                      <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded border bg-white">
                        {p.primaryImageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element -- storage URL
                          <img src={p.primaryImageUrl} alt="" className="size-full object-cover" loading="lazy" />
                        ) : (
                          <ImageOff className="size-4 text-muted-foreground" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <Link href={`/products/${p.id}`} className="line-clamp-1 font-medium hover:underline" onClick={(e) => e.stopPropagation()}>
                          {p.name}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground">
                          <span className="font-mono">{p.partNumber}</span>
                          {p.fitmentCount === 0 ? <span className="text-amber-600"> · no bike linked</span> : null}
                          {p.isSample ? ' · sample' : ''}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="hidden text-sm md:table-cell">{p.brand.name}</TableCell>
                  <TableCell className="text-right whitespace-nowrap tabular-nums">{formatMoney(p.price)}</TableCell>
                  <TableCell
                    className={cn(
                      'text-right tabular-nums',
                      p.stockState === 'low_stock' && 'font-medium text-amber-600',
                      p.stockState === 'out_of_stock' && 'font-medium text-brand',
                    )}
                    title={p.stockState === 'in_stock' ? undefined : humanize(p.stockState)}
                  >
                    {formatNumber(p.stock)}
                  </TableCell>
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
            ? 'Active products are visible to customers immediately. Products priced at zero or above MRP, or in an archived brand or category, are refused.'
            : bulkTarget === 'INACTIVE'
              ? 'Inactive products are not shown to customers but keep all their data.'
              : 'Archived products are hidden everywhere except the Archived tab. Orders keep their history.'
        }
        confirmLabel="Apply"
        onConfirm={() => bulk.mutateAsync(bulkTarget!)}
      />
    </>
  );
}

function FilterField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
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
