'use client';

import { AlertTriangle, CheckCircle2, FileText, FileUp, Loader2, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { PlateDiagram } from '@/components/catalogues/plate-diagram';
import { Field } from '@/components/common/filters';
import { PageHeader, RequirePermission, Section } from '@/components/common/page';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { categoryOptions, useBrands, useCategories, useModels } from '@/hooks/use-lookups';
import { api, errorMessage } from '@/lib/api';
import { MAX_PDF_MB, readCataloguePdf } from '@/lib/catalogue-pdf/browser';
import { uploadCatalogue, type PlateDraft, type UploadProgress, type UploadResult } from '@/lib/catalogue-pdf/publish';
import { suggestCategory, suggestModel } from '@/lib/catalogue-pdf/suggest';
import type { ParsedCatalogue } from '@/lib/catalogue-pdf/types';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

type Step = 'pick' | 'reading' | 'review' | 'uploading' | 'done';

function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div className="grid gap-2">
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${Math.round(value * 100)}%` }} />
      </div>
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

/** Object URLs for the plates' artwork, released when the page goes away. */
function useArtworkUrls(parsed: ParsedCatalogue | null) {
  const urls = useMemo(() => {
    const map = new Map<string, { diagram: string; thumb: string }>();
    if (!parsed) return map;
    for (const [plateNo, art] of parsed.artwork) map.set(plateNo, { diagram: URL.createObjectURL(art.diagram), thumb: URL.createObjectURL(art.thumb) });
    return map;
  }, [parsed]);
  useEffect(
    () => () => {
      for (const u of urls.values()) {
        URL.revokeObjectURL(u.diagram);
        URL.revokeObjectURL(u.thumb);
      }
    },
    [urls],
  );
  return urls;
}

function CatalogueImport() {
  const router = useRouter();
  const brands = useBrands('active');
  const models = useModels();
  const categories = useCategories();
  const [step, setStep] = useState<Step>('pick');
  const [readProgress, setReadProgress] = useState({ value: 0, label: '' });
  const [parsed, setParsed] = useState<ParsedCatalogue | null>(null);
  const [plates, setPlates] = useState<PlateDraft[]>([]);
  const [modelId, setModelId] = useState('');
  const [brandId, setBrandId] = useState('');
  const [title, setTitle] = useState('');
  const [docNo, setDocNo] = useState('');
  const [revision, setRevision] = useState('');
  const [publishWhenDone, setPublishWhenDone] = useState(false);
  const [preview, setPreview] = useState<PlateDraft | null>(null);
  const [upload, setUpload] = useState<UploadProgress | null>(null);
  const [result, setResult] = useState<UploadResult | null>(null);
  const abort = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const urls = useArtworkUrls(parsed);

  useEffect(() => () => abort.current?.abort(), []);

  const model = models.data?.find((m) => m.id === modelId) ?? null;
  const categoryChoices = categoryOptions(categories.data, (c) => c.isActive && !c.archivedAt);

  async function read(file: File) {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setStep('reading');
    setReadProgress({ value: 0, label: 'Opening the PDF…' });
    try {
      const result = await readCataloguePdf(file, {
        signal: controller.signal,
        onProgress: (phase, done, total) =>
          setReadProgress(
            phase === 'reading'
              ? { value: (done / total) * 0.35, label: `Reading page ${done} of ${total}` }
              : { value: 0.35 + (done / total) * 0.65, label: `Cleaning diagram ${done} of ${total}` },
          ),
      });
      if (result.plates.length === 0) throw new Error(result.warnings[0] ?? 'No plates were found in this PDF');
      const suggested = suggestModel([file.name, result.meta.modelHint], models.data ?? []);
      setParsed(result);
      setModelId(suggested?.id ?? '');
      setBrandId(suggested?.brand.id ?? '');
      setTitle(suggested ? `${suggested.brand.name} ${suggested.name} spare parts catalogue` : file.name.replace(/\.pdf$/i, ''));
      setDocNo(result.meta.docNo ?? '');
      setRevision(result.meta.revision ?? '');
      setPlates(
        result.plates.map((p) => ({
          plateNo: p.plateNo,
          title: p.title,
          categoryId: suggestCategory(p.title, categories.data ?? []),
          include: true,
          rows: p.rows,
          artwork: result.artwork.get(p.plateNo) ?? null,
        })),
      );
      setStep('review');
    } catch (error) {
      if (controller.signal.aborted) return;
      toast.error(errorMessage(error));
      setStep('pick');
    }
  }

  const included = plates.filter((p) => p.include);
  const missingCategory = included.filter((p) => !p.categoryId).length;
  const rowCount = included.reduce((n, p) => n + p.rows.length, 0);
  const canUpload = Boolean(modelId && brandId && title.trim().length >= 2 && included.length > 0 && missingCategory === 0);

  async function send(only?: Set<string>) {
    if (!parsed) return;
    const controller = new AbortController();
    abort.current = controller;
    setStep('uploading');
    setUpload({ done: 0, total: 1, current: 'Creating the catalogue…' });
    try {
      const outcome = await uploadCatalogue(
        {
          modelId,
          brandId,
          title: title.trim(),
          docNo: docNo.trim(),
          revision: revision.trim(),
          fileName: parsed.fileName,
          sha256: parsed.sha256,
          pageCount: parsed.pageCount,
          plates: only ? plates.map((p) => ({ ...p, include: p.include && only.has(p.plateNo) })) : plates,
          kits: only && !only.has('Kit list') ? [] : parsed.kits,
        },
        setUpload,
        controller.signal,
      );
      if (outcome.failures.length === 0 && publishWhenDone) {
        await api.post(`catalogues/${outcome.catalogueId}/publish`);
        toast.success('Catalogue imported and published');
      }
      setResult((previous) =>
        previous && only
          ? { ...outcome, plates: previous.plates + outcome.plates, createdParts: previous.createdParts + outcome.createdParts, linkedParts: previous.linkedParts + outcome.linkedParts, kitsUpdated: previous.kitsUpdated + outcome.kitsUpdated }
          : outcome,
      );
      setStep('done');
    } catch (error) {
      if (controller.signal.aborted) return;
      toast.error(errorMessage(error));
      setStep('review');
    }
  }

  const setPlate = (plateNo: string, change: Partial<PlateDraft>) => setPlates((list) => list.map((p) => (p.plateNo === plateNo ? { ...p, ...change } : p)));

  return (
    <>
      <PageHeader
        title="Import a parts catalogue"
        description="Choose a manufacturer spare-parts catalogue PDF. It is read on this computer: plates, part numbers and kits are extracted, and each exploded-view diagram is redrawn as a clean image with clickable call-outs. Only those results are uploaded."
        actions={
          <Button variant="outline" asChild>
            <Link href="/catalogues">Back to catalogues</Link>
          </Button>
        }
      />

      {step === 'pick' || step === 'reading' ? (
        <Section>
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const file = e.dataTransfer.files[0];
              if (file && step === 'pick') void read(file);
            }}
            className="flex flex-col items-center gap-4 rounded-lg border-2 border-dashed px-6 py-14 text-center"
          >
            {step === 'reading' ? (
              <div className="w-full max-w-md">
                <Loader2 className="mx-auto mb-4 size-8 animate-spin text-muted-foreground" />
                <ProgressBar value={readProgress.value} label={readProgress.label} />
                <Button variant="ghost" size="sm" className="mt-4" onClick={() => { abort.current?.abort(); setStep('pick'); }}>
                  Cancel
                </Button>
              </div>
            ) : (
              <>
                <FileText className="size-10 text-muted-foreground" />
                <div>
                  <p className="font-medium">Drop a catalogue PDF here</p>
                  <p className="text-sm text-muted-foreground">PDF with selectable text (not a scan), up to {MAX_PDF_MB} MB.</p>
                </div>
                <Button onClick={() => input.current?.click()} disabled={models.isLoading || categories.isLoading}>
                  <FileUp /> Choose PDF
                </Button>
                <input
                  ref={input}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) void read(file);
                  }}
                />
              </>
            )}
          </div>
        </Section>
      ) : null}

      {step === 'review' && parsed ? (
        <div className="grid gap-4">
          <Section title="Catalogue" description={`${parsed.fileName} · ${parsed.pageCount} pages · ${plates.length} plates · ${formatNumber(rowCount)} parts rows · ${parsed.kits.length} kits`}>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Bike model" required hint={model ? undefined : 'Add the model under Products → Bike models first if it is missing.'}>
                <Select
                  value={modelId}
                  onValueChange={(id) => {
                    const next = models.data?.find((m) => m.id === id);
                    setModelId(id);
                    if (next) {
                      setBrandId(next.brand.id);
                      setTitle(`${next.brand.name} ${next.name} spare parts catalogue`);
                    }
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Choose the model this catalogue covers" />
                  </SelectTrigger>
                  <SelectContent>
                    {(models.data ?? [])
                      .filter((m) => !m.archivedAt)
                      .map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.brand.name} {m.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Parts brand" required hint="New parts are listed under this brand (the vehicle maker for OEM catalogues).">
                <Select value={brandId} onValueChange={setBrandId}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Choose a brand" />
                  </SelectTrigger>
                  <SelectContent>
                    {(brands.data ?? []).map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Title" required className="md:col-span-2">
                <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} />
              </Field>
              <Field label="Document no.">
                <Input value={docNo} onChange={(e) => setDocNo(e.target.value)} maxLength={60} />
              </Field>
              <Field label="Revision">
                <Input value={revision} onChange={(e) => setRevision(e.target.value)} maxLength={60} />
              </Field>
            </div>
            {parsed.warnings.length ? (
              <details className="mt-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                <summary className="flex cursor-pointer items-center gap-2 font-medium">
                  <AlertTriangle className="size-4" /> {parsed.warnings.length} things to check
                </summary>
                <ul className="mt-2 list-disc space-y-0.5 pl-5">
                  {parsed.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
                <p className="mt-2 text-xs">Call-outs can be placed by hand on the catalogue page after import.</p>
              </details>
            ) : null}
          </Section>

          <Section
            title="Plates"
            description="Check titles and assemblies. New part numbers are created as drafts (hidden from the shop) until they are priced and activated; existing parts are linked, never changed."
            actions={
              <Select
                value=""
                onValueChange={(id) => setPlates((list) => list.map((p) => (p.categoryId ? p : { ...p, categoryId: id })))}
              >
                <SelectTrigger className="w-64" aria-label="Assembly for plates without one">
                  <SelectValue placeholder={missingCategory ? `Set assembly for ${missingCategory} unassigned` : 'All plates have an assembly'} />
                </SelectTrigger>
                <SelectContent>
                  {categoryChoices.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            }
          >
            <div className="overflow-x-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">
                      <Checkbox
                        checked={included.length === plates.length ? true : included.length === 0 ? false : 'indeterminate'}
                        onCheckedChange={(checked) => setPlates((list) => list.map((p) => ({ ...p, include: checked === true })))}
                        aria-label="Include all plates"
                      />
                    </TableHead>
                    <TableHead className="w-24">Diagram</TableHead>
                    <TableHead className="w-16">Plate</TableHead>
                    <TableHead>Title</TableHead>
                    <TableHead className="text-right">Rows</TableHead>
                    <TableHead className="text-right">Call-outs</TableHead>
                    <TableHead className="w-72">Assembly</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {plates.map((p) => {
                    const figs = new Set(p.rows.map((r) => r.figNo));
                    const placed = new Set(p.artwork?.hotspots.map((h) => h.figNo));
                    const url = urls.get(p.plateNo);
                    return (
                      <TableRow key={p.plateNo} className={cn(!p.include && 'opacity-50')}>
                        <TableCell>
                          <Checkbox checked={p.include} onCheckedChange={(c) => setPlate(p.plateNo, { include: c === true })} aria-label={`Include plate ${p.plateNo}`} />
                        </TableCell>
                        <TableCell>
                          <button type="button" onClick={() => setPreview(p)} className="block overflow-hidden rounded border bg-white" title="Preview">
                            {url ? (
                              // eslint-disable-next-line @next/next/no-img-element -- local object URL
                              <img src={url.thumb} alt="" className="h-14 w-20 object-contain" />
                            ) : (
                              <span className="grid h-14 w-20 place-items-center text-[10px] text-muted-foreground">No diagram</span>
                            )}
                          </button>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{p.plateNo}</TableCell>
                        <TableCell>
                          <Input value={p.title} onChange={(e) => setPlate(p.plateNo, { title: e.target.value })} maxLength={160} className="h-8" />
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{p.rows.length}</TableCell>
                        <TableCell className={cn('text-right tabular-nums', placed.size < figs.size && 'text-amber-700')}>
                          {[...figs].filter((f) => placed.has(f)).length}/{figs.size}
                        </TableCell>
                        <TableCell>
                          <Select value={p.categoryId ?? ''} onValueChange={(id) => setPlate(p.plateNo, { categoryId: id })}>
                            <SelectTrigger className={cn('h-8 w-full', !p.categoryId && p.include && 'border-amber-400')}>
                              <SelectValue placeholder="Choose assembly" />
                            </SelectTrigger>
                            <SelectContent>
                              {categoryChoices.map((o) => (
                                <SelectItem key={o.value} value={o.value}>
                                  {o.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={publishWhenDone} onCheckedChange={setPublishWhenDone} />
                Publish to the website and app when the upload finishes
              </label>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => { setParsed(null); setStep('pick'); }}>
                  Choose another PDF
                </Button>
                <Button onClick={() => void send()} disabled={!canUpload}>
                  <FileUp /> Import {included.length} plates
                </Button>
              </div>
            </div>
            {!canUpload && included.length > 0 ? (
              <p className="mt-2 text-right text-xs text-muted-foreground">
                {!modelId ? 'Choose the bike model. ' : ''}
                {!brandId ? 'Choose the parts brand. ' : ''}
                {missingCategory ? `${missingCategory} plates need an assembly.` : ''}
              </p>
            ) : null}
          </Section>
        </div>
      ) : null}

      {step === 'uploading' && upload ? (
        <Section title="Uploading">
          <ProgressBar value={upload.total ? upload.done / upload.total : 0} label={`${upload.done} of ${upload.total} · ${upload.current}`} />
          <p className="mt-3 text-xs text-muted-foreground">Keep this tab open. If the connection drops, run the import again with the same file: finished plates are replaced, not duplicated.</p>
        </Section>
      ) : null}

      {step === 'done' && result ? (
        <Section title={result.failures.length ? 'Imported with problems' : 'Imported'}>
          <div className="flex items-start gap-3">
            {result.failures.length ? <AlertTriangle className="mt-0.5 size-5 text-amber-600" /> : <CheckCircle2 className="mt-0.5 size-5 text-emerald-600" />}
            <div className="grid gap-1 text-sm">
              <p>
                {result.plates} plates saved{result.resumed ? ' (continued an earlier import of this file)' : ''}. {formatNumber(result.createdParts)} new draft parts, {formatNumber(result.linkedParts)} existing parts linked
                {result.kitsUpdated ? `, kit contents filled for ${result.kitsUpdated} kits` : ''}.
              </p>
              {result.skippedRows.length ? <p className="text-muted-foreground">{result.skippedRows.length} rows were skipped as unreadable.</p> : null}
              {result.failures.length ? (
                <ul className="list-disc pl-5 text-amber-900">
                  {result.failures.map((f) => (
                    <li key={f.plateNo}>
                      {f.plateNo === 'Kit list' ? 'Kit list' : `Plate ${f.plateNo}`}: {f.message}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {result.failures.length ? (
              <Button variant="outline" onClick={() => void send(new Set(result.failures.map((f) => f.plateNo)))}>
                <RotateCcw /> Retry failed
              </Button>
            ) : null}
            <Button onClick={() => router.push(`/catalogues/${result.catalogueId}`)}>Open catalogue</Button>
          </div>
        </Section>
      ) : null}

      <Dialog open={preview !== null} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-5xl">
          {preview ? (
            <>
              <DialogHeader>
                <DialogTitle>
                  Plate {preview.plateNo}: {preview.title}
                </DialogTitle>
                <DialogDescription>{preview.rows.length} rows. Call-outs are matched to figure numbers in the table.</DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <PlateDiagram
                  src={urls.get(preview.plateNo)?.diagram ?? null}
                  width={preview.artwork?.width}
                  height={preview.artwork?.height}
                  hotspots={preview.artwork?.hotspots ?? []}
                />
                <div className="max-h-[60vh] overflow-y-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Fig.</TableHead>
                        <TableHead>Part no.</TableHead>
                        <TableHead>Description</TableHead>
                        <TableHead className="text-right">Qty</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {preview.rows.map((r, i) => (
                        <TableRow key={`${r.figNo}-${r.partNumber}-${i}`}>
                          <TableCell className="tabular-nums">{r.figNo}</TableCell>
                          <TableCell className="font-mono text-xs whitespace-nowrap">{r.partNumber}</TableCell>
                          <TableCell className="text-xs">
                            {r.description}
                            {r.remarks ? <span className="block text-muted-foreground">{r.remarks}</span> : null}
                          </TableCell>
                          <TableCell className="text-right text-xs">{r.quantity}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function CatalogueImportPage() {
  return (
    <RequirePermission permissions={['catalog.write']}>
      <CatalogueImport />
    </RequirePermission>
  );
}
