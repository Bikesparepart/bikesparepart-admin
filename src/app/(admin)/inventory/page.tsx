'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowRightLeft, Download, FileSpreadsheet, History, Loader2, Upload, Warehouse } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Field, FilterBar, SearchInput, SelectFilter } from '@/components/common/filters';
import { EmptyState, PageHeader, RequirePermission, TableState } from '@/components/common/page';
import { Pagination } from '@/components/common/pagination';
import { SortableHead } from '@/components/common/sortable-head';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useAction } from '@/hooks/use-action';
import { useListState } from '@/hooks/use-list-state';
import { categoryOptions, useBrands, useCategories } from '@/hooks/use-lookups';
import { useSession } from '@/hooks/use-session';
import { api, errorMessages } from '@/lib/api';
import { formatDateTime, formatNumber, fromDateInput, humanize } from '@/lib/format';
import { previewBalance } from '@/lib/inventory';
import { dateStamp, downloadCsv, parseSpreadsheet } from '@/lib/spreadsheet';
import { cn } from '@/lib/utils';
import { MANUAL_MOVEMENT_TYPES, STOCK_MOVEMENT_TYPES, type InventoryRow, type ManualMovementType, type Paginated, type StockMovement } from '@/types/api';

const TYPE_HELP: Record<ManualMovementType, string> = {
  STOCK_IN: 'Goods received from a supplier. Adds the quantity.',
  STOCK_OUT: 'Damaged, lost or used internally. Subtracts the quantity.',
  ADJUSTMENT: 'Physical count. Enter the counted quantity; the difference is recorded.',
  RETURN: 'Customer return back into sellable stock. Adds the quantity.',
};

function MovementForm({ row, onDone }: { row: InventoryRow; onDone: () => void }) {
  const [type, setType] = useState<ManualMovementType>('STOCK_IN');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [threshold, setThreshold] = useState(String(row.lowStockThreshold));
  const qty = /^\d+$/.test(quantity) ? Number(quantity) : null;
  const after = qty === null ? null : previewBalance(type, qty, row.available);
  const problem =
    qty === null ? null : type !== 'ADJUSTMENT' && qty === 0 ? 'Quantity must be at least 1' : after !== null && after < 0 ? `Only ${row.available} available` : type === 'ADJUSTMENT' && qty === row.available ? 'Counted quantity equals current stock' : null;

  const record = useAction(() => api.post(`inventory/${row.id}/movements`, { type, quantity: qty, reason: reason.trim() }), {
    success: 'Stock updated',
    invalidate: [['inventory'], ['products'], ['product'], ['dashboard']],
    onSuccess: onDone,
  });
  const saveThreshold = useAction(() => api.patch(`inventory/${row.id}/threshold`, { lowStockThreshold: Number(threshold) }), {
    success: 'Low-stock threshold saved',
    invalidate: [['inventory'], ['products'], ['dashboard']],
  });

  return (
    <div className="flex h-full flex-col">
      <SheetHeader>
        <SheetTitle>Adjust stock</SheetTitle>
        <SheetDescription>
          {row.name} · <span className="font-mono">{row.partNumber}</span>
        </SheetDescription>
      </SheetHeader>
      <div className="grid flex-1 content-start gap-4 overflow-y-auto px-4">
        <div className="grid grid-cols-3 gap-2 text-center text-sm">
          <div className="rounded-md border p-2">
            <p className="text-xs text-muted-foreground">Available</p>
            <p className="text-lg font-semibold tabular-nums">{row.available}</p>
          </div>
          <div className="rounded-md border p-2">
            <p className="text-xs text-muted-foreground">Reserved</p>
            <p className="text-lg font-semibold tabular-nums">{row.reserved}</p>
          </div>
          <div className="rounded-md border p-2">
            <p className="text-xs text-muted-foreground">On hand</p>
            <p className="text-lg font-semibold tabular-nums">{row.onHand}</p>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">Reserved = units in placed or confirmed orders, already deducted from available.</p>
        <Field label="Movement">
          <div className="grid grid-cols-2 gap-2">
            {MANUAL_MOVEMENT_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                aria-pressed={type === t}
                className={cn('rounded-md border px-3 py-2 text-left text-sm', type === t ? 'border-slate-900 bg-slate-900 text-white' : 'hover:bg-muted')}
              >
                {humanize(t)}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{TYPE_HELP[type]}</p>
        </Field>
        <Field label={type === 'ADJUSTMENT' ? 'Counted quantity' : 'Quantity'} htmlFor="mv-qty" required error={problem ?? undefined}>
          <Input id="mv-qty" inputMode="numeric" value={quantity} onChange={(e) => setQuantity(e.target.value.trim())} />
        </Field>
        {after !== null && !problem ? (
          <p className="text-sm">
            Available after: <strong className="tabular-nums">{after}</strong>
          </p>
        ) : null}
        <Field label="Reason" htmlFor="mv-reason" required hint="e.g. GRN-1042 from supplier, cycle count 10 Dec">
          <Textarea id="mv-reason" rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <div className="border-t pt-4">
          <Field label="Low-stock alert at" htmlFor="mv-threshold">
            <div className="flex gap-2">
              <Input id="mv-threshold" inputMode="numeric" value={threshold} onChange={(e) => setThreshold(e.target.value.trim())} className="w-32" />
              <Button
                variant="outline"
                disabled={!/^\d+$/.test(threshold) || Number(threshold) === row.lowStockThreshold || saveThreshold.isPending}
                onClick={() => saveThreshold.mutate(undefined)}
              >
                Save threshold
              </Button>
            </div>
          </Field>
        </div>
      </div>
      <SheetFooter>
        <Button disabled={qty === null || problem !== null || reason.trim().length < 3 || record.isPending} onClick={() => record.mutate(undefined)}>
          {record.isPending ? <Loader2 className="animate-spin" /> : null} Record movement
        </Button>
      </SheetFooter>
    </div>
  );
}

interface BulkLine {
  line: number;
  sku?: string;
  partNumber?: string;
  type: string;
  quantity: number;
}

function BulkStockDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <BulkStockBody onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function BulkStockBody({ onClose }: { onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [lines, setLines] = useState<BulkLine[]>([]);
  const [fileProblems, setFileProblems] = useState<string[]>([]);
  const [serverProblems, setServerProblems] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const apply = useAction(
    () => api.post<{ updated: number }>('inventory/bulk', { reason: reason.trim(), items: lines.map(({ sku, partNumber, type, quantity }) => ({ sku, partNumber, type, quantity })) }),
    { success: (r) => `${r.updated} stock movement(s) recorded`, invalidate: [['inventory'], ['products'], ['dashboard']], onSuccess: onClose },
  );

  async function read(file: File) {
    setBusy(true);
    setFileProblems([]);
    setServerProblems([]);
    try {
      const rows = await parseSpreadsheet(file);
      const problems: string[] = [];
      const parsed: BulkLine[] = rows.map((r, i) => {
        const line = i + 1;
        const sku = (r.sku ?? '').trim() || undefined;
        const partNumber = (r.part_number ?? r.partNumber ?? '').trim() || undefined;
        const type = (r.type ?? '').trim().toUpperCase();
        const quantity = Number((r.quantity ?? '').trim());
        if (!sku && !partNumber) problems.push(`Row ${line}: give sku or part_number`);
        if (!(MANUAL_MOVEMENT_TYPES as readonly string[]).includes(type)) problems.push(`Row ${line}: type must be one of ${MANUAL_MOVEMENT_TYPES.join(', ')}`);
        if (!Number.isInteger(quantity) || quantity < 0) problems.push(`Row ${line}: quantity must be a whole number`);
        return { line, sku, partNumber, type, quantity };
      });
      if (parsed.length > 2000) problems.push('At most 2000 rows per upload');
      setLines(parsed);
      setFileProblems(problems);
    } catch (error) {
      setFileProblems(errorMessages(error));
      setLines([]);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Bulk stock update</DialogTitle>
        <DialogDescription>
          All-or-nothing: if any line fails (unknown product, not enough stock) nothing is saved and the problems are listed. Columns: sku or part_number, type ({MANUAL_MOVEMENT_TYPES.join(' / ')}), quantity.
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4">
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() =>
              downloadCsv('stock-update-template.csv', [
                { sku: '', part_number: 'EXAMPLE-123', type: 'STOCK_IN', quantity: '10' },
                { sku: 'KBS-0001', part_number: '', type: 'ADJUSTMENT', quantity: '4' },
              ])
            }
          >
            <Download /> Template
          </Button>
          <Button variant="outline" onClick={() => input.current?.click()} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <FileSpreadsheet />} Choose CSV / XLSX
          </Button>
          <input ref={input} type="file" accept=".csv,.xlsx" className="hidden" onChange={(e) => e.target.files?.[0] && void read(e.target.files[0])} />
        </div>
        {fileProblems.length ? (
          <ul className="max-h-40 overflow-y-auto rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            {fileProblems.slice(0, 50).map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        ) : null}
        {serverProblems.length ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            <p className="font-medium">Nothing was saved:</p>
            <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5">
              {serverProblems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {lines.length ? (
          <div className="max-h-64 overflow-auto rounded-md border">
            <Table>
              <TableHeader className="sticky top-0 bg-card">
                <TableRow>
                  <TableHead>Row</TableHead>
                  <TableHead>SKU / part no.</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lines.slice(0, 300).map((l) => (
                  <TableRow key={l.line}>
                    <TableCell className="text-muted-foreground tabular-nums">{l.line}</TableCell>
                    <TableCell className="font-mono text-xs">{l.sku ?? l.partNumber ?? '—'}</TableCell>
                    <TableCell>{l.type}</TableCell>
                    <TableCell className="text-right tabular-nums">{Number.isFinite(l.quantity) ? l.quantity : '?'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : null}
        <Field label="Reason" htmlFor="bulk-reason" required>
          <Input id="bulk-reason" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Stock take December 2026" />
        </Field>
      </div>
      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={lines.length === 0 || fileProblems.length > 0 || reason.trim().length < 3 || apply.isPending}
          onClick={() =>
            apply.mutate(undefined, {
              onError: (error) => setServerProblems(errorMessages(error)),
            })
          }
        >
          {apply.isPending ? <Loader2 className="animate-spin" /> : <Upload />} Apply {lines.length} line(s)
        </Button>
      </DialogFooter>
    </>
  );
}

function StockTab({ initialSearch, initialStock }: { initialSearch: string; initialStock: string }) {
  const { can } = useSession();
  const canWrite = can('inventory.write');
  const list = useListState({ brandId: '', categoryId: '', stock: initialStock }, { search: initialSearch });
  const brands = useBrands();
  const categories = useCategories();
  const query = useQuery({ queryKey: ['inventory', list.params], queryFn: () => api.get<Paginated<InventoryRow>>('inventory', list.params), placeholderData: (p) => p });
  const [editing, setEditing] = useState<InventoryRow | null>(null);
  const rows = query.data?.data ?? [];
  return (
    <div className="rounded-lg border bg-card">
      <FilterBar>
        <SearchInput value={list.search} onChange={list.setSearch} placeholder="Name, part number, SKU" />
        <SelectFilter value={list.filters.brandId} onChange={(v) => list.setFilter('brandId', v)} options={(brands.data ?? []).map((b) => ({ value: b.id, label: b.name }))} allLabel="All brands" />
        <SelectFilter value={list.filters.categoryId} onChange={(v) => list.setFilter('categoryId', v)} options={categoryOptions(categories.data)} allLabel="All categories" />
        <SelectFilter
          value={list.filters.stock}
          onChange={(v) => list.setFilter('stock', v)}
          options={[
            { value: 'in', label: 'In stock' },
            { value: 'low', label: 'Low stock' },
            { value: 'out', label: 'Out of stock' },
          ]}
          allLabel="Any stock level"
        />
      </FilterBar>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <SortableHead field="name" sort={list.sort} onSort={list.toggleSort}>
                Product
              </SortableHead>
              <TableHead>Brand · Category</TableHead>
              <SortableHead field="stock" sort={list.sort} onSort={list.toggleSort} className="text-right">
                Available
              </SortableHead>
              <TableHead className="text-right">Reserved</TableHead>
              <TableHead className="text-right">On hand</TableHead>
              <TableHead className="text-right">Alert at</TableHead>
              <TableHead>State</TableHead>
              <TableHead>Last movement</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState isLoading={query.isLoading} error={query.error} isEmpty={rows.length === 0} columns={9} onRetry={() => void query.refetch()} empty={<EmptyState icon={Warehouse} title="No products match" />} />
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="max-w-72">
                  <span className="line-clamp-1 font-medium">{r.name}</span>
                  <span className="font-mono text-xs text-muted-foreground">
                    {r.partNumber}
                    {r.sku ? ` · ${r.sku}` : ''}
                  </span>
                </TableCell>
                <TableCell className="text-xs">
                  {r.brand.name}
                  <span className="block text-muted-foreground">{r.category.name}</span>
                </TableCell>
                <TableCell className="text-right font-medium tabular-nums">{formatNumber(r.available)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(r.reserved)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(r.onHand)}</TableCell>
                <TableCell className="text-right text-muted-foreground tabular-nums">{r.lowStockThreshold}</TableCell>
                <TableCell>
                  <StatusBadge status={r.stockState} />
                </TableCell>
                <TableCell className="text-xs whitespace-nowrap text-muted-foreground">{formatDateTime(r.lastMovementAt)}</TableCell>
                <TableCell>
                  {canWrite ? (
                    <Button size="icon-sm" variant="ghost" onClick={() => setEditing(r)} aria-label={`Adjust stock of ${r.name}`}>
                      <ArrowRightLeft />
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Pagination meta={query.data?.meta} onPageChange={list.setPage} onLimitChange={list.setLimit} />
      <Sheet open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <SheetContent className="w-full sm:max-w-md">{editing ? <MovementForm key={editing.id} row={editing} onDone={() => setEditing(null)} /> : null}</SheetContent>
      </Sheet>
    </div>
  );
}

function MovementsTab() {
  const list = useListState({ type: '' });
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const params = { ...list.params, search: undefined, type: list.filters.type || undefined, from: fromDateInput(from), to: fromDateInput(to, true) };
  const query = useQuery({ queryKey: ['inventory', 'movements', params], queryFn: () => api.get<Paginated<StockMovement>>('inventory/movements', params), placeholderData: (p) => p });
  const rows = query.data?.data ?? [];
  return (
    <div className="rounded-lg border bg-card">
      <FilterBar>
        <SelectFilter value={list.filters.type} onChange={(v) => list.setFilter('type', v)} options={STOCK_MOVEMENT_TYPES.map((t) => ({ value: t, label: humanize(t) }))} allLabel="All movement types" />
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
            <TableHead>Type</TableHead>
            <TableHead className="text-right">Qty</TableHead>
            <TableHead className="text-right">Balance after</TableHead>
            <TableHead>Reason / order</TableHead>
            <TableHead>By</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableState isLoading={query.isLoading} error={query.error} isEmpty={rows.length === 0} columns={7} onRetry={() => void query.refetch()} empty={<EmptyState icon={History} title="No stock movements in this period" />} />
          {rows.map((m) => (
            <TableRow key={m.id}>
              <TableCell className="text-xs whitespace-nowrap">{formatDateTime(m.createdAt)}</TableCell>
              <TableCell>
                <span className="font-mono text-xs">{m.part.partNumber}</span> <span className="text-sm">{m.part.name}</span>
              </TableCell>
              <TableCell>
                <StatusBadge status={m.type} label={humanize(m.type)} tone={m.type === 'STOCK_OUT' || m.type === 'ORDER_PLACED' ? 'warning' : m.type === 'ADJUSTMENT' ? 'neutral' : 'success'} />
              </TableCell>
              <TableCell className="text-right tabular-nums">{m.quantity}</TableCell>
              <TableCell className="text-right tabular-nums">{m.balanceAfter}</TableCell>
              <TableCell className="max-w-64 text-xs text-muted-foreground">{m.order ? `Order ${m.order.orderCode ?? ''}` : (m.reason ?? '—')}</TableCell>
              <TableCell className="text-xs">{m.by}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Pagination meta={query.data?.meta} onPageChange={list.setPage} onLimitChange={list.setLimit} />
    </div>
  );
}

function InventoryView() {
  const { can } = useSession();
  const router = useRouter();
  const url = useSearchParams();
  const tab = url.get('tab') ?? 'stock';
  const [bulkOpen, setBulkOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  async function exportStock() {
    setExporting(true);
    try {
      const out: InventoryRow[] = [];
      for (let page = 1; page <= 25; page++) {
        const res = await api.get<Paginated<InventoryRow>>('inventory', { page, limit: 200 });
        out.push(...res.data);
        if (page >= res.meta.totalPages) break;
      }
      downloadCsv(
        `stock-${dateStamp()}.csv`,
        out.map((r) => ({ part_number: r.partNumber, sku: r.sku ?? '', name: r.name, status: r.status, available: r.available, reserved: r.reserved, on_hand: r.onHand, low_stock_threshold: r.lowStockThreshold, state: r.stockState })),
      );
    } catch (error) {
      toast.error(errorMessages(error).join(' '));
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Inventory"
        description="Available stock is shared by mobile and web orders. Every change is recorded as a stock movement."
        actions={
          <>
            <Button variant="outline" onClick={() => void exportStock()} disabled={exporting}>
              {exporting ? <Loader2 className="animate-spin" /> : <Download />} Export stock
            </Button>
            {can('inventory.write') ? (
              <Button onClick={() => setBulkOpen(true)}>
                <Upload /> Bulk update
              </Button>
            ) : null}
          </>
        }
      />
      <Tabs value={tab} onValueChange={(t) => router.replace(`/inventory?tab=${t}`, { scroll: false })}>
        <TabsList className="mb-4">
          <TabsTrigger value="stock">Stock levels</TabsTrigger>
          <TabsTrigger value="movements">Movements</TabsTrigger>
        </TabsList>
        <TabsContent value="stock">
          <StockTab initialSearch={url.get('search') ?? ''} initialStock={['in', 'low', 'out'].includes(url.get('stock') ?? '') ? url.get('stock')! : ''} />
        </TabsContent>
        <TabsContent value="movements">
          <MovementsTab />
        </TabsContent>
      </Tabs>
      <BulkStockDialog open={bulkOpen} onOpenChange={setBulkOpen} />
    </>
  );
}

export default function InventoryPage() {
  return (
    <RequirePermission permissions={['inventory.read']}>
      <Suspense>
        <InventoryView />
      </Suspense>
    </RequirePermission>
  );
}
