'use client';

import { useQuery } from '@tanstack/react-query';
import { CalendarClock, Download, Eye, History, IndianRupee, Loader2, Pencil, XCircle } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog, useConfirm } from '@/components/common/confirm-dialog';
import { Field, FilterBar, SearchInput, SelectFilter } from '@/components/common/filters';
import { EmptyState, PageHeader, RequirePermission, Section, TableState } from '@/components/common/page';
import { Pagination } from '@/components/common/pagination';
import { ProductPicker, type PickedProduct } from '@/components/common/product-picker';
import { SortableHead } from '@/components/common/sortable-head';
import { StatusBadge } from '@/components/common/status-badge';
import { GST_RATES } from '@/components/products/product-form';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useAction } from '@/hooks/use-action';
import { useListState } from '@/hooks/use-list-state';
import { categoryOptions, useBrands, useCategories } from '@/hooks/use-lookups';
import { useSession } from '@/hooks/use-session';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime, formatMoney, formatPercent, fromDateInput, fromDateTimeInput, humanize } from '@/lib/format';
import { dateStamp, downloadCsv } from '@/lib/spreadsheet';
import { cn } from '@/lib/utils';
import type {
  AdjustmentMethod,
  AdjustmentTarget,
  BulkPricePreview,
  BulkPriceRequest,
  Paginated,
  PriceHistoryRow,
  PriceRow,
  ScheduledPriceRow,
  ScheduledPriceStatus,
} from '@/types/api';

const MONEY = /^\d+(\.\d{1,2})?$/;

function PriceSheet({ row, onOpenChange }: { row: PriceRow | null; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet open={row !== null} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-md">{row ? <PriceForm key={row.id} row={row} onDone={() => onOpenChange(false)} /> : null}</SheetContent>
    </Sheet>
  );
}

function PriceForm({ row, onDone }: { row: PriceRow; onDone: () => void }) {
  const { admin, can } = useSession();
  const canSeeCost = can('pricing.cost');
  const isSuper = admin.role === 'SUPER_ADMIN';
  const [v, setV] = useState(() => ({
    mrp: row.mrp.toFixed(2),
    price: row.price.toFixed(2),
    costPrice: row.costPrice === null || row.costPrice === undefined ? '' : row.costPrice.toFixed(2),
    gstRate: String(row.gstRate),
    when: 'now' as 'now' | 'later',
    effectiveAt: '',
    reason: '',
    allowAboveMrp: false,
  }));

  const errors: string[] = [];
  if (!MONEY.test(v.mrp)) errors.push('MRP must be a number with up to 2 decimals');
  if (!MONEY.test(v.price)) errors.push('Selling price must be a number with up to 2 decimals');
  if (v.costPrice && !MONEY.test(v.costPrice)) errors.push('Purchase cost must be a number with up to 2 decimals');
  if (MONEY.test(v.mrp) && MONEY.test(v.price) && Number(v.price) > Number(v.mrp) && !v.allowAboveMrp) errors.push('Selling price exceeds MRP');
  if (v.when === 'later') {
    const at = fromDateTimeInput(v.effectiveAt);
    if (!at || new Date(at) <= new Date()) errors.push('Choose a future date and time');
  }
  if (v.reason.trim().length < 3) errors.push('Give a reason (at least 3 characters)');

  const save = useAction(
    () => {
      const scheduled = v.when === 'later';
      const body: Record<string, unknown> = { mrp: Number(v.mrp), price: Number(v.price), reason: v.reason.trim(), allowAboveMrp: v.allowAboveMrp || undefined };
      if (scheduled) body.effectiveAt = fromDateTimeInput(v.effectiveAt);
      else {
        body.gstRate = Number(v.gstRate);
        if (canSeeCost) body.costPrice = v.costPrice === '' ? null : Number(v.costPrice);
      }
      return api.patch<{ scheduled: boolean }>(`pricing/${row.id}`, body);
    },
    {
      success: (r) => (r.scheduled ? 'Price change scheduled' : 'Price updated'),
      invalidate: [['pricing'], ['products'], ['product']],
      onSuccess: onDone,
    },
  );

  return (
          <div className="flex h-full flex-col">
            <SheetHeader>
              <SheetTitle>Change price</SheetTitle>
              <SheetDescription>
                {row.name} · <span className="font-mono">{row.partNumber}</span>
              </SheetDescription>
            </SheetHeader>
            <div className="grid flex-1 content-start gap-4 overflow-y-auto px-4">
              <p className="rounded-md bg-muted/60 p-3 text-xs text-muted-foreground">
                Current: MRP {formatMoney(row.mrp)} · price {formatMoney(row.price)} · GST {row.gstRate}%. Prices include GST. Every change is recorded in price history.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <Field label="MRP (₹)" htmlFor="pr-mrp" required>
                  <Input id="pr-mrp" inputMode="decimal" value={v.mrp} onChange={(e) => setV({ ...v, mrp: e.target.value.trim() })} />
                </Field>
                <Field label="Selling price (₹)" htmlFor="pr-price" required>
                  <Input id="pr-price" inputMode="decimal" value={v.price} onChange={(e) => setV({ ...v, price: e.target.value.trim() })} />
                </Field>
              </div>
              <Field label="When">
                <RadioGroup value={v.when} onValueChange={(w) => setV({ ...v, when: w as 'now' | 'later' })} className="flex gap-4">
                  <label className="flex items-center gap-2 text-sm">
                    <RadioGroupItem value="now" /> Apply now
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <RadioGroupItem value="later" /> Schedule
                  </label>
                </RadioGroup>
              </Field>
              {v.when === 'later' ? (
                <Field label="Effective from" htmlFor="pr-at" hint="Applied automatically within a minute of this time. Only MRP and selling price can be scheduled.">
                  <Input id="pr-at" type="datetime-local" value={v.effectiveAt} onChange={(e) => setV({ ...v, effectiveAt: e.target.value })} />
                </Field>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <Field label="GST rate">
                    <select className="h-8 rounded-lg border bg-transparent px-2 text-sm" value={v.gstRate} onChange={(e) => setV({ ...v, gstRate: e.target.value })} aria-label="GST rate">
                      {GST_RATES.map((r) => (
                        <option key={r} value={r}>
                          {r}%
                        </option>
                      ))}
                    </select>
                  </Field>
                  {canSeeCost ? (
                    <Field label="Purchase cost (₹)" htmlFor="pr-cost">
                      <Input id="pr-cost" inputMode="decimal" value={v.costPrice} onChange={(e) => setV({ ...v, costPrice: e.target.value.trim() })} />
                    </Field>
                  ) : null}
                </div>
              )}
              {isSuper ? (
                <label className="flex items-start gap-2 text-sm">
                  <Checkbox checked={v.allowAboveMrp} onCheckedChange={(c) => setV({ ...v, allowAboveMrp: c === true })} className="mt-0.5" />
                  <span>Allow selling above MRP (Super Admin only; selling above MRP is generally not permitted in India).</span>
                </label>
              ) : null}
              <Field label="Reason" htmlFor="pr-reason" required>
                <Textarea id="pr-reason" rows={2} maxLength={300} value={v.reason} onChange={(e) => setV({ ...v, reason: e.target.value })} placeholder="e.g. Supplier price increase, festive offer" />
              </Field>
              {errors.length && (v.reason || v.when === 'later') ? (
                <ul className="text-xs text-destructive">
                  {errors.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              ) : null}
            </div>
            <SheetFooter>
              <Button disabled={errors.length > 0 || save.isPending} onClick={() => save.mutate(undefined)}>
                {save.isPending ? <Loader2 className="animate-spin" /> : null}
                {v.when === 'later' ? 'Schedule change' : 'Update price'}
              </Button>
            </SheetFooter>
          </div>
  );
}

function PricesTab({ initialSearch }: { initialSearch: string }) {
  const { can } = useSession();
  const canWrite = can('pricing.write');
  const canSeeCost = can('pricing.cost');
  const list = useListState({ brandId: '', categoryId: '', status: '' }, { search: initialSearch });
  const brands = useBrands();
  const categories = useCategories();
  const query = useQuery({ queryKey: ['pricing', list.params], queryFn: () => api.get<Paginated<PriceRow>>('pricing', list.params), placeholderData: (p) => p });
  const [editing, setEditing] = useState<PriceRow | null>(null);
  const rows = query.data?.data ?? [];
  const cols = canSeeCost ? 9 : 7;

  return (
    <div className="rounded-lg border bg-card">
      <FilterBar>
        <SearchInput value={list.search} onChange={list.setSearch} placeholder="Name, part number, SKU" />
        <SelectFilter value={list.filters.brandId} onChange={(v) => list.setFilter('brandId', v)} options={(brands.data ?? []).map((b) => ({ value: b.id, label: b.name }))} allLabel="All brands" />
        <SelectFilter value={list.filters.categoryId} onChange={(v) => list.setFilter('categoryId', v)} options={categoryOptions(categories.data)} allLabel="All categories" />
        <SelectFilter
          value={list.filters.status}
          onChange={(v) => list.setFilter('status', v)}
          options={[
            { value: 'ACTIVE', label: 'Active' },
            { value: 'DRAFT', label: 'Draft' },
            { value: 'INACTIVE', label: 'Inactive' },
          ]}
          allLabel="All except archived"
        />
      </FilterBar>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <SortableHead field="name" sort={list.sort} onSort={list.toggleSort}>
                Product
              </SortableHead>
              <TableHead className="text-right">MRP</TableHead>
              <SortableHead field="price" sort={list.sort} onSort={list.toggleSort} className="text-right">
                Selling price
              </SortableHead>
              <TableHead className="text-right">Discount</TableHead>
              <TableHead className="text-right">GST</TableHead>
              {canSeeCost ? <TableHead className="text-right">Cost</TableHead> : null}
              {canSeeCost ? <TableHead className="text-right">Margin</TableHead> : null}
              <TableHead>Scheduled</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState isLoading={query.isLoading} error={query.error} isEmpty={rows.length === 0} columns={cols} onRetry={() => void query.refetch()} empty={<EmptyState icon={IndianRupee} title="No products match" />} />
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="max-w-72">
                  <span className="line-clamp-1 font-medium">{r.name}</span>
                  <span className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
                    {r.partNumber} {r.status !== 'ACTIVE' ? <StatusBadge status={r.status} /> : null}
                  </span>
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatMoney(r.mrp)}</TableCell>
                <TableCell className={cn('text-right font-medium tabular-nums', r.price > r.mrp && 'text-brand')}>{formatMoney(r.price)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatPercent(r.discountPercent)}</TableCell>
                <TableCell className="text-right text-xs tabular-nums">
                  {r.gstRate}%<span className="block text-muted-foreground">{formatMoney(r.gstAmount)}</span>
                </TableCell>
                {canSeeCost ? <TableCell className="text-right tabular-nums">{formatMoney(r.costPrice)}</TableCell> : null}
                {canSeeCost ? (
                  <TableCell className={cn('text-right text-xs tabular-nums', (r.marginAmount ?? 0) < 0 && 'text-brand')}>
                    {r.marginAmount === null || r.marginAmount === undefined ? '—' : formatMoney(r.marginAmount)}
                    <span className="block text-muted-foreground">{formatPercent(r.marginPercent)}</span>
                  </TableCell>
                ) : null}
                <TableCell className="text-xs">
                  {r.nextScheduled ? (
                    <span className="flex items-center gap-1 text-sky-700">
                      <CalendarClock className="size-3.5" /> {formatMoney(r.nextScheduled.newPrice)} on {formatDateTime(r.nextScheduled.effectiveAt)}
                    </span>
                  ) : (
                    '—'
                  )}
                </TableCell>
                <TableCell>
                  {canWrite ? (
                    <Button size="icon-sm" variant="ghost" onClick={() => setEditing(r)} aria-label={`Change price of ${r.name}`}>
                      <Pencil />
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Pagination meta={query.data?.meta} onPageChange={list.setPage} onLimitChange={list.setLimit} />
      <PriceSheet row={editing} onOpenChange={(o) => !o && setEditing(null)} />
    </div>
  );
}

function BulkTab() {
  const { admin } = useSession();
  const brands = useBrands();
  const categories = useCategories();
  const [mode, setMode] = useState<'products' | 'brand' | 'category'>('products');
  const [products, setProducts] = useState<PickedProduct[]>([]);
  const [brandId, setBrandId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [status, setStatus] = useState('');
  const [target, setTarget] = useState<AdjustmentTarget>('price');
  const [method, setMethod] = useState<AdjustmentMethod>('percent');
  const [value, setValue] = useState('');
  const [rounding, setRounding] = useState<'paise' | 'rupee'>('paise');
  const [allowAboveMrp, setAllowAboveMrp] = useState(false);
  const [when, setWhen] = useState<'now' | 'later'>('now');
  const [effectiveAt, setEffectiveAt] = useState('');
  const [reason, setReason] = useState('');
  const [previewState, setPreviewState] = useState<{ signature: string; data: BulkPricePreview } | null>(null);
  const [confirming, setConfirming] = useState(false);

  const selection: BulkPriceRequest['selection'] =
    mode === 'products' ? { partIds: products.map((p) => p.id) } : mode === 'brand' ? { brandId: brandId || undefined, status: (status || undefined) as never } : { categoryId: categoryId || undefined, status: (status || undefined) as never };
  const request: BulkPriceRequest = {
    selection,
    target: method === 'discount_from_mrp' ? 'price' : target,
    method,
    value: Number(value),
    rounding,
    allowAboveMrp: allowAboveMrp || undefined,
    effectiveAt: when === 'later' ? (fromDateTimeInput(effectiveAt) ?? undefined) : undefined,
    reason: reason.trim() || undefined,
  };
  // A preview is only valid for the exact request it was computed for.
  const signature = JSON.stringify([request.selection, request.target, request.method, request.value, request.rounding, request.allowAboveMrp]);
  const preview = previewState?.signature === signature ? previewState.data : null;
  const ready = value !== '' && Number.isFinite(Number(value)) && (mode === 'products' ? products.length > 0 : mode === 'brand' ? Boolean(brandId) : Boolean(categoryId));

  const runPreview = useAction(() => api.post<BulkPricePreview>('pricing/bulk/preview', request), { onSuccess: (data) => setPreviewState({ signature, data }) });
  const apply = useAction(() => api.post<{ updated: number; scheduled: number; unchanged: number }>('pricing/bulk/apply', request), {
    success: (r) => (r.scheduled ? `${r.scheduled} price change(s) scheduled` : `${r.updated} price(s) updated`) + (r.unchanged ? `, ${r.unchanged} unchanged` : ''),
    invalidate: [['pricing'], ['products'], ['product']],
    onSuccess: () => setPreviewState(null),
  });
  const futureOk = when === 'now' || (fromDateTimeInput(effectiveAt) !== null && new Date(fromDateTimeInput(effectiveAt)!) > new Date());

  return (
    <div className="grid gap-6">
      <Section title="1. Choose products">
        <RadioGroup value={mode} onValueChange={(m) => setMode(m as typeof mode)} className="mb-3 flex flex-wrap gap-4">
          {(['products', 'brand', 'category'] as const).map((m) => (
            <label key={m} className="flex items-center gap-2 text-sm">
              <RadioGroupItem value={m} /> {m === 'products' ? 'Selected products' : m === 'brand' ? 'Whole brand' : 'Whole category (incl. sub-levels)'}
            </label>
          ))}
        </RadioGroup>
        {mode === 'products' ? <ProductPicker value={products} onChange={setProducts} max={500} /> : null}
        {mode !== 'products' ? (
          <div className="flex flex-wrap gap-2">
            {mode === 'brand' ? (
              <SelectFilter value={brandId} onChange={setBrandId} options={(brands.data ?? []).map((b) => ({ value: b.id, label: b.name }))} placeholder="Choose a brand" />
            ) : (
              <SelectFilter value={categoryId} onChange={setCategoryId} options={categoryOptions(categories.data)} placeholder="Choose a category" className="sm:w-64" />
            )}
            <SelectFilter
              value={status}
              onChange={setStatus}
              options={[
                { value: 'ACTIVE', label: 'Active only' },
                { value: 'DRAFT', label: 'Draft only' },
                { value: 'INACTIVE', label: 'Inactive only' },
              ]}
              allLabel="Any status"
            />
          </div>
        ) : null}
      </Section>

      <Section title="2. Adjustment">
        <div className="grid gap-4 md:grid-cols-4">
          <Field label="Method">
            <select className="h-8 rounded-lg border bg-transparent px-2 text-sm" value={method} onChange={(e) => setMethod(e.target.value as AdjustmentMethod)} aria-label="Method">
              <option value="percent">Change by %</option>
              <option value="fixed">Change by ₹ amount</option>
              <option value="discount_from_mrp">Price = MRP minus %</option>
            </select>
          </Field>
          <Field label="Apply to">
            <select className="h-8 rounded-lg border bg-transparent px-2 text-sm" value={method === 'discount_from_mrp' ? 'price' : target} disabled={method === 'discount_from_mrp'} onChange={(e) => setTarget(e.target.value as AdjustmentTarget)} aria-label="Apply to">
              <option value="price">Selling price</option>
              <option value="mrp">MRP</option>
              <option value="both">MRP and selling price</option>
            </select>
          </Field>
          <Field label={method === 'fixed' ? 'Amount (₹)' : 'Percent'} hint={method === 'discount_from_mrp' ? 'e.g. 10 = 10% below MRP' : 'Negative to decrease'}>
            <Input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value.trim())} placeholder={method === 'fixed' ? '-50' : '5'} />
          </Field>
          <Field label="Rounding">
            <select className="h-8 rounded-lg border bg-transparent px-2 text-sm" value={rounding} onChange={(e) => setRounding(e.target.value as 'paise' | 'rupee')} aria-label="Rounding">
              <option value="paise">To the paisa</option>
              <option value="rupee">To the rupee</option>
            </select>
          </Field>
        </div>
        {admin.role === 'SUPER_ADMIN' ? (
          <label className="mt-3 flex items-center gap-2 text-sm">
            <Checkbox checked={allowAboveMrp} onCheckedChange={(c) => setAllowAboveMrp(c === true)} /> Allow selling prices above MRP
          </label>
        ) : null}
        <div className="mt-4">
          <Button variant="outline" disabled={!ready || runPreview.isPending} onClick={() => runPreview.mutate(undefined)}>
            {runPreview.isPending ? <Loader2 className="animate-spin" /> : <Eye />} Preview changes
          </Button>
        </div>
      </Section>

      {preview ? (
        <Section
          title="3. Review"
          description={`${preview.summary.count} product(s) · ${preview.summary.changed} will change · ${preview.summary.withProblems} with problems`}
          actions={
            <Button size="sm" variant="outline" onClick={() => downloadCsv(`price-preview-${dateStamp()}.csv`, preview.rows.map((r) => ({ part_number: r.partNumber, name: r.name, old_mrp: r.oldMrp, new_mrp: r.newMrp, old_price: r.oldPrice, new_price: r.newPrice, change_percent: r.changePercent ?? '', problems: r.problems.join('; ') })))}>
              <Download /> CSV
            </Button>
          }
        >
          {preview.summary.withProblems ? (
            <p className="mb-3 rounded-md bg-rose-50 p-3 text-sm text-rose-800">
              {preview.summary.withProblems} product(s) would end up with an invalid price. The whole change is refused until these are fixed; adjust the value or narrow the selection.
            </p>
          ) : null}
          <div className="max-h-96 overflow-auto rounded-md border">
            <Table>
              <TableHeader className="sticky top-0 bg-card">
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead className="text-right">MRP</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                  <TableHead className="text-right">Change</TableHead>
                  <TableHead>Problems</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {preview.rows.slice(0, 500).map((r) => (
                  <TableRow key={r.id} className={r.problems.length ? 'bg-rose-50/70' : !r.changed ? 'text-muted-foreground' : undefined}>
                    <TableCell>
                      <span className="font-mono text-xs">{r.partNumber}</span> <span className="text-sm">{r.name}</span>
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums whitespace-nowrap">
                      {r.oldMrp !== r.newMrp ? (
                        <>
                          <span className="line-through">{formatMoney(r.oldMrp)}</span> → {formatMoney(r.newMrp)}
                        </>
                      ) : (
                        formatMoney(r.oldMrp)
                      )}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums whitespace-nowrap">
                      {r.oldPrice !== r.newPrice ? (
                        <>
                          <span className="line-through">{formatMoney(r.oldPrice)}</span> → <strong>{formatMoney(r.newPrice)}</strong>
                        </>
                      ) : (
                        formatMoney(r.oldPrice)
                      )}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">{r.changePercent === null ? '—' : `${r.changePercent > 0 ? '+' : ''}${r.changePercent}%`}</TableCell>
                    <TableCell className="text-xs text-brand">{r.problems.join('; ')}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <Field label="When">
              <RadioGroup value={when} onValueChange={(w) => setWhen(w as 'now' | 'later')} className="flex gap-4">
                <label className="flex items-center gap-2 text-sm">
                  <RadioGroupItem value="now" /> Now
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <RadioGroupItem value="later" /> Schedule
                </label>
              </RadioGroup>
            </Field>
            {when === 'later' ? (
              <Field label="Effective from" htmlFor="bulk-at">
                <Input id="bulk-at" type="datetime-local" value={effectiveAt} onChange={(e) => setEffectiveAt(e.target.value)} />
              </Field>
            ) : (
              <div />
            )}
            <Field label="Reason" htmlFor="bulk-reason" required>
              <Input id="bulk-reason" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Diwali sale" />
            </Field>
          </div>
          <div className="mt-4 flex justify-end">
            <Button disabled={preview.summary.withProblems > 0 || preview.summary.changed === 0 || reason.trim().length < 3 || !futureOk} onClick={() => setConfirming(true)}>
              {when === 'later' ? <CalendarClock /> : <IndianRupee />}
              {when === 'later' ? `Schedule ${preview.summary.changed} change(s)` : `Apply ${preview.summary.changed} change(s)`}
            </Button>
          </div>
        </Section>
      ) : null}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={when === 'later' ? 'Schedule these price changes?' : 'Apply these price changes now?'}
        description={`${preview?.summary.changed ?? 0} product(s) will change. Prices are recalculated on the server against current values and recorded in price history. Customers see new prices immediately${when === 'later' ? ' after the scheduled time' : ''}.`}
        confirmLabel={when === 'later' ? 'Schedule' : 'Apply'}
        onConfirm={() => apply.mutateAsync(undefined)}
      />
    </div>
  );
}

function HistoryTab() {
  const { can } = useSession();
  const canSeeCost = can('pricing.cost');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const list = useListState({});
  const params = { ...list.params, search: undefined, from: fromDateInput(from), to: fromDateInput(to, true), sortOrder: 'desc' };
  const query = useQuery({ queryKey: ['pricing', 'history', params], queryFn: () => api.get<Paginated<PriceHistoryRow>>('pricing/history', params), placeholderData: (p) => p });
  const rows = query.data?.data ?? [];
  return (
    <div className="rounded-lg border bg-card">
      <FilterBar>
        <label className="flex items-center gap-2 text-sm">
          From <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
        </label>
        <label className="flex items-center gap-2 text-sm">
          To <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
        </label>
      </FilterBar>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>When</TableHead>
            <TableHead>Product</TableHead>
            <TableHead className="text-right">MRP</TableHead>
            <TableHead className="text-right">Price</TableHead>
            {canSeeCost ? <TableHead className="text-right">Cost</TableHead> : null}
            <TableHead>Source</TableHead>
            <TableHead>Reason</TableHead>
            <TableHead>By</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableState isLoading={query.isLoading} error={query.error} isEmpty={rows.length === 0} columns={canSeeCost ? 8 : 7} onRetry={() => void query.refetch()} empty={<EmptyState icon={History} title="No price changes in this period" />} />
          {rows.map((h) => (
            <TableRow key={h.id}>
              <TableCell className="text-xs whitespace-nowrap">{formatDateTime(h.createdAt)}</TableCell>
              <TableCell>
                <span className="font-mono text-xs">{h.part.partNumber}</span> <span className="text-sm">{h.part.name}</span>
              </TableCell>
              <TableCell className="text-right text-xs tabular-nums whitespace-nowrap">{h.oldMrp === h.newMrp ? formatMoney(h.newMrp) : `${formatMoney(h.oldMrp)} → ${formatMoney(h.newMrp)}`}</TableCell>
              <TableCell className="text-right text-xs tabular-nums whitespace-nowrap">{h.oldPrice === h.newPrice ? formatMoney(h.newPrice) : `${formatMoney(h.oldPrice)} → ${formatMoney(h.newPrice)}`}</TableCell>
              {canSeeCost ? <TableCell className="text-right text-xs tabular-nums whitespace-nowrap">{h.oldCostPrice === h.newCostPrice ? formatMoney(h.newCostPrice) : `${formatMoney(h.oldCostPrice)} → ${formatMoney(h.newCostPrice)}`}</TableCell> : null}
              <TableCell>
                <StatusBadge status={h.source} label={humanize(h.source)} tone="neutral" />
              </TableCell>
              <TableCell className="max-w-56 text-xs text-muted-foreground">{h.reason ?? '—'}</TableCell>
              <TableCell className="text-xs">{h.changedBy}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Pagination meta={query.data?.meta} onPageChange={list.setPage} onLimitChange={list.setLimit} />
    </div>
  );
}

function SchedulesTab() {
  const { can } = useSession();
  const list = useListState({ status: 'PENDING' });
  const query = useQuery({ queryKey: ['pricing', 'schedules', list.params], queryFn: () => api.get<Paginated<ScheduledPriceRow>>('pricing/schedules', { ...list.params, search: undefined }) });
  const cancel = useConfirm<ScheduledPriceRow>();
  const doCancel = useAction((id: string) => api.post(`pricing/schedules/${id}/cancel`), { success: 'Scheduled change cancelled', invalidate: [['pricing']] });
  const rows = query.data?.data ?? [];
  return (
    <div className="rounded-lg border bg-card">
      <FilterBar>
        <SelectFilter
          value={list.filters.status}
          onChange={(v) => list.setFilter('status', v)}
          options={(['PENDING', 'APPLIED', 'CANCELLED', 'FAILED'] as ScheduledPriceStatus[]).map((s) => ({ value: s, label: humanize(s) }))}
          allLabel="All statuses"
        />
      </FilterBar>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Effective</TableHead>
            <TableHead>Product</TableHead>
            <TableHead className="text-right">Now</TableHead>
            <TableHead className="text-right">New</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Reason</TableHead>
            <TableHead className="w-10" />
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableState isLoading={query.isLoading} error={query.error} isEmpty={rows.length === 0} columns={7} onRetry={() => void query.refetch()} empty={<EmptyState icon={CalendarClock} title="No scheduled price changes" />} />
          {rows.map((s) => (
            <TableRow key={s.id}>
              <TableCell className="text-xs whitespace-nowrap">{formatDateTime(s.effectiveAt)}</TableCell>
              <TableCell>
                <span className="font-mono text-xs">{s.part.partNumber}</span> <span className="text-sm">{s.part.name}</span>
              </TableCell>
              <TableCell className="text-right text-xs tabular-nums">
                {formatMoney(s.part.currentPrice)}
                <span className="block text-muted-foreground">MRP {formatMoney(s.part.currentMrp)}</span>
              </TableCell>
              <TableCell className="text-right text-xs font-medium tabular-nums">
                {formatMoney(s.newPrice)}
                {s.newMrp !== null ? <span className="block font-normal text-muted-foreground">MRP {formatMoney(s.newMrp)}</span> : null}
              </TableCell>
              <TableCell>
                <StatusBadge status={s.status} />
                {s.failureReason ? <span className="mt-1 block max-w-48 text-xs text-brand">{s.failureReason}</span> : null}
              </TableCell>
              <TableCell className="max-w-48 text-xs text-muted-foreground">{s.reason ?? '—'}</TableCell>
              <TableCell>
                {s.status === 'PENDING' && can('pricing.write') ? (
                  <Button size="icon-sm" variant="ghost" onClick={() => cancel.ask(s)} aria-label="Cancel scheduled change">
                    <XCircle />
                  </Button>
                ) : null}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Pagination meta={query.data?.meta} onPageChange={list.setPage} onLimitChange={list.setLimit} />
      <ConfirmDialog
        open={cancel.open}
        onOpenChange={cancel.onOpenChange}
        title="Cancel this scheduled price change?"
        description={cancel.target ? `${cancel.target.part.name} will keep its current price.` : undefined}
        confirmLabel="Cancel change"
        destructive
        onConfirm={() => doCancel.mutateAsync(cancel.target!.id)}
      />
    </div>
  );
}

function PricingView() {
  const { can } = useSession();
  const router = useRouter();
  const url = useSearchParams();
  const tab = url.get('tab') ?? 'prices';
  async function exportPrices() {
    try {
      const out: PriceRow[] = [];
      for (let page = 1; page <= 25; page++) {
        const res = await api.get<Paginated<PriceRow>>('pricing', { page, limit: 200 });
        out.push(...res.data);
        if (page >= res.meta.totalPages) break;
      }
      downloadCsv(
        `prices-${dateStamp()}.csv`,
        out.map((r) => ({ part_number: r.partNumber, sku: r.sku ?? '', name: r.name, status: r.status, mrp: r.mrp, price: r.price, discount_percent: r.discountPercent, gst_rate: r.gstRate, ...(r.costPrice !== undefined ? { cost_price: r.costPrice ?? '', margin_percent: r.marginPercent ?? '' } : {}) })),
      );
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  return (
    <>
      <PageHeader
        title="Pricing"
        description="MRP and selling prices for mobile and web. The server validates every change; selling price may not exceed MRP."
        actions={
          <Button variant="outline" onClick={() => void exportPrices()}>
            <Download /> Export prices
          </Button>
        }
      />
      <Tabs value={tab} onValueChange={(t) => router.replace(`/pricing?tab=${t}`, { scroll: false })}>
        <TabsList className="mb-4">
          <TabsTrigger value="prices">Prices</TabsTrigger>
          {can('pricing.write') ? <TabsTrigger value="bulk">Bulk change</TabsTrigger> : null}
          <TabsTrigger value="schedules">Scheduled</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>
        <TabsContent value="prices">
          <PricesTab initialSearch={url.get('search') ?? ''} />
        </TabsContent>
        {can('pricing.write') ? (
          <TabsContent value="bulk">
            <BulkTab />
          </TabsContent>
        ) : null}
        <TabsContent value="schedules">
          <SchedulesTab />
        </TabsContent>
        <TabsContent value="history">
          <HistoryTab />
        </TabsContent>
      </Tabs>
    </>
  );
}

export default function PricingPage() {
  return (
    <RequirePermission permissions={['pricing.read']}>
      <Suspense>
        <PricingView />
      </Suspense>
    </RequirePermission>
  );
}
