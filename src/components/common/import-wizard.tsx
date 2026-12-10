'use client';

import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { CheckCircle2, Download, FileSpreadsheet, Loader2, RefreshCw, Upload, XCircle } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api, errorMessage, errorMessages } from '@/lib/api';
import { formatNumber } from '@/lib/format';
import { dateStamp, downloadCsv, MAX_IMPORT_ROWS, parseSpreadsheet, type SheetRow } from '@/lib/spreadsheet';
import { cn } from '@/lib/utils';
import type { ImportCommitResult, ImportValidation } from '@/types/api';

export interface ImportPreviewColumn<T> {
  header: string;
  cell: (data: T | undefined, raw: SheetRow) => ReactNode;
}

type Step = 'upload' | 'preview' | 'done';

/**
 * Bulk import flow. The browser only parses the file; the API validates
 * every row and imports in one transaction. Invalid rows are never skipped
 * silently: the admin either fixes and re-uploads, or explicitly confirms
 * importing only the valid rows and downloads the error report.
 */
export function ImportWizard<T>({
  entity,
  template,
  validatePath,
  commitPath,
  columns,
  invalidate,
  notes,
}: {
  entity: string;
  template: { columns: string[]; required: string[]; example: Record<string, string> } | undefined;
  validatePath: string;
  commitPath: string;
  columns: ImportPreviewColumn<T>[];
  invalidate: QueryKey[];
  notes?: ReactNode;
}) {
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>('upload');
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<SheetRow[]>([]);
  const [validation, setValidation] = useState<ImportValidation<T> | null>(null);
  const [busy, setBusy] = useState<'parse' | 'validate' | 'commit' | null>(null);
  const [problem, setProblem] = useState<string[] | null>(null);
  const [onlyInvalid, setOnlyInvalid] = useState(false);
  const [acceptPartial, setAcceptPartial] = useState(false);
  const [result, setResult] = useState<ImportCommitResult | null>(null);

  function downloadTemplate() {
    if (!template) return;
    downloadCsv(`${entity}-import-template.csv`, [template.example], template.columns);
  }

  async function handleFile(file: File) {
    setProblem(null);
    setBusy('parse');
    setFileName(file.name);
    try {
      const parsed = await parseSpreadsheet(file);
      setRows(parsed);
      setBusy('validate');
      const checked = await api.post<ImportValidation<T>>(validatePath, { rows: parsed });
      setValidation(checked);
      setAcceptPartial(false);
      setOnlyInvalid(checked.invalid > 0);
      setStep('preview');
    } catch (error) {
      setProblem(errorMessages(error));
      setStep('upload');
    } finally {
      setBusy(null);
      if (input.current) input.current.value = '';
    }
  }

  async function commit() {
    if (!validation) return;
    setBusy('commit');
    try {
      const committed = await api.post<ImportCommitResult>(commitPath, { rows, skipInvalid: validation.invalid > 0 ? acceptPartial : undefined });
      setResult(committed);
      setStep('done');
      toast.success(`Imported ${committed.imported} ${entity}(s)`);
      await Promise.all(invalidate.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  function errorReport(errors: { row: number; errors: string[] }[]) {
    downloadCsv(
      `${entity}-import-errors-${dateStamp()}.csv`,
      errors.map((e) => ({ row: e.row, errors: e.errors.join('; '), ...rows[e.row - 1] })),
    );
  }

  function restart() {
    setStep('upload');
    setRows([]);
    setValidation(null);
    setResult(null);
    setFileName(null);
    setProblem(null);
  }

  const visible = validation ? (onlyInvalid ? validation.rows.filter((r) => !r.valid) : validation.rows) : [];
  const fileInput = (
    <input
      ref={input}
      type="file"
      accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      className="hidden"
      onChange={(e) => {
        const file = e.target.files?.[0];
        if (file) void handleFile(file);
      }}
    />
  );

  return (
    <div className="grid gap-4">
      <ol className="flex flex-wrap gap-2 text-xs">
        {(['upload', 'preview', 'done'] as const).map((s, i) => (
          <li key={s} className={cn('rounded-full border px-3 py-1', step === s ? 'border-slate-900 bg-slate-900 text-white' : 'text-muted-foreground')}>
            {i + 1}. {s === 'upload' ? 'Upload file' : s === 'preview' ? 'Review & confirm' : 'Result'}
          </li>
        ))}
      </ol>

      {step === 'upload' ? (
        <div className="grid gap-4 rounded-lg border bg-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold">1. Download the template</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Fill one {entity} per row. Required columns: {template ? template.required.join(', ') : '…'}. Up to {formatNumber(MAX_IMPORT_ROWS)} rows, CSV or XLSX.
              </p>
            </div>
            <Button variant="outline" onClick={downloadTemplate} disabled={!template}>
              <Download /> Template (CSV)
            </Button>
          </div>
          {notes ? <div className="rounded-md bg-muted/60 p-3 text-xs text-muted-foreground">{notes}</div> : null}
          <div>
            <h2 className="text-sm font-semibold">2. Upload the completed file</h2>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => input.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files[0];
                if (file) void handleFile(file);
              }}
              className="mt-2 flex w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-6 py-10 text-sm text-muted-foreground hover:bg-muted/40 disabled:opacity-60"
            >
              {busy ? <Loader2 className="size-6 animate-spin" /> : <FileSpreadsheet className="size-6" />}
              {busy === 'parse' ? `Reading ${fileName}…` : busy === 'validate' ? 'Validating every row on the server…' : 'Drop a .csv or .xlsx file here, or click to choose'}
            </button>
            {fileInput}
          </div>
          {problem ? (
            <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              <p className="font-medium">{fileName ? `${fileName} could not be validated` : 'Upload failed'}</p>
              <ul className="mt-1 list-disc pl-5">
                {problem.slice(0, 20).map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}

      {step === 'preview' && validation ? (
        <div className="rounded-lg border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
            <div className="flex flex-wrap gap-4 text-sm">
              <span className="text-muted-foreground">{fileName}</span>
              <span>
                <span className="font-semibold tabular-nums">{formatNumber(validation.total)}</span> rows
              </span>
              <span className="text-emerald-700">
                <span className="font-semibold tabular-nums">{formatNumber(validation.valid)}</span> valid
              </span>
              <span className={validation.invalid ? 'text-brand' : 'text-muted-foreground'}>
                <span className="font-semibold tabular-nums">{formatNumber(validation.invalid)}</span> invalid
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {validation.invalid ? (
                <Button variant="outline" size="sm" onClick={() => errorReport(validation.rows.filter((r) => !r.valid))}>
                  <Download /> Error report
                </Button>
              ) : null}
              <Button variant="outline" size="sm" onClick={() => input.current?.click()} disabled={busy !== null}>
                {busy === 'validate' || busy === 'parse' ? <Loader2 className="animate-spin" /> : <RefreshCw />} Re-upload fixed file
              </Button>
              {fileInput}
            </div>
          </div>
          {validation.invalid ? (
            <label className="flex items-center gap-2 border-b px-4 py-2 text-sm">
              <Checkbox checked={onlyInvalid} onCheckedChange={(v) => setOnlyInvalid(v === true)} /> Show only invalid rows
            </label>
          ) : null}
          <div className="max-h-[480px] overflow-auto">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-card">
                <TableRow>
                  <TableHead className="w-16">Row</TableHead>
                  <TableHead className="w-10" />
                  {columns.map((c) => (
                    <TableHead key={c.header}>{c.header}</TableHead>
                  ))}
                  <TableHead>Problems</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.slice(0, 500).map((r) => (
                  <TableRow key={r.row} className={r.valid ? undefined : 'bg-rose-50/70 hover:bg-rose-50'}>
                    <TableCell className="tabular-nums text-muted-foreground">{r.row}</TableCell>
                    <TableCell>{r.valid ? <CheckCircle2 className="size-4 text-emerald-600" /> : <XCircle className="size-4 text-brand" />}</TableCell>
                    {columns.map((c) => (
                      <TableCell key={c.header} className="max-w-56 truncate">
                        {c.cell(r.data, rows[r.row - 1] ?? {})}
                      </TableCell>
                    ))}
                    <TableCell className="min-w-64 text-xs text-brand">{r.errors.join('; ')}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {visible.length > 500 ? <p className="p-3 text-center text-xs text-muted-foreground">Showing the first 500 rows. The error report contains every invalid row.</p> : null}
          </div>
          <div className="flex flex-col gap-3 border-t p-4 sm:flex-row sm:items-center sm:justify-between">
            {validation.invalid ? (
              validation.valid ? (
                <label className="flex items-start gap-2 text-sm">
                  <Checkbox checked={acceptPartial} onCheckedChange={(v) => setAcceptPartial(v === true)} className="mt-0.5" />
                  <span>
                    Import only the {formatNumber(validation.valid)} valid row(s). The {formatNumber(validation.invalid)} invalid row(s) will <strong>not</strong> be imported; download the error report to fix them.
                  </span>
                </label>
              ) : (
                <p className="text-sm text-brand">No row is valid. Fix the file and re-upload it.</p>
              )
            ) : (
              <p className="text-sm text-emerald-700">Every row is valid.</p>
            )}
            <div className="flex gap-2">
              <Button variant="ghost" onClick={restart}>
                Cancel
              </Button>
              <Button onClick={commit} disabled={busy !== null || validation.valid === 0 || (validation.invalid > 0 && !acceptPartial)}>
                {busy === 'commit' ? <Loader2 className="animate-spin" /> : <Upload />}
                Import {formatNumber(validation.valid)} {entity}(s)
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {step === 'done' && result ? (
        <div className="rounded-lg border bg-card p-6">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="size-5 text-emerald-600" />
            <h2 className="font-semibold">Import finished</h2>
          </div>
          <dl className="mt-4 grid grid-cols-3 gap-4 text-sm sm:max-w-md">
            <div>
              <dt className="text-muted-foreground">Rows in file</dt>
              <dd className="text-xl font-semibold tabular-nums">{formatNumber(result.total)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Imported</dt>
              <dd className="text-xl font-semibold text-emerald-700 tabular-nums">{formatNumber(result.imported)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Not imported</dt>
              <dd className={cn('text-xl font-semibold tabular-nums', result.failed && 'text-brand')}>{formatNumber(result.failed)}</dd>
            </div>
          </dl>
          <div className="mt-5 flex flex-wrap gap-2">
            {result.errors.length ? (
              <Button variant="outline" onClick={() => errorReport(result.errors)}>
                <Download /> Download error report
              </Button>
            ) : null}
            <Button onClick={restart}>Import another file</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
