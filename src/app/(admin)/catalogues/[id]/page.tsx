'use client';

import { useQuery } from '@tanstack/react-query';
import { Archive, Eye, Loader2, MousePointerClick, Pencil, Send, Tag, Trash2, Undo2 } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { PlateDiagram } from '@/components/catalogues/plate-diagram';
import { ConfirmDialog, useConfirm } from '@/components/common/confirm-dialog';
import { Field } from '@/components/common/filters';
import { DetailList, ErrorState, PageHeader, RequirePermission, Section, StatCard } from '@/components/common/page';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAction } from '@/hooks/use-action';
import { categoryOptions, useCategories } from '@/hooks/use-lookups';
import { useSession } from '@/hooks/use-session';
import { api } from '@/lib/api';
import { formatDateTime, formatMoney, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { CatalogueDetail, CataloguePlate, CataloguePlateItem, Hotspot } from '@/types/api';

const naturalFig = (a: string, b: string) => Number.parseInt(a, 10) - Number.parseInt(b, 10) || a.localeCompare(b);

function PlateEditor({ catalogueId, plate, canWrite, onClose }: { catalogueId: string; plate: CataloguePlate; canWrite: boolean; onClose: () => void }) {
  const categories = useCategories();
  const items = useQuery({ queryKey: ['catalogues', catalogueId, 'plates', plate.id, 'items'], queryFn: () => api.get<CataloguePlateItem[]>(`catalogues/${catalogueId}/plates/${plate.id}/items`) });
  const [title, setTitle] = useState(plate.title);
  const [categoryId, setCategoryId] = useState(plate.category?.id ?? '');
  const [hotspots, setHotspots] = useState<Hotspot[]>(plate.hotspots);
  const [placeFig, setPlaceFig] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
  const save = useAction(
    () => api.patch<CataloguePlate>(`catalogues/${catalogueId}/plates/${plate.id}`, { title: title.trim(), categoryId: categoryId || undefined, hotspots }),
    { success: `Plate ${plate.plateNo} saved`, invalidate: [['catalogues', catalogueId]], onSuccess: onClose },
  );
  const figs = [...new Set((items.data ?? []).map((i) => i.figNo))].sort(naturalFig);
  const placed = new Set(hotspots.map((h) => h.figNo));
  const dirty = title.trim() !== plate.title || categoryId !== (plate.category?.id ?? '') || JSON.stringify(hotspots) !== JSON.stringify(plate.hotspots);

  return (
    <>
      <SheetHeader>
        <SheetTitle>
          Plate {plate.plateNo}: {plate.title}
        </SheetTitle>
        <SheetDescription>
          {canWrite ? 'Choose a figure, then click the drawing to place it. Drag pins to move them; select a pin and press Delete to remove it.' : 'Call-outs as customers see them.'}
        </SheetDescription>
      </SheetHeader>
      <div className="grid gap-4 overflow-y-auto px-4 pb-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Title">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} disabled={!canWrite} maxLength={160} />
          </Field>
          <Field label="Assembly">
            <Select value={categoryId} onValueChange={setCategoryId} disabled={!canWrite}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Choose assembly" />
              </SelectTrigger>
              <SelectContent>
                {categoryOptions(categories.data, (c) => c.isActive && !c.archivedAt).map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <PlateDiagram
          src={plate.diagramUrl}
          width={plate.diagramWidth}
          height={plate.diagramHeight}
          hotspots={hotspots}
          highlight={highlight ?? placeFig}
          editable={canWrite}
          placeFig={placeFig}
          onChange={setHotspots}
          onPinClick={(fig) => setHighlight(fig)}
        />
        {canWrite && plate.diagramUrl ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
              <MousePointerClick className="size-3.5" /> Place:
            </span>
            {figs.map((fig) => (
              <button
                key={fig}
                type="button"
                onClick={() => setPlaceFig(placeFig === fig ? null : fig)}
                className={cn(
                  'min-w-8 rounded-md border px-1.5 py-0.5 text-xs font-semibold tabular-nums',
                  placeFig === fig ? 'border-slate-950 bg-amber-300 text-slate-950' : placed.has(fig) ? 'bg-muted text-muted-foreground' : 'border-amber-400 text-amber-800',
                )}
                title={placed.has(fig) ? 'Placed; click to add another pin' : 'Not placed yet'}
              >
                {fig}
              </button>
            ))}
          </div>
        ) : null}
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fig.</TableHead>
                <TableHead>Part</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead className="text-right">Price</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.isLoading ? (
                <TableRow>
                  <TableCell colSpan={5}>
                    <Skeleton className="h-24 w-full" />
                  </TableCell>
                </TableRow>
              ) : null}
              {(items.data ?? []).map((item) => (
                <TableRow
                  key={item.id}
                  onMouseEnter={() => setHighlight(item.figNo)}
                  onMouseLeave={() => setHighlight(null)}
                  className={cn(highlight === item.figNo && 'bg-amber-50')}
                >
                  <TableCell className="tabular-nums">{item.figNo}</TableCell>
                  <TableCell>
                    <Link href={`/products/${item.part.id}`} className="font-mono text-xs hover:underline">
                      {item.part.partNumber}
                    </Link>
                    <span className="block text-xs">{item.description}</span>
                    {item.remarks ? <span className="block text-xs text-muted-foreground">{item.remarks}</span> : null}
                  </TableCell>
                  <TableCell className="text-right text-xs">{item.quantity}</TableCell>
                  <TableCell className="text-right text-xs tabular-nums">{item.part.price > 0 ? formatMoney(item.part.price) : '—'}</TableCell>
                  <TableCell>
                    <StatusBadge status={item.part.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
      {canWrite ? (
        <SheetFooter className="flex-row justify-end border-t">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate(undefined)} disabled={!dirty || save.isPending || !title.trim()}>
            {save.isPending ? <Loader2 className="animate-spin" /> : null} Save plate
          </Button>
        </SheetFooter>
      ) : null}
    </>
  );
}

function CatalogueView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { can } = useSession();
  const canWrite = can('catalog.write');
  const query = useQuery({ queryKey: ['catalogues', id], queryFn: () => api.get<CatalogueDetail>(`catalogues/${id}`) });
  const [editing, setEditing] = useState<CataloguePlate | null>(null);
  const confirmPublish = useConfirm<CatalogueDetail>();
  const confirmArchive = useConfirm<CatalogueDetail>();
  const confirmDelete = useConfirm<CatalogueDetail>();
  const invalidate = [['catalogues']];
  const publish = useAction(() => api.post(`catalogues/${id}/publish`), { success: 'Published: customers can now browse these plates', invalidate });
  const archive = useAction(() => api.post(`catalogues/${id}/archive`), { success: 'Catalogue archived', invalidate });
  const remove = useAction(() => api.delete(`catalogues/${id}`), { success: 'Catalogue deleted', invalidate, onSuccess: () => router.push('/catalogues') });

  if (query.error) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const doc = query.data;
  if (!doc) return <Skeleton className="h-96 w-full" />;

  const rows = doc.plates.reduce((n, p) => n + p.itemCount, 0);
  const onSale = doc.plates.reduce((n, p) => n + p.activeCount, 0);
  const withoutDiagram = doc.plates.filter((p) => !p.diagramUrl).length;
  const unplaced = doc.plates.filter((p) => p.diagramUrl && p.hotspots.length === 0).length;

  return (
    <>
      <PageHeader
        title={doc.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={doc.status} tone={doc.status === 'PUBLISHED' ? 'success' : doc.status === 'DRAFT' ? 'warning' : 'muted'} />
            {doc.model.brand.name} {doc.model.name}
          </span>
        }
        actions={
          canWrite ? (
            <>
              <Button variant="outline" asChild>
                <Link href={`/products?status=DRAFT&modelId=${doc.model.id}`}>
                  <Tag /> Price draft parts
                </Link>
              </Button>
              {doc.status !== 'PUBLISHED' ? (
                <Button onClick={() => confirmPublish.ask(doc)} disabled={doc.plates.length === 0}>
                  <Send /> Publish
                </Button>
              ) : (
                <Button variant="outline" onClick={() => confirmArchive.ask(doc)}>
                  <Archive /> Archive
                </Button>
              )}
              {doc.status === 'ARCHIVED' ? (
                <Button variant="outline" onClick={() => confirmPublish.ask(doc)}>
                  <Undo2 /> Publish again
                </Button>
              ) : null}
              {doc.status !== 'PUBLISHED' ? (
                <Button variant="ghost" size="icon" onClick={() => confirmDelete.ask(doc)} aria-label="Delete catalogue" title="Delete catalogue">
                  <Trash2 />
                </Button>
              ) : null}
            </>
          ) : null
        }
      />
      <div className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Plates" value={formatNumber(doc.plates.length)} hint={withoutDiagram ? `${withoutDiagram} without a diagram` : 'All with diagrams'} tone={withoutDiagram ? 'warning' : 'default'} />
          <StatCard label="Parts rows" value={formatNumber(rows)} />
          <StatCard
            label="On sale"
            value={`${formatNumber(onSale)} / ${formatNumber(rows)}`}
            hint="Rows whose part is active and priced. The rest show to customers as listed but not yet available."
            tone={onSale < rows ? 'warning' : 'success'}
          />
          <StatCard label="Call-outs" value={unplaced ? `${unplaced} plates to place` : 'All placed'} tone={unplaced ? 'warning' : 'success'} />
        </div>
        <Section title="Details">
          <DetailList
            items={[
              { label: 'File', value: doc.fileName },
              { label: 'Pages', value: formatNumber(doc.pageCount) },
              { label: 'Document no.', value: doc.docNo ?? '—' },
              { label: 'Revision', value: doc.revision ?? '—' },
              { label: 'Parts brand', value: doc.brand.name },
              { label: 'Imported by', value: doc.createdBy?.fullName ?? '—' },
              { label: 'Published', value: doc.publishedAt ? formatDateTime(doc.publishedAt) : '—' },
              { label: 'Updated', value: formatDateTime(doc.updatedAt) },
            ]}
          />
        </Section>
        <Section title="Plates" description="Open a plate to check its parts and place or move call-outs.">
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {doc.plates.map((plate) => (
              <li key={plate.id}>
                <button
                  type="button"
                  onClick={() => setEditing(plate)}
                  className="group flex h-full w-full flex-col overflow-hidden rounded-lg border bg-card text-left transition hover:border-primary/60 hover:shadow-sm"
                >
                  <div className="relative aspect-[4/3] w-full bg-white">
                    {plate.thumbUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- storage URL
                      <img src={plate.thumbUrl} alt="" loading="lazy" className="size-full object-contain p-2" />
                    ) : (
                      <span className="grid size-full place-items-center text-xs text-muted-foreground">No diagram</span>
                    )}
                    <span className="absolute top-1.5 left-1.5 rounded bg-slate-950/80 px-1.5 py-0.5 font-mono text-[10px] text-white">{plate.plateNo}</span>
                    <span className="absolute top-1.5 right-1.5 hidden rounded bg-background/90 p-1 group-hover:block">{canWrite ? <Pencil className="size-3.5" /> : <Eye className="size-3.5" />}</span>
                  </div>
                  <div className="grid gap-0.5 border-t p-2.5">
                    <span className="line-clamp-2 text-sm font-medium">{plate.title}</span>
                    <span className="text-xs text-muted-foreground">{plate.category?.name ?? 'No assembly'}</span>
                    <span className="text-xs text-muted-foreground">
                      {plate.activeCount}/{plate.itemCount} on sale · {plate.hotspots.length ? `${plate.hotspots.length} call-outs` : <span className="text-amber-700">no call-outs</span>}
                    </span>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <Sheet open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <SheetContent className="w-full sm:max-w-3xl">{editing ? <PlateEditor key={editing.id} catalogueId={doc.id} plate={editing} canWrite={canWrite && doc.status !== 'ARCHIVED'} onClose={() => setEditing(null)} /> : null}</SheetContent>
      </Sheet>

      <ConfirmDialog
        open={confirmPublish.open} onOpenChange={confirmPublish.onOpenChange}
        title="Publish this catalogue?"
        description={`Customers will see ${doc.plates.length} plates for ${doc.model.brand.name} ${doc.model.name} on the website and app. Any other published catalogue for this model is archived. Parts that are still drafts appear as "not yet available" until priced and activated.`}
        confirmLabel="Publish"
        onConfirm={() => publish.mutateAsync(undefined)}
      />
      <ConfirmDialog
        open={confirmArchive.open} onOpenChange={confirmArchive.onOpenChange}
        title="Archive this catalogue?"
        description="Its plates disappear from the website and app. Parts stay in Products and can still be sold."
        confirmLabel="Archive"
        onConfirm={() => archive.mutateAsync(undefined)}
      />
      <ConfirmDialog
        open={confirmDelete.open} onOpenChange={confirmDelete.onOpenChange}
        title="Delete this catalogue?"
        description="Removes its plates and diagram images. Parts created by the import stay in Products."
        confirmLabel="Delete"
        destructive
        onConfirm={() => remove.mutateAsync(undefined)}
      />
    </>
  );
}

export default function CataloguePage() {
  return (
    <RequirePermission permissions={['catalog.read']}>
      <CatalogueView />
    </RequirePermission>
  );
}
