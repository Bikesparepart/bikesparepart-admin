'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { Archive, Download, Loader2, MoreHorizontal, Pencil, Plus, RotateCcw, Tags, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { ConfirmDialog, useConfirm } from '@/components/common/confirm-dialog';
import { Field, FilterBar, SearchInput, SelectFilter } from '@/components/common/filters';
import { SingleImageUpload } from '@/components/common/image-upload';
import { EmptyState, PageHeader, RequirePermission, TableState } from '@/components/common/page';
import { Pagination } from '@/components/common/pagination';
import { RecordStatus } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAction } from '@/hooks/use-action';
import { useListState } from '@/hooks/use-list-state';
import { useSession } from '@/hooks/use-session';
import { api, errorMessage } from '@/lib/api';
import { formatNumber } from '@/lib/format';
import { dateStamp, downloadCsv } from '@/lib/spreadsheet';
import type { Brand, Paginated } from '@/types/api';
import { toast } from 'sonner';

const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'archived', label: 'Archived' },
  { value: 'all', label: 'All, incl. archived' },
];

const schema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80),
  slug: z
    .string()
    .trim()
    .max(60)
    .regex(/^$|^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Lower-case letters, digits and single hyphens'),
  logoUrl: z.string().nullable(),
  sortOrder: z.coerce.number<number>().int().min(0).max(10000),
  isActive: z.boolean(),
});
type Values = z.infer<typeof schema>;

function BrandDrawer({ brand, open, onOpenChange }: { brand: Brand | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { name: '', slug: '', logoUrl: null, sortOrder: 0, isActive: true } });
  useEffect(() => {
    if (open) form.reset(brand ? { name: brand.name, slug: brand.slug, logoUrl: brand.logoUrl, sortOrder: brand.sortOrder, isActive: brand.isActive } : { name: '', slug: '', logoUrl: null, sortOrder: 0, isActive: true });
  }, [open, brand, form]);

  const save = useAction(
    (values: Values) => {
      const body = { ...values, slug: values.slug || undefined };
      return brand ? api.patch<Brand>(`brands/${brand.id}`, body) : api.post<Brand>('brands', body);
    },
    { success: brand ? 'Brand updated' : 'Brand created', invalidate: [['brands'], ['lookup', 'brands']], onSuccess: () => onOpenChange(false) },
  );
  const { errors } = form.formState;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-md">
        <form className="flex h-full flex-col" onSubmit={form.handleSubmit((values) => save.mutate(values))} noValidate>
          <SheetHeader>
            <SheetTitle>{brand ? `Edit ${brand.name}` : 'New bike brand'}</SheetTitle>
            <SheetDescription>Brands group bike models and products for customers on mobile and web.</SheetDescription>
          </SheetHeader>
          <div className="grid flex-1 content-start gap-4 overflow-y-auto px-4">
            <Field label="Name" htmlFor="brand-name" required error={errors.name?.message}>
              <Input id="brand-name" {...form.register('name')} aria-invalid={Boolean(errors.name)} />
            </Field>
            <Field label="Slug" htmlFor="brand-slug" error={errors.slug?.message} hint={brand ? 'Changing the slug changes catalogue URLs.' : 'Leave empty to generate from the name.'}>
              <Input id="brand-slug" {...form.register('slug')} placeholder="royal-enfield" aria-invalid={Boolean(errors.slug)} />
            </Field>
            <Field label="Logo">
              <Controller control={form.control} name="logoUrl" render={({ field }) => <SingleImageUpload folder="brands" value={field.value} onChange={field.onChange} label="Upload logo" />} />
            </Field>
            <Field label="Sort order" htmlFor="brand-sort" error={errors.sortOrder?.message} hint="Lower numbers appear first.">
              <Input id="brand-sort" type="number" min={0} {...form.register('sortOrder')} />
            </Field>
            <Controller
              control={form.control}
              name="isActive"
              render={({ field }) => (
                <label className="flex items-center justify-between rounded-md border p-3">
                  <span>
                    <span className="block text-sm font-medium">Visible to customers</span>
                    <span className="block text-xs text-muted-foreground">Inactive brands are hidden in the apps.</span>
                  </span>
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                </label>
              )}
            />
          </div>
          <SheetFooter>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? <Loader2 className="animate-spin" /> : null}
              {brand ? 'Save changes' : 'Create brand'}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function BrandsTable() {
  const { can } = useSession();
  const canWrite = can('catalog.write');
  const list = useListState({ status: '' });
  const query = useQuery({ queryKey: ['brands', list.params], queryFn: () => api.get<Paginated<Brand>>('brands', list.params) });
  const [editing, setEditing] = useState<Brand | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const archive = useConfirm<Brand>();
  const remove = useConfirm<Brand>();
  const [exporting, setExporting] = useState(false);

  const invalidate = [['brands'], ['lookup', 'brands']];
  const setArchived = useAction((vars: { brand: Brand; archived: boolean }) => api.post(`brands/${vars.brand.id}/${vars.archived ? 'archive' : 'restore'}`), {
    success: (_r, v) => (v.archived ? `${v.brand.name} archived` : `${v.brand.name} restored`),
    invalidate,
  });
  const destroy = useAction((brand: Brand) => api.delete(`brands/${brand.id}`), { success: 'Brand deleted', invalidate });

  async function exportCsv() {
    setExporting(true);
    try {
      const all = await api.get<Paginated<Brand>>('brands', { ...list.params, page: 1, limit: 200 });
      downloadCsv(
        `brands-${dateStamp()}.csv`,
        all.data.map((b) => ({ name: b.name, slug: b.slug, sort_order: b.sortOrder, status: b.archivedAt ? 'archived' : b.isActive ? 'active' : 'inactive', models: b.modelCount, products: b.productCount, logo_url: b.logoUrl ?? '' })),
      );
      if (all.meta.total > 200) toast.warning('Exported the first 200 brands. Narrow the filter to export the rest.');
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setExporting(false);
    }
  }

  const rows = query.data?.data ?? [];
  return (
    <>
      <PageHeader
        title="Bike brands"
        description="Manufacturers such as Bajaj or Royal Enfield. Brands with models or products cannot be deleted, only archived."
        actions={
          <>
            <Button variant="outline" onClick={exportCsv} disabled={exporting}>
              {exporting ? <Loader2 className="animate-spin" /> : <Download />} Export CSV
            </Button>
            {canWrite ? (
              <Button
                onClick={() => {
                  setEditing(null);
                  setDrawerOpen(true);
                }}
              >
                <Plus /> Add brand
              </Button>
            ) : null}
          </>
        }
      />
      <div className="rounded-lg border bg-card">
        <FilterBar>
          <SearchInput value={list.search} onChange={list.setSearch} placeholder="Search brands" />
          <SelectFilter value={list.filters.status} onChange={(v) => list.setFilter('status', v)} options={STATUS_OPTIONS} allLabel="Active & inactive" />
        </FilterBar>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-14" />
              <TableHead>Brand</TableHead>
              <TableHead>Slug</TableHead>
              <TableHead className="text-right">Models</TableHead>
              <TableHead className="text-right">Products</TableHead>
              <TableHead className="text-right">Sort</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState
              isLoading={query.isLoading}
              error={query.error}
              isEmpty={rows.length === 0}
              columns={8}
              onRetry={() => void query.refetch()}
              empty={
                <EmptyState
                  icon={Tags}
                  title={list.isFiltered ? 'No brands match these filters' : 'No brands yet'}
                  description={list.isFiltered ? 'Try a different search or status.' : 'Add the first bike brand to start building the catalogue.'}
                />
              }
            />
            {rows.map((brand) => (
              <TableRow key={brand.id}>
                <TableCell>
                  <div className="flex size-9 items-center justify-center overflow-hidden rounded border bg-white">
                    {brand.logoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- storage URL
                      <img src={brand.logoUrl} alt="" className="size-full object-contain" />
                    ) : (
                      <span className="text-xs font-semibold text-muted-foreground">{brand.name.slice(0, 2).toUpperCase()}</span>
                    )}
                  </div>
                </TableCell>
                <TableCell className="font-medium">{brand.name}</TableCell>
                <TableCell className="font-mono text-xs text-muted-foreground">{brand.slug}</TableCell>
                <TableCell className="text-right tabular-nums">
                  <Link href={`/models?brandId=${brand.id}`} className="hover:underline">
                    {formatNumber(brand.modelCount)}
                  </Link>
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(brand.productCount)}</TableCell>
                <TableCell className="text-right tabular-nums">{brand.sortOrder}</TableCell>
                <TableCell>
                  <RecordStatus isActive={brand.isActive} archivedAt={brand.archivedAt} />
                </TableCell>
                <TableCell>
                  {canWrite ? (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${brand.name}`}>
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onSelect={() => {
                            setEditing(brand);
                            setDrawerOpen(true);
                          }}
                        >
                          <Pencil /> Edit
                        </DropdownMenuItem>
                        {brand.archivedAt ? (
                          <DropdownMenuItem onSelect={() => setArchived.mutate({ brand, archived: false })}>
                            <RotateCcw /> Restore
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem onSelect={() => archive.ask(brand)}>
                            <Archive /> Archive
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onSelect={() => remove.ask(brand)}>
                          <Trash2 /> Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Pagination meta={query.data?.meta} onPageChange={list.setPage} onLimitChange={list.setLimit} />
      </div>

      <BrandDrawer brand={editing} open={drawerOpen} onOpenChange={setDrawerOpen} />
      <ConfirmDialog
        open={archive.open}
        onOpenChange={archive.onOpenChange}
        title={`Archive ${archive.target?.name ?? 'brand'}?`}
        description="Archived brands are hidden from customers and from default lists. Existing models, products and orders are kept. You can restore it later."
        confirmLabel="Archive"
        onConfirm={() => setArchived.mutateAsync({ brand: archive.target!, archived: true })}
      />
      <ConfirmDialog
        open={remove.open}
        onOpenChange={remove.onOpenChange}
        title={`Delete ${remove.target?.name ?? 'brand'} permanently?`}
        description={
          remove.target && (remove.target.modelCount > 0 || remove.target.productCount > 0)
            ? `This brand is used by ${remove.target.modelCount} model(s) and ${remove.target.productCount} product(s), so the server will refuse. Archive it instead.`
            : 'This cannot be undone. Only brands with no models or products can be deleted.'
        }
        confirmLabel="Delete"
        destructive
        onConfirm={() => destroy.mutateAsync(remove.target!)}
      />
    </>
  );
}

export default function BrandsPage() {
  return (
    <RequirePermission permissions={['catalog.read']}>
      <BrandsTable />
    </RequirePermission>
  );
}
