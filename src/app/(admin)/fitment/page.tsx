'use client';

import { useQuery } from '@tanstack/react-query';
import { Link2, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { ConfirmDialog, useConfirm } from '@/components/common/confirm-dialog';
import { Field, FilterBar, SearchInput, SelectFilter } from '@/components/common/filters';
import { EmptyState, PageHeader, RequirePermission, TableState } from '@/components/common/page';
import { Pagination } from '@/components/common/pagination';
import { ProductPicker, type PickedProduct } from '@/components/common/product-picker';
import { StatusBadge } from '@/components/common/status-badge';
import { FitmentTargetsEditor, targetBody, targetProblems, type FitmentTarget } from '@/components/fitment/fitment-targets';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAction } from '@/hooks/use-action';
import { useListState } from '@/hooks/use-list-state';
import { useBrands, useModels } from '@/hooks/use-lookups';
import { useSession } from '@/hooks/use-session';
import { api } from '@/lib/api';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { BulkFitmentResult, FitmentRecord, Paginated } from '@/types/api';

function BulkMapDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-5xl">
        <BulkMapBody onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function BulkMapBody({ onClose }: { onClose: () => void }) {
  const [products, setProducts] = useState<PickedProduct[]>([]);
  const [targets, setTargets] = useState<FitmentTarget[]>([]);
  const [result, setResult] = useState<BulkFitmentResult | null>(null);
  const save = useAction(() => api.post<BulkFitmentResult>('fitments/bulk', { partIds: products.map((p) => p.id), targets: targets.map(targetBody) }), {
    success: (r) => `${r.created} fitment record(s) created`,
    invalidate: [['fitments'], ['products']],
    onSuccess: (r) => setResult(r),
  });
  const pairs = products.length * targets.length;
  const invalid = targets.some((t) => targetProblems(t).length > 0);

  return (
    <>
        <DialogHeader>
          <DialogTitle>Bulk fitment mapping</DialogTitle>
          <DialogDescription>
            Every selected product is mapped to every selected bike. Existing product–bike pairs are skipped and reported, never overwritten. Map only compatibility you have verified.
          </DialogDescription>
        </DialogHeader>
        {result ? (
          <div className="grid gap-3">
            <p className="text-sm">
              Created <strong>{result.created}</strong> record(s). Skipped <strong>{result.skipped.length}</strong>.
            </p>
            {result.skipped.length ? (
              <ul className="max-h-60 overflow-y-auto rounded-md border text-sm">
                {result.skipped.map((s, i) => (
                  <li key={i} className="border-b px-3 py-1.5 last:border-0">
                    <span className="font-mono text-xs">{s.partNumber}</span> × {s.model}: <span className="text-muted-foreground">{s.reason}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            <DialogFooter>
              <Button onClick={onClose}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <>
            <div className="grid gap-5">
              <Field label={`1. Products (${products.length})`} hint="Up to 500 products per mapping.">
                <ProductPicker value={products} onChange={setProducts} max={500} />
              </Field>
              <Field label={`2. Compatible bikes (${targets.length})`} hint="Up to 100 bike models per mapping.">
                <FitmentTargetsEditor targets={targets} onChange={(t) => setTargets(t.slice(0, 100))} />
              </Field>
            </div>
            <DialogFooter className="items-center">
              <span className="mr-auto text-sm text-muted-foreground">{formatNumber(pairs)} product × bike pair(s)</span>
              <Button variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button disabled={pairs === 0 || invalid || save.isPending} onClick={() => save.mutate(undefined)}>
                {save.isPending ? <Loader2 className="animate-spin" /> : <Link2 />} Create mappings
              </Button>
            </DialogFooter>
          </>
        )}
    </>
  );
}

function EditFitmentSheet({ record, onOpenChange }: { record: FitmentRecord | null; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet open={record !== null} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-md">{record ? <EditFitmentForm key={record.id} record={record} onDone={() => onOpenChange(false)} /> : null}</SheetContent>
    </Sheet>
  );
}

function EditFitmentForm({ record, onDone }: { record: FitmentRecord; onDone: () => void }) {
  const [draft, setDraft] = useState<FitmentTarget>(() => ({
    model: { ...record.model, yearFrom: null, yearTo: null, brandName: record.model.brand.name },
    variantTags: record.variantTags,
    generations: record.generations,
    yearFrom: record.yearFrom ? String(record.yearFrom) : '',
    yearTo: record.yearTo ? String(record.yearTo) : '',
    notes: record.notes ?? '',
  }));
  const save = useAction(
    (t: FitmentTarget) => {
      const body = targetBody(t);
      return api.patch(`fitments/${record.id}`, { variantTags: body.variantTags, generations: body.generations, yearFrom: body.yearFrom, yearTo: body.yearTo, notes: body.notes });
    },
    { success: 'Fitment updated', invalidate: [['fitments'], ['product']], onSuccess: onDone },
  );
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  return (
          <div className="flex h-full flex-col">
            <SheetHeader>
              <SheetTitle>Edit fitment</SheetTitle>
              <SheetDescription>
                {record.part.name} → {record.model.brand.name} {record.model.name}
              </SheetDescription>
            </SheetHeader>
            <div className="grid flex-1 content-start gap-4 overflow-y-auto px-4">
              <Field label="Variants" hint="None selected = all variants">
                <div className="flex flex-wrap gap-1.5">
                  {record.model.variants.length === 0 ? <span className="text-sm text-muted-foreground">This model has no variants.</span> : null}
                  {record.model.variants.map((v) => (
                    <button
                      key={v}
                      type="button"
                      aria-pressed={draft.variantTags.includes(v)}
                      onClick={() => setDraft({ ...draft, variantTags: toggle(draft.variantTags, v) })}
                      className={cn('rounded-md border px-2 py-0.5 text-xs', draft.variantTags.includes(v) ? 'border-slate-900 bg-slate-900 text-white' : 'hover:bg-muted')}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </Field>
              <Field label="Generations" hint="None selected = all generations">
                <div className="flex flex-wrap gap-1.5">
                  {record.model.generations.length === 0 ? <span className="text-sm text-muted-foreground">This model has no generations.</span> : null}
                  {record.model.generations.map((g) => (
                    <button
                      key={g}
                      type="button"
                      aria-pressed={draft.generations.includes(g)}
                      onClick={() => setDraft({ ...draft, generations: toggle(draft.generations, g) })}
                      className={cn('rounded-md border px-2 py-0.5 text-xs', draft.generations.includes(g) ? 'border-slate-900 bg-slate-900 text-white' : 'hover:bg-muted')}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="From year" htmlFor="f-from">
                  <Input id="f-from" inputMode="numeric" value={draft.yearFrom} onChange={(e) => setDraft({ ...draft, yearFrom: e.target.value.trim() })} />
                </Field>
                <Field label="To year" htmlFor="f-to">
                  <Input id="f-to" inputMode="numeric" value={draft.yearTo} onChange={(e) => setDraft({ ...draft, yearTo: e.target.value.trim() })} />
                </Field>
              </div>
              <Field label="Notes" htmlFor="f-notes">
                <Input id="f-notes" maxLength={300} value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
              </Field>
              {targetProblems(draft).length ? <p className="text-xs text-destructive">{targetProblems(draft).join('; ')}</p> : null}
            </div>
            <SheetFooter>
              <Button disabled={save.isPending || targetProblems(draft).length > 0} onClick={() => save.mutate(draft)}>
                {save.isPending ? <Loader2 className="animate-spin" /> : null} Save
              </Button>
            </SheetFooter>
          </div>
  );
}

function FitmentView() {
  const { can } = useSession();
  const canWrite = can('catalog.write');
  const list = useListState({ brandId: '', modelId: '' });
  const brands = useBrands();
  const models = useModels(list.filters.brandId || undefined);
  const query = useQuery({ queryKey: ['fitments', list.params], queryFn: () => api.get<Paginated<FitmentRecord>>('fitments', list.params), placeholderData: (p) => p });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkOpen, setBulkOpen] = useState(false);
  const [editing, setEditing] = useState<FitmentRecord | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const remove = useConfirm<FitmentRecord>();
  const invalidate = [['fitments'], ['products'], ['product']];
  const destroy = useAction((id: string) => api.delete(`fitments/${id}`), { success: 'Fitment removed', invalidate });
  const bulkDelete = useAction(() => api.post<{ deleted: number }>('fitments/bulk-delete', { ids: [...selected] }), {
    success: (r) => `${r.deleted} fitment record(s) removed`,
    invalidate,
    onSuccess: () => setSelected(new Set()),
  });

  const rows = query.data?.data ?? [];
  const allOnPage = rows.length > 0 && rows.every((r) => selected.has(r.id));
  return (
    <>
      <PageHeader
        title="Fitment"
        description="Which products fit which bikes. Customers filter the catalogue by their bike using these records."
        actions={
          canWrite ? (
            <Button onClick={() => setBulkOpen(true)}>
              <Plus /> Bulk map
            </Button>
          ) : null
        }
      />
      <div className="mb-4 flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
        Compatibility is never inferred automatically. Map only fitment confirmed by an OEM parts catalogue or a verified physical fit.{' '}
        <Link href="/products?withoutFitment=true" className="ml-auto shrink-0 underline">
          Products without fitment
        </Link>
      </div>
      <div className="rounded-lg border bg-card">
        <FilterBar>
          <SearchInput value={list.search} onChange={list.setSearch} placeholder="Product, part number or model" />
          <SelectFilter
            value={list.filters.brandId}
            onChange={(v) => {
              list.setFilter('brandId', v);
              list.setFilter('modelId', '');
            }}
            options={(brands.data ?? []).map((b) => ({ value: b.id, label: b.name }))}
            allLabel="All brands"
          />
          <SelectFilter value={list.filters.modelId} onChange={(v) => list.setFilter('modelId', v)} options={(models.data ?? []).map((m) => ({ value: m.id, label: `${m.brand.name} ${m.name}` }))} allLabel="All models" className="sm:w-56" />
        </FilterBar>
        {selected.size && canWrite ? (
          <div className="flex items-center gap-2 border-b bg-slate-50 px-4 py-2 text-sm">
            <span className="font-medium">{selected.size} selected</span>
            <Button size="sm" variant="outline" onClick={() => setConfirmBulkDelete(true)}>
              <Trash2 /> Remove selected
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              Clear
            </Button>
          </div>
        ) : null}
        <Table>
          <TableHeader>
            <TableRow>
              {canWrite ? (
                <TableHead className="w-10">
                  <Checkbox
                    aria-label="Select all on this page"
                    checked={allOnPage}
                    onCheckedChange={(c) =>
                      setSelected((cur) => {
                        const next = new Set(cur);
                        rows.forEach((r) => (c ? next.add(r.id) : next.delete(r.id)));
                        return next;
                      })
                    }
                  />
                </TableHead>
              ) : null}
              <TableHead>Product</TableHead>
              <TableHead>Bike</TableHead>
              <TableHead>Variants</TableHead>
              <TableHead>Generations</TableHead>
              <TableHead>Years</TableHead>
              <TableHead>Notes</TableHead>
              <TableHead className="w-20" />
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState
              isLoading={query.isLoading}
              error={query.error}
              isEmpty={rows.length === 0}
              columns={canWrite ? 8 : 7}
              onRetry={() => void query.refetch()}
              empty={<EmptyState icon={Link2} title={list.isFiltered ? 'No fitment records match' : 'No fitment records yet'} description="Use Bulk map, or add fitment from a product's Fitment tab." />}
            />
            {rows.map((f) => (
              <TableRow key={f.id} data-state={selected.has(f.id) ? 'selected' : undefined}>
                {canWrite ? (
                  <TableCell>
                    <Checkbox
                      aria-label="Select"
                      checked={selected.has(f.id)}
                      onCheckedChange={() =>
                        setSelected((cur) => {
                          const next = new Set(cur);
                          if (next.has(f.id)) next.delete(f.id);
                          else next.add(f.id);
                          return next;
                        })
                      }
                    />
                  </TableCell>
                ) : null}
                <TableCell className="max-w-64">
                  <Link href={`/products/${f.part.id}?tab=fitment`} className="line-clamp-1 font-medium hover:underline">
                    {f.part.name}
                  </Link>
                  <span className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
                    {f.part.partNumber}
                    {f.part.status !== 'ACTIVE' ? <StatusBadge status={f.part.status} /> : null}
                  </span>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {f.model.brand.name} {f.model.name}
                </TableCell>
                <TableCell className="text-xs">{f.variantTags.join(', ') || 'All'}</TableCell>
                <TableCell className="text-xs">{f.generations.join(', ') || 'All'}</TableCell>
                <TableCell className="text-xs whitespace-nowrap">{f.yearFrom || f.yearTo ? `${f.yearFrom ?? '…'}–${f.yearTo ?? '…'}` : f.model.years}</TableCell>
                <TableCell className="max-w-48 truncate text-xs text-muted-foreground">{f.notes ?? '—'}</TableCell>
                <TableCell>
                  {canWrite ? (
                    <div className="flex">
                      <Button size="icon-sm" variant="ghost" onClick={() => setEditing(f)} aria-label="Edit fitment">
                        <Pencil />
                      </Button>
                      <Button size="icon-sm" variant="ghost" onClick={() => remove.ask(f)} aria-label="Remove fitment">
                        <Trash2 />
                      </Button>
                    </div>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Pagination meta={query.data?.meta} onPageChange={list.setPage} onLimitChange={list.setLimit} />
      </div>
      <BulkMapDialog open={bulkOpen} onOpenChange={setBulkOpen} />
      <EditFitmentSheet record={editing} onOpenChange={(o) => !o && setEditing(null)} />
      <ConfirmDialog
        open={remove.open}
        onOpenChange={remove.onOpenChange}
        title="Remove this fitment record?"
        description={remove.target ? `${remove.target.part.name} will no longer be listed for ${remove.target.model.brand.name} ${remove.target.model.name}.` : undefined}
        confirmLabel="Remove"
        destructive
        onConfirm={() => destroy.mutateAsync(remove.target!.id)}
      />
      <ConfirmDialog
        open={confirmBulkDelete}
        onOpenChange={setConfirmBulkDelete}
        title={`Remove ${selected.size} fitment record(s)?`}
        description="The products stay in the catalogue; only these compatibility records are removed."
        confirmLabel="Remove"
        destructive
        onConfirm={() => bulkDelete.mutateAsync(undefined)}
      />
    </>
  );
}

export default function FitmentPage() {
  return (
    <RequirePermission permissions={['catalog.read']}>
      <FitmentView />
    </RequirePermission>
  );
}
