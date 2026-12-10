import Papa from 'papaparse';

/**
 * CSV / XLSX helpers for bulk imports and exports. Files are parsed in the
 * browser into header → value rows; the API validates every row and is the
 * only authority on what gets imported.
 */

export type SheetRow = Record<string, string>;

export const MAX_IMPORT_ROWS = 2000;
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

export class SpreadsheetError extends Error {}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).trim();
}

/** Drops rows where every cell is empty and trims header names. */
export function normalizeRows(headers: string[], body: unknown[][]): SheetRow[] {
  const keys = headers.map((h) => cellText(h));
  if (keys.every((k) => k === '')) throw new SpreadsheetError('The first row must contain column headers.');
  const seen = new Set<string>();
  for (const key of keys) {
    if (!key) continue;
    const lower = key.toLowerCase();
    if (seen.has(lower)) throw new SpreadsheetError(`Column "${key}" appears more than once.`);
    seen.add(lower);
  }
  const rows: SheetRow[] = [];
  for (const line of body) {
    const row: SheetRow = {};
    let hasValue = false;
    keys.forEach((key, index) => {
      if (!key) return;
      const text = cellText(line[index]);
      if (text) hasValue = true;
      row[key] = text;
    });
    if (hasValue) rows.push(row);
  }
  return rows;
}

export async function parseSpreadsheet(file: File): Promise<SheetRow[]> {
  if (file.size > MAX_IMPORT_BYTES) throw new SpreadsheetError('The file is larger than 5 MB. Split it into smaller files.');
  const name = file.name.toLowerCase();
  let rows: SheetRow[];
  if (name.endsWith('.csv')) {
    const text = await file.text();
    const parsed = Papa.parse<string[]>(text.replace(/^﻿/, ''), { skipEmptyLines: 'greedy' });
    if (parsed.errors.length && parsed.data.length === 0) throw new SpreadsheetError(`Could not read the CSV: ${parsed.errors[0]!.message}`);
    const [headers = [], ...body] = parsed.data;
    rows = normalizeRows(headers, body);
  } else if (name.endsWith('.xlsx')) {
    const { readSheet } = await import('read-excel-file/browser');
    let sheet: unknown[][];
    try {
      sheet = (await readSheet(file)) as unknown[][];
    } catch {
      throw new SpreadsheetError('Could not read the Excel file. Save it as .xlsx (or CSV) and try again.');
    }
    const [headers = [], ...body] = sheet;
    rows = normalizeRows(headers as string[], body);
  } else {
    throw new SpreadsheetError('Upload a .csv or .xlsx file.');
  }
  if (rows.length === 0) throw new SpreadsheetError('The file has no data rows.');
  if (rows.length > MAX_IMPORT_ROWS) throw new SpreadsheetError(`At most ${MAX_IMPORT_ROWS} rows per import (this file has ${rows.length}).`);
  return rows;
}

/** Neutralises spreadsheet formula injection in exported cells. */
export function safeCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return /^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text) ? `'${text}` : text;
}

export function toCsv(rows: Record<string, unknown>[], columns?: string[]): string {
  const cols = columns ?? [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const data = rows.map((row) => cols.map((col) => safeCell(row[col])));
  return Papa.unparse({ fields: cols, data }, { newline: '\r\n' });
}

export function downloadCsv(filename: string, rows: Record<string, unknown>[], columns?: string[]): void {
  const blob = new Blob([`﻿${toCsv(rows, columns)}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function dateStamp(): string {
  return new Date().toISOString().slice(0, 10);
}
