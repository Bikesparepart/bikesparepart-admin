'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Copy, ImagePlus, Link2, Loader2, MoreHorizontal, Star, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog, useConfirm } from '@/components/common/confirm-dialog';
import { Field } from '@/components/common/filters';
import { imageProblem, ACCEPTED_IMAGES, useStorageStatus } from '@/components/common/image-upload';
import { DetailList, EmptyState, ErrorState, PageHeader, RequirePermission, Section } from '@/components/common/page';
import { StatusBadge } from '@/components/common/status-badge';
import { FitmentTargetsEditor, targetBody, targetProblems, type FitmentTarget } from '@/components/fitment/fitment-targets';
import { ProductForm, productBody } from '@/components/products/product-form';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAction } from '@/hooks/use-action';
import { useSession } from '@/hooks/use-session';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime, formatMoney, formatNumber, formatPercent } from '@/lib/format';
import type { BulkFitmentResult, ProductDetail, ProductImage, ProductStatus } from '@/types/api';

const MAX_IMAGES = 12;

function ImagesTab({ product, canWrite }: { product: ProductDetail; canWrite: boolean }) {
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const storage = useStorageStatus();
  const [uploading, setUploading] = useState<string | null>(null);
  const [altDrafts, setAltDrafts] = useState<Record<string, string>>({});
  const remove = useConfirm<ProductImage>();
  const key = ['product', product.id];
  const refresh = () => queryClient.invalidateQueries({ queryKey: key });

  const reorder = useAction((imageIds: string[]) => api.post(`products/${product.id}/images/reorder`, { imageIds }), { invalidate: [key] });
  const primary = useAction((imageId: string) => api.post(`products/${product.id}/images/${imageId}/primary`), { success: 'Primary image updated', invalidate: [key, ['products']] });
  const destroy = useAction((imageId: string) => api.delete(`products/${product.id}/images/${imageId}`), { success: 'Image removed', invalidate: [key, ['products']] });
  const saveAlt = useAction((v: { id: string; altText: string }) => api.patch(`products/${product.id}/images/${v.id}`, { altText: v.altText.trim() || null }), {
    success: 'Alt text saved',
    invalidate: [key],
  });

  async function upload(files: File[]) {
    const room = MAX_IMAGES - product.images.length;
    if (files.length > room) toast.warning(`Only ${room} more image(s) allowed; extra files were not uploaded.`);
    let added = 0;
    for (const file of files.slice(0, Math.max(0, room))) {
      const problem = imageProblem(file);
      if (problem) {
        toast.error(problem);
        continue;
      }
      setUploading(file.name);
      try {
        const stored = await api.uploadImage('products', file);
        await api.post(`products/${product.id}/images`, { url: stored.url, altText: product.name.slice(0, 160) });
        added += 1;
      } catch (error) {
        toast.error(`${file.name}: ${errorMessage(error)}`);
      }
    }
    setUploading(null);
    if (input.current) input.current.value = '';
    if (added) {
      toast.success(`${added} image(s) uploaded`);
      await refresh();
      await queryClient.invalidateQueries({ queryKey: ['products'] });
    }
  }

  function move(index: number, delta: number) {
    const ids = product.images.map((i) => i.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(index + delta, 0, moved!);
    reorder.mutate(ids);
  }

  const disabled = storage.data?.enabled === false;
  return (
    <Section
      title={`Images (${product.images.length}/${MAX_IMAGES})`}
      description="Stored in Supabase Storage. The primary image is shown in lists and search results on mobile and web."
      actions={
        canWrite ? (
          <Button size="sm" onClick={() => input.current?.click()} disabled={disabled || uploading !== null || product.images.length >= MAX_IMAGES}>
            {uploading ? <Loader2 className="animate-spin" /> : <ImagePlus />}
            {uploading ? `Uploading ${uploading}…` : 'Upload images'}
          </Button>
        ) : null
      }
    >
      <input ref={input} type="file" accept={ACCEPTED_IMAGES} multiple className="hidden" onChange={(e) => void upload([...(e.target.files ?? [])])} />
      {disabled ? <p className="mb-3 rounded-md bg-amber-50 p-3 text-sm text-amber-800">Image storage is not configured on the server (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY). Uploads are disabled.</p> : null}
      {product.images.length === 0 ? (
        <EmptyState icon={ImagePlus} title="No images yet" description="Upload JPEG, PNG or WebP photos up to 5 MB each. The first image becomes the primary image." />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {product.images.map((img, index) => (
            <li key={img.id} className="overflow-hidden rounded-md border">
              <div className="relative aspect-[4/3] bg-muted">
                {/* eslint-disable-next-line @next/next/no-img-element -- storage URL */}
                <img src={img.url} alt={img.altText ?? ''} className="size-full object-contain" />
                {img.isPrimary ? <span className="absolute top-2 left-2 rounded bg-slate-900 px-1.5 py-0.5 text-[11px] font-medium text-white">Primary</span> : null}
              </div>
              <div className="grid gap-2 p-2">
                <div className="flex gap-1">
                  <Input
                    aria-label="Alt text"
                    placeholder="Alt text"
                    maxLength={160}
                    disabled={!canWrite}
                    value={altDrafts[img.id] ?? img.altText ?? ''}
                    onChange={(e) => setAltDrafts((d) => ({ ...d, [img.id]: e.target.value }))}
                  />
                  {canWrite && altDrafts[img.id] !== undefined && altDrafts[img.id] !== (img.altText ?? '') ? (
                    <Button size="sm" variant="outline" onClick={() => saveAlt.mutate({ id: img.id, altText: altDrafts[img.id]! })}>
                      Save
                    </Button>
                  ) : null}
                </div>
                {canWrite ? (
                  <div className="flex items-center gap-1">
                    <Button size="icon-sm" variant="ghost" disabled={index === 0 || reorder.isPending} onClick={() => move(index, -1)} aria-label="Move earlier">
                      <ArrowUp />
                    </Button>
                    <Button size="icon-sm" variant="ghost" disabled={index === product.images.length - 1 || reorder.isPending} onClick={() => move(index, 1)} aria-label="Move later">
                      <ArrowDown />
                    </Button>
                    {!img.isPrimary ? (
                      <Button size="sm" variant="ghost" onClick={() => primary.mutate(img.id)} disabled={primary.isPending}>
                        <Star /> Make primary
                      </Button>
                    ) : null}
                    <Button size="icon-sm" variant="ghost" className="ml-auto text-destructive" onClick={() => remove.ask(img)} aria-label="Delete image">
                      <Trash2 />
                    </Button>
                  </div>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={remove.open}
        onOpenChange={remove.onOpenChange}
        title="Delete this image?"
        description="The file is removed from storage. If it was the primary image, the next image becomes primary."
        confirmLabel="Delete"
        destructive
        onConfirm={() => destroy.mutateAsync(remove.target!.id)}
      />
    </Section>
  );
}

function FitmentTab({ product, canWrite }: { product: ProductDetail; canWrite: boolean }) {
  const [adding, setAdding] = useState(false);
  const [targets, setTargets] = useState<FitmentTarget[]>([]);
  const remove = useConfirm<ProductDetail['fitments'][number]>();
  const key = ['product', product.id];
  const create = useAction((t: FitmentTarget[]) => api.post<BulkFitmentResult>('fitments/bulk', { partIds: [product.id], targets: t.map(targetBody) }), {
    success: (r) => `${r.created} fitment record(s) added${r.skipped.length ? `, ${r.skipped.length} already existed` : ''}`,
    invalidate: [key, ['fitments'], ['products']],
    onSuccess: () => {
      setAdding(false);
      setTargets([]);
    },
  });
  const destroy = useAction((id: string) => api.delete(`fitments/${id}`), { success: 'Fitment removed', invalidate: [key, ['fitments'], ['products']] });
  const invalid = targets.some((t) => targetProblems(t).length > 0);

  return (
    <Section
      title={`Bike fitment (${product.fitments.length})`}
      description="Only add models you have verified from a parts catalogue or physical fit. Customers filter by their bike using these records."
      actions={
        canWrite ? (
          <Button size="sm" onClick={() => setAdding(true)}>
            <Link2 /> Add fitment
          </Button>
        ) : null
      }
    >
      {product.fitments.length === 0 ? (
        <EmptyState icon={Link2} title="No compatible bikes recorded" description="Without fitment, customers can only find this part by name or part number." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Bike</TableHead>
              <TableHead>Variants</TableHead>
              <TableHead>Generations</TableHead>
              <TableHead>Years</TableHead>
              <TableHead>Notes</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {product.fitments.map((f) => (
              <TableRow key={f.id}>
                <TableCell className="font-medium">
                  {f.model.brand.name} {f.model.name}
                </TableCell>
                <TableCell className="text-xs">{f.variantTags.join(', ') || 'All'}</TableCell>
                <TableCell className="text-xs">{f.generations.join(', ') || 'All'}</TableCell>
                <TableCell className="text-xs whitespace-nowrap">{f.yearFrom || f.yearTo ? `${f.yearFrom ?? '…'}–${f.yearTo ?? '…'}` : f.model.years}</TableCell>
                <TableCell className="max-w-64 text-xs text-muted-foreground">{f.notes ?? '—'}</TableCell>
                <TableCell>
                  {canWrite ? (
                    <Button size="icon-sm" variant="ghost" onClick={() => remove.ask(f)} aria-label="Remove fitment">
                      <Trash2 />
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>Add compatible bikes</DialogTitle>
            <DialogDescription>
              {product.name} · <span className="font-mono">{product.partNumber}</span>
            </DialogDescription>
          </DialogHeader>
          <FitmentTargetsEditor targets={targets} onChange={setTargets} excludeModelIds={product.fitments.map((f) => f.model.id)} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button disabled={targets.length === 0 || invalid || create.isPending} onClick={() => create.mutate(targets)}>
              {create.isPending ? <Loader2 className="animate-spin" /> : null}
              Save {targets.length || ''} fitment record(s)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={remove.open}
        onOpenChange={remove.onOpenChange}
        title="Remove this fitment?"
        description={remove.target ? `${product.name} will no longer show as compatible with ${remove.target.model.brand.name} ${remove.target.model.name}.` : undefined}
        confirmLabel="Remove"
        destructive
        onConfirm={() => destroy.mutateAsync(remove.target!.id)}
      />
    </Section>
  );
}

function CommerceTab({ product }: { product: ProductDetail }) {
  const { can } = useSession();
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Section
        title="Price"
        description="Prices include GST. Change them in Pricing, which records history and supports scheduling."
        actions={can('pricing.read') ? <Button size="sm" variant="outline" asChild><Link href={`/pricing?search=${encodeURIComponent(product.partNumber)}`}>Open in Pricing</Link></Button> : null}
      >
        <DetailList
          items={[
            { label: 'MRP', value: formatMoney(product.mrp) },
            { label: 'Selling price', value: formatMoney(product.price) },
            { label: 'Discount', value: formatPercent(product.discountPercent) },
            { label: `GST ${product.gstRate}%`, value: `${formatMoney(product.tax.gstAmount)} (taxable ${formatMoney(product.tax.taxableValue)})` },
            ...(product.costPrice !== undefined
              ? [
                  { label: 'Purchase cost', value: formatMoney(product.costPrice) },
                  { label: 'Margin (pre-GST)', value: product.marginAmount === null || product.marginAmount === undefined ? '—' : `${formatMoney(product.marginAmount)} · ${formatPercent(product.marginPercent)}` },
                ]
              : []),
          ]}
        />
        {product.priceCheck.sellingAboveMrp ? <p className="mt-3 text-sm text-brand">The selling price is above MRP.</p> : null}
      </Section>
      <Section
        title="Stock"
        description="Change stock in Inventory, which records every movement."
        actions={can('inventory.read') ? <Button size="sm" variant="outline" asChild><Link href={`/inventory?search=${encodeURIComponent(product.partNumber)}`}>Open in Inventory</Link></Button> : null}
      >
        <DetailList
          items={[
            { label: 'Available', value: <span className="tabular-nums">{formatNumber(product.stock)}</span> },
            { label: 'Low-stock alert at', value: formatNumber(product.lowStockThreshold) },
            { label: 'State', value: <StatusBadge status={product.stockState} /> },
          ]}
        />
      </Section>
    </div>
  );
}

function ProductDetailView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const tab = useSearchParams().get('tab') ?? 'details';
  const { can } = useSession();
  const canWrite = can('catalog.write');
  const canSeeCost = can('pricing.cost');
  const query = useQuery({ queryKey: ['product', id], queryFn: () => api.get<ProductDetail>(`products/${id}`) });
  const [duplicateOpen, setDuplicateOpen] = useState(false);
  const [dup, setDup] = useState({ partNumber: '', sku: '', copyFitments: false });
  const [statusTarget, setStatusTarget] = useState<ProductStatus | null>(null);
  const [formKey, setFormKey] = useState(0);

  const save = useAction((body: ReturnType<typeof productBody>) => api.patch<ProductDetail>(`products/${id}`, body), {
    success: 'Product saved',
    invalidate: [['product', id], ['products']],
    onSuccess: () => setFormKey((k) => k + 1),
  });
  const duplicate = useAction(
    () => api.post<ProductDetail>(`products/${id}/duplicate`, { partNumber: dup.partNumber.trim(), sku: dup.sku.trim() || undefined, copyFitments: dup.copyFitments }),
    {
      success: (p) => `Created draft copy ${p.partNumber}`,
      invalidate: [['products']],
      onSuccess: (p) => {
        setDuplicateOpen(false);
        router.push(`/products/${p.id}`);
      },
    },
  );
  const setStatus = useAction((status: ProductStatus) => api.post('products/bulk/status', { ids: [id], status }), {
    success: 'Status updated',
    invalidate: [['product', id], ['products'], ['dashboard']],
    onSuccess: () => setFormKey((k) => k + 1),
  });

  if (query.isLoading) return <Skeleton className="h-96 w-full" />;
  if (query.error || !query.data) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const p = query.data;

  return (
    <>
      <PageHeader
        title={p.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono">{p.partNumber}</span>
            {p.sku ? <span className="font-mono text-muted-foreground">SKU {p.sku}</span> : null}
            <StatusBadge status={p.status} />
            {p.isSample ? <StatusBadge status="sample" label="Sample data" tone="warning" /> : null}
            <span>Updated {formatDateTime(p.updatedAt)}</span>
          </span>
        }
        actions={
          canWrite ? (
            <>
              <Button
                variant="outline"
                onClick={() => {
                  setDup({ partNumber: '', sku: '', copyFitments: false });
                  setDuplicateOpen(true);
                }}
              >
                <Copy /> Duplicate
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" aria-label="Change status">
                    Status <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {(['ACTIVE', 'INACTIVE', 'DRAFT', 'ARCHIVED'] as const)
                    .filter((s) => s !== p.status)
                    .map((s) => (
                      <DropdownMenuItem key={s} onSelect={() => setStatusTarget(s)}>
                        {s === 'ACTIVE' ? 'Activate' : s === 'INACTIVE' ? 'Deactivate' : s === 'DRAFT' ? 'Move to draft' : 'Archive'}
                      </DropdownMenuItem>
                    ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : null
        }
      />
      <Tabs value={tab} onValueChange={(value) => router.replace(`/products/${id}?tab=${value}`, { scroll: false })}>
        <TabsList className="mb-4">
          <TabsTrigger value="details">Details</TabsTrigger>
          <TabsTrigger value="images">Images ({p.images.length})</TabsTrigger>
          <TabsTrigger value="fitment">Fitment ({p.fitments.length})</TabsTrigger>
          <TabsTrigger value="commerce">Price & stock</TabsTrigger>
        </TabsList>
        <TabsContent value="details">
          <ProductForm
            key={`${p.updatedAt}-${formKey}`}
            mode="edit"
            product={p}
            canSeeCost={canSeeCost}
            readOnly={!canWrite}
            submitting={save.isPending}
            onSubmit={(values) => save.mutate(productBody(values, 'edit', canSeeCost))}
          />
        </TabsContent>
        <TabsContent value="images">
          <ImagesTab product={p} canWrite={canWrite} />
        </TabsContent>
        <TabsContent value="fitment">
          <FitmentTab product={p} canWrite={canWrite} />
        </TabsContent>
        <TabsContent value="commerce">
          <CommerceTab product={p} />
        </TabsContent>
      </Tabs>

      <Dialog open={duplicateOpen} onOpenChange={setDuplicateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Duplicate product</DialogTitle>
            <DialogDescription>Creates a Draft copy with the same details and price. Images are not copied and stock starts at zero.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <Field label="New part number" htmlFor="dup-pn" required hint="Must be unique.">
              <Input id="dup-pn" className="font-mono" value={dup.partNumber} onChange={(e) => setDup((d) => ({ ...d, partNumber: e.target.value }))} maxLength={40} />
            </Field>
            <Field label="New SKU" htmlFor="dup-sku">
              <Input id="dup-sku" className="font-mono" value={dup.sku} onChange={(e) => setDup((d) => ({ ...d, sku: e.target.value }))} maxLength={60} />
            </Field>
            <label className="flex items-start gap-2 text-sm">
              <Checkbox checked={dup.copyFitments} onCheckedChange={(v) => setDup((d) => ({ ...d, copyFitments: v === true }))} className="mt-0.5" />
              <span>Copy bike fitment too. Only do this if the new part fits exactly the same bikes.</span>
            </label>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDuplicateOpen(false)}>
              Cancel
            </Button>
            <Button disabled={dup.partNumber.trim().length < 2 || duplicate.isPending} onClick={() => duplicate.mutate(undefined)}>
              {duplicate.isPending ? <Loader2 className="animate-spin" /> : <Copy />} Duplicate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={statusTarget !== null}
        onOpenChange={(open) => !open && setStatusTarget(null)}
        title={`Set status to ${statusTarget?.toLowerCase() ?? ''}?`}
        description={
          statusTarget === 'ACTIVE'
            ? 'The product becomes visible to customers on mobile and web.'
            : statusTarget === 'ARCHIVED'
              ? 'The product is hidden everywhere; order history is kept.'
              : 'The product is hidden from customers.'
        }
        confirmLabel="Update status"
        onConfirm={() => setStatus.mutateAsync(statusTarget!)}
      />
    </>
  );
}

export default function ProductDetailPage() {
  return (
    <RequirePermission permissions={['catalog.read']}>
      <Suspense>
        <ProductDetailView />
      </Suspense>
    </RequirePermission>
  );
}
