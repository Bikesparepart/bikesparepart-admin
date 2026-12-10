'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { Archive, Bike, Download, Loader2, MoreHorizontal, Pencil, Plus, RotateCcw, Trash2, Upload } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { ConfirmDialog, useConfirm } from '@/components/common/confirm-dialog';
import { Field, FilterBar, SearchInput, SelectFilter } from '@/components/common/filters';
import { ImportWizard } from '@/components/common/import-wizard';
import { EmptyState, PageHeader, RequirePermission, TableState } from '@/components/common/page';
import { Pagination } from '@/components/common/pagination';
import { RecordStatus } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useAction } from '@/hooks/use-action';
import { useListState } from '@/hooks/use-list-state';
import { useBrands } from '@/hooks/use-lookups';
import { useSession } from '@/hooks/use-session';
import { api, errorMessage } from '@/lib/api';
import { formatNumber, nullable, splitList } from '@/lib/format';
import { dateStamp, downloadCsv } from '@/lib/spreadsheet';
import type { BikeModel, Paginated } from '@/types/api';

const MAX_YEAR = new Date().getFullYear() + 2;
const optionalYear = z
  .string()
  .trim()
  .refine((v) => v === '' || (/^\d{4}$/.test(v) && Number(v) >= 1950 && Number(v) <= MAX_YEAR), `A year between 1950 and ${MAX_YEAR}`);

const schema = z
  .object({
    brandId: z.string().min(1, 'Choose a brand'),
    name: z.string().trim().min(1, 'Model name is required').max(80),
    cc: z.coerce.number<number>().min(40, 'At least 40 cc').max(2500),
    yearFrom: optionalYear,
    yearTo: optionalYear,
    years: z.string().trim().max(20),
    docRef: z.string().trim().max(80),
    variants: z.string(),
    generations: z.string(),
    isActive: z.boolean(),
  })
  .refine((v) => !v.yearFrom || !v.yearTo || Number(v.yearTo) >= Number(v.yearFrom), { path: ['yearTo'], message: 'Must not be before the start year' });
type Values = z.infer<typeof schema>;

const MODEL_TEMPLATE = {
  columns: ['brand', 'model', 'cc', 'year_from', 'year_to', 'variants', 'generations', 'doc_ref'],
  required: ['brand', 'model', 'cc'],
  example: { brand: 'bajaj', model: 'Pulsar 150', cc: '149.5', year_from: '2016', year_to: '', variants: 'UG Single Disc|UG Twin Disc', generations: 'BS4|BS6', doc_ref: '' },
};

interface ModelImportData {
  brandId: string;
  name: string;
  cc: number;
  yearFrom: number | null;
  yearTo: number | null;
  variants: string[];
  generations: string[];
}

function ModelDrawer({ model, open, onOpenChange }: { model: BikeModel | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const brands = useBrands();
  const empty: Values = { brandId: '', name: '', cc: 100, yearFrom: '', yearTo: '', years: '', docRef: '', variants: '', generations: '', isActive: true };
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: empty });
  useEffect(() => {
    if (!open) return;
    form.reset(
      model
        ? {
            brandId: model.brand.id,
            name: model.name,
            cc: model.cc,
            yearFrom: model.yearFrom ? String(model.yearFrom) : '',
            yearTo: model.yearTo ? String(model.yearTo) : '',
            years: model.years,
            docRef: model.docRef ?? '',
            variants: model.variants.join(', '),
            generations: model.generations.join(', '),
            isActive: model.isActive,
          }
        : empty,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, model]);

  const save = useAction(
    (v: Values) => {
      const body = {
        brandId: v.brandId,
        name: v.name,
        cc: v.cc,
        yearFrom: v.yearFrom ? Number(v.yearFrom) : null,
        yearTo: v.yearTo ? Number(v.yearTo) : null,
        years: v.years || undefined,
        docRef: nullable(v.docRef),
        variants: splitList(v.variants),
        generations: splitList(v.generations),
        isActive: v.isActive,
      };
      return model ? api.patch<BikeModel>(`models/${model.id}`, body) : api.post<BikeModel>('models', body);
    },
    { success: model ? 'Model updated' : 'Model created', invalidate: [['models'], ['lookup', 'models'], ['brands']], onSuccess: () => onOpenChange(false) },
  );
  const { errors } = form.formState;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-lg">
        <form className="flex h-full flex-col" onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <SheetHeader>
            <SheetTitle>{model ? `Edit ${model.brand.name} ${model.name}` : 'New bike model'}</SheetTitle>
            <SheetDescription>Brand → model → variant → generation → year range. Fitment records refer to these values.</SheetDescription>
          </SheetHeader>
          <div className="grid flex-1 content-start gap-4 overflow-y-auto px-4">
            <Field label="Brand" required error={errors.brandId?.message}>
              <Controller
                control={form.control}
                name="brandId"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger className="w-full" aria-invalid={Boolean(errors.brandId)}>
                      <SelectValue placeholder={brands.isLoading ? 'Loading…' : 'Choose a brand'} />
                    </SelectTrigger>
                    <SelectContent>
                      {(brands.data ?? []).filter((b) => !b.archivedAt || b.id === field.value).map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {b.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Model name" htmlFor="m-name" required error={errors.name?.message} className="col-span-2">
                <Input id="m-name" {...form.register('name')} placeholder="Pulsar 150" />
              </Field>
              <Field label="Engine (cc)" htmlFor="m-cc" required error={errors.cc?.message}>
                <Input id="m-cc" type="number" step="0.1" {...form.register('cc')} />
              </Field>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <Field label="From year" htmlFor="m-from" error={errors.yearFrom?.message}>
                <Input id="m-from" inputMode="numeric" {...form.register('yearFrom')} placeholder="2016" />
              </Field>
              <Field label="To year" htmlFor="m-to" error={errors.yearTo?.message} hint="Empty = current">
                <Input id="m-to" inputMode="numeric" {...form.register('yearTo')} />
              </Field>
              <Field label="Display range" htmlFor="m-years" hint="Auto when empty">
                <Input id="m-years" {...form.register('years')} placeholder="2016–2020" />
              </Field>
            </div>
            <Field label="Variants" htmlFor="m-variants" hint="Comma-separated, e.g. UG Single Disc, UG ABS. Variants used by fitment records cannot be removed.">
              <Textarea id="m-variants" rows={2} {...form.register('variants')} />
            </Field>
            <Field label="Generations" htmlFor="m-gens" hint="Comma-separated, e.g. BS4, BS6">
              <Input id="m-gens" {...form.register('generations')} />
            </Field>
            <Field label="Parts catalogue reference" htmlFor="m-doc">
              <Input id="m-doc" {...form.register('docRef')} />
            </Field>
            <Controller
              control={form.control}
              name="isActive"
              render={({ field }) => (
                <label className="flex items-center justify-between rounded-md border p-3">
                  <span className="text-sm font-medium">Visible to customers</span>
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                </label>
              )}
            />
          </div>
          <SheetFooter>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? <Loader2 className="animate-spin" /> : null}
              {model ? 'Save changes' : 'Create model'}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function ModelsTable() {
  const { can } = useSession();
  const canWrite = can('catalog.write');
  const initialBrand = useSearchParams().get('brandId') ?? '';
  const list = useListState({ brandId: initialBrand, status: '' });
  const brands = useBrands();
  const query = useQuery({ queryKey: ['models', list.params], queryFn: () => api.get<Paginated<BikeModel>>('models', list.params) });
  const [editing, setEditing] = useState<BikeModel | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const archive = useConfirm<BikeModel>();
  const remove = useConfirm<BikeModel>();
  const invalidate = [['models'], ['lookup', 'models'], ['brands']];
  const setArchived = useAction((v: { model: BikeModel; archived: boolean }) => api.post(`models/${v.model.id}/${v.archived ? 'archive' : 'restore'}`), {
    success: (_r, v) => `${v.model.name} ${v.archived ? 'archived' : 'restored'}`,
    invalidate,
  });
  const destroy = useAction((m: BikeModel) => api.delete(`models/${m.id}`), { success: 'Model deleted', invalidate });

  async function exportCsv() {
    setExporting(true);
    try {
      const out: BikeModel[] = [];
      for (let page = 1; page <= 25; page++) {
        const res = await api.get<Paginated<BikeModel>>('models', { ...list.params, page, limit: 200 });
        out.push(...res.data);
        if (page >= res.meta.totalPages) break;
      }
      downloadCsv(
        `bike-models-${dateStamp()}.csv`,
        out.map((m) => ({
          brand: m.brand.slug,
          model: m.name,
          cc: m.cc,
          year_from: m.yearFrom ?? '',
          year_to: m.yearTo ?? '',
          variants: m.variants.join('|'),
          generations: m.generations.join('|'),
          doc_ref: m.docRef ?? '',
          status: m.archivedAt ? 'archived' : m.isActive ? 'active' : 'inactive',
          fitments: m.fitmentCount,
        })),
      );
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
        title="Bike models"
        description="Models with their variants, generations and production years. Used for fitment and the customer's garage."
        actions={
          <>
            <Button variant="outline" onClick={exportCsv} disabled={exporting}>
              {exporting ? <Loader2 className="animate-spin" /> : <Download />} Export CSV
            </Button>
            {canWrite ? (
              <>
                <Button variant="outline" onClick={() => setImporting(true)}>
                  <Upload /> Import
                </Button>
                <Button
                  onClick={() => {
                    setEditing(null);
                    setDrawer(true);
                  }}
                >
                  <Plus /> Add model
                </Button>
              </>
            ) : null}
          </>
        }
      />
      <div className="rounded-lg border bg-card">
        <FilterBar>
          <SearchInput value={list.search} onChange={list.setSearch} placeholder="Search models" />
          <SelectFilter
            value={list.filters.brandId}
            onChange={(v) => list.setFilter('brandId', v)}
            options={(brands.data ?? []).map((b) => ({ value: b.id, label: b.name }))}
            allLabel="All brands"
          />
          <SelectFilter
            value={list.filters.status}
            onChange={(v) => list.setFilter('status', v)}
            options={[
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
              { value: 'archived', label: 'Archived' },
              { value: 'all', label: 'All, incl. archived' },
            ]}
            allLabel="Active & inactive"
          />
        </FilterBar>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Model</TableHead>
              <TableHead>Brand</TableHead>
              <TableHead className="text-right">cc</TableHead>
              <TableHead>Years</TableHead>
              <TableHead>Variants</TableHead>
              <TableHead>Generations</TableHead>
              <TableHead className="text-right">Fitments</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState
              isLoading={query.isLoading}
              error={query.error}
              isEmpty={rows.length === 0}
              columns={9}
              onRetry={() => void query.refetch()}
              empty={<EmptyState icon={Bike} title={list.isFiltered ? 'No models match these filters' : 'No bike models yet'} description={list.isFiltered ? undefined : 'Add models one by one or import a spreadsheet.'} />}
            />
            {rows.map((m) => (
              <TableRow key={m.id}>
                <TableCell className="font-medium">{m.name}</TableCell>
                <TableCell>{m.brand.name}</TableCell>
                <TableCell className="text-right tabular-nums">{m.cc}</TableCell>
                <TableCell className="whitespace-nowrap">{m.years || '—'}</TableCell>
                <TableCell className="max-w-64">
                  <span className="line-clamp-2 text-xs text-muted-foreground">{m.variants.join(', ') || '—'}</span>
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">{m.generations.join(', ') || '—'}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(m.fitmentCount)}</TableCell>
                <TableCell>
                  <RecordStatus isActive={m.isActive} archivedAt={m.archivedAt} />
                </TableCell>
                <TableCell>
                  {canWrite ? (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${m.name}`}>
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onSelect={() => {
                            setEditing(m);
                            setDrawer(true);
                          }}
                        >
                          <Pencil /> Edit
                        </DropdownMenuItem>
                        {m.archivedAt ? (
                          <DropdownMenuItem onSelect={() => setArchived.mutate({ model: m, archived: false })}>
                            <RotateCcw /> Restore
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem onSelect={() => archive.ask(m)}>
                            <Archive /> Archive
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onSelect={() => remove.ask(m)}>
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

      <ModelDrawer model={editing} open={drawer} onOpenChange={setDrawer} />
      <Dialog open={importing} onOpenChange={setImporting}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-5xl">
          <DialogHeader>
            <DialogTitle>Import bike models</DialogTitle>
            <DialogDescription>New models only. Existing brand + model combinations are reported as invalid, never overwritten.</DialogDescription>
          </DialogHeader>
          <ImportWizard<ModelImportData>
            entity="model"
            template={MODEL_TEMPLATE}
            validatePath="models/import/validate"
            commitPath="models/import/commit"
            invalidate={invalidate}
            notes="brand = brand slug or name. variants and generations: separate values with | or ;. Leave year_to empty for models still in production."
            columns={[
              { header: 'Brand', cell: (_d, raw) => raw.brand ?? raw.brand_slug ?? '' },
              { header: 'Model', cell: (d, raw) => d?.name ?? raw.model ?? raw.name ?? '' },
              { header: 'cc', cell: (d, raw) => d?.cc ?? raw.cc ?? '' },
              { header: 'Years', cell: (d) => (d ? `${d.yearFrom ?? ''}–${d.yearTo ?? ''}` : '') },
              { header: 'Variants', cell: (d) => d?.variants.join(', ') ?? '' },
            ]}
          />
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={archive.open}
        onOpenChange={archive.onOpenChange}
        title={`Archive ${archive.target?.name ?? 'model'}?`}
        description="The model is hidden from customers; fitment records, garages and orders are kept. You can restore it later."
        confirmLabel="Archive"
        onConfirm={() => setArchived.mutateAsync({ model: archive.target!, archived: true })}
      />
      <ConfirmDialog
        open={remove.open}
        onOpenChange={remove.onOpenChange}
        title={`Delete ${remove.target?.name ?? 'model'} permanently?`}
        description={
          remove.target && (remove.target.fitmentCount > 0 || remove.target.garageCount > 0)
            ? `This model has ${remove.target.fitmentCount} fitment record(s) and is in ${remove.target.garageCount} customer garage(s), so the server will refuse. Archive it instead.`
            : 'This cannot be undone.'
        }
        confirmLabel="Delete"
        destructive
        onConfirm={() => destroy.mutateAsync(remove.target!)}
      />
    </>
  );
}

export default function ModelsPage() {
  return (
    <RequirePermission permissions={['catalog.read']}>
      <Suspense>
        <ModelsTable />
      </Suspense>
    </RequirePermission>
  );
}
