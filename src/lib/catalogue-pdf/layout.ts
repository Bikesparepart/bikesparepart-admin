import type { Box, Callout, DiagramSource, DocumentMeta, KitComponent, ParsedKit, ParsedLayout, ParsedPlate, ParsedRow, TextRun } from './types';

/**
 * Turns the positioned text of an OEM spare-parts catalogue into plates,
 * parts rows, diagram call-outs and kits. Works from layout, not from one
 * publisher's template: plate headers ("Plate No. 3 : Camshaft"), table
 * headers ("No. | Part No. | Description | Qty | Remarks"), and call-out
 * numbers printed inside the diagram. Landscape pages holding two printed
 * pages side by side are read as two sheets.
 *
 * Pure functions only (no PDF library), so the rules are unit-testable.
 */

export interface PageText {
  /** 1-based. */
  page: number;
  width: number;
  height: number;
  runs: TextRun[];
}

interface Segment {
  text: string;
  x: number;
  /** Right edge. */
  x1: number;
  y: number;
  h: number;
  runs: TextRun[];
}

interface Line {
  y: number;
  h: number;
  segments: Segment[];
  text: string;
}

interface Sheet {
  page: number;
  box: Box;
  runs: TextRun[];
  /** Phrases: words joined across normal word spacing. */
  lines: Line[];
  /** Cells: only touching runs joined, so table cells printed close together stay apart. */
  cells: Line[];
}

const FIG = /^[0-9]{1,3}[A-Z]?$/i;
const FIG_GROUP = /^[0-9]{1,3}[A-Z]?(?:\s*[/,&]\s*[0-9]{1,3}[A-Z]?)+$/i;
const PLATE_HEADER = /\bplate\s*no\.?\s*[:.]?\s*([0-9]{1,3}[A-Z]?)\b\s*(.*)$/i;
const QTY = /^(?:[0-9]{1,4}(?:\.[0-9]+)?\s*(?:ml|ltr\.?|lt\.?|l|kg|gm?s?|nos?\.?|pcs?\.?|set|mtr|m)?\.?|a\s*\/?\s*r|as\s*req.*)$/i;

// ── text grouping ─────────────────────────────────────────────────────────

/**
 * Groups runs into lines (shared baseline), and runs on a line into phrases
 * where the gap is under `joinGap` × the text height.
 */
export function toLines(runs: TextRun[], joinGap = 0.8): Line[] {
  const sorted = runs.filter((r) => r.str.trim()).sort((a, b) => a.y - b.y || a.x - b.x);
  const lines: { y: number; h: number; runs: TextRun[] }[] = [];
  for (const run of sorted) {
    const tolerance = Math.max(1.5, run.h * 0.35);
    const line = lines.find((l) => Math.abs(l.y - run.y) <= tolerance);
    if (line) {
      line.runs.push(run);
      line.h = Math.max(line.h, run.h);
    } else {
      lines.push({ y: run.y, h: run.h, runs: [run] });
    }
  }
  return lines
    .sort((a, b) => a.y - b.y)
    .map((line) => {
      const ordered = line.runs.sort((a, b) => a.x - b.x);
      const segments: Segment[] = [];
      for (const run of ordered) {
        const last = segments.at(-1);
        const gap = last ? run.x - last.x1 : Infinity;
        if (last && gap <= Math.max(joinGap >= 0.5 ? 1.2 : 0.4, Math.min(run.h, last.h) * joinGap)) {
          last.text = `${last.text}${gap > run.h * 0.12 ? ' ' : ''}${run.str.trim()}`;
          last.x1 = Math.max(last.x1, run.x + run.w);
          last.h = Math.max(last.h, run.h);
          last.runs.push(run);
        } else {
          segments.push({ text: run.str.trim(), x: run.x, x1: run.x + run.w, y: run.y, h: run.h, runs: [run] });
        }
      }
      for (const s of segments) s.text = s.text.replace(/\s+/g, ' ').trim();
      return { y: line.y, h: line.h, segments, text: segments.map((s) => s.text).join(' ') };
    });
}

/** Landscape spreads are two printed pages side by side. */
export function toSheets(page: PageText): Sheet[] {
  const boxes: Box[] =
    page.width > page.height * 1.15
      ? [
          { x0: 0, y0: 0, x1: page.width / 2, y1: page.height },
          { x0: page.width / 2, y0: 0, x1: page.width, y1: page.height },
        ]
      : [{ x0: 0, y0: 0, x1: page.width, y1: page.height }];
  return boxes.map((box) => {
    const runs = page.runs.filter((r) => r.x >= box.x0 - 1 && r.x < box.x1 - 1);
    return { page: page.page, box, runs, lines: toLines(runs), cells: toLines(runs, 0.2) };
  });
}

// ── normalisers ───────────────────────────────────────────────────────────

/** A printed part number: 6–14 letters/digits in 1–4 groups, with at least one digit. */
export function looksLikePartNumber(text: string): boolean {
  const t = text.trim();
  if (!/^[A-Z0-9]{1,10}(?:[ -][A-Z0-9]{1,6}){0,3}$/i.test(t)) return false;
  // Every group after the first carries a digit ("36 DZ00 24", "DD 7002 3N"); words do not.
  if (t.split(/[ -]/).slice(1).some((group) => !/[0-9]/.test(group))) return false;
  const key = t.replace(/[\s-]/g, '');
  return key.length >= 6 && key.length <= 14 && /[0-9]/.test(key) && /^[A-Z0-9]+$/i.test(key);
}

export function cleanPartNumber(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toUpperCase();
}

const KEEP_UPPER = new Set(['LH', 'RH', 'ABS', 'CDI', 'ECU', 'LED', 'TFT', 'BS', 'VI', 'IV', 'II', 'III', 'CBS', 'DTS', 'DTSI', 'FI', 'USB', 'O', 'UG', 'NS', 'RS', 'AS', 'GPS']);

/** "CAMSHAFT / TENSIONER" → "Camshaft / Tensioner"; mixed-case titles are kept. */
export function tidyTitle(text: string): string {
  const t = text.replace(/\s+/g, ' ').replace(/^[\s:.\-–]+/, '').trim();
  const letters = t.replace(/[^A-Za-z]/g, '');
  const upper = letters.replace(/[^A-Z]/g, '').length;
  if (!letters || upper / letters.length < 0.6) return t;
  return t
    .replace(/[A-Z0-9]{2,}/g, (word) => word.toLowerCase())
    .replace(/[a-z0-9]+/g, (word) => (KEEP_UPPER.has(word.toUpperCase()) || /\d/.test(word) ? word.toUpperCase() : word[0]!.toUpperCase() + word.slice(1)))
    .replace(/\bAnd\b/g, 'and')
    .replace(/\bOf\b/g, 'of')
    .replace(/\bFor\b/g, 'for')
    .replace(/^./, (c) => c.toUpperCase());
}

/** Figure labels in one call-out: "14A/14B" → ["14A", "14B"]. */
export function figLabels(text: string): string[] {
  const t = text.replace(/\s+/g, '').toUpperCase();
  if (FIG.test(t)) return [t];
  if (FIG_GROUP.test(t)) return t.split(/[/,&]/).filter((part) => FIG.test(part));
  return [];
}

/**
 * Some catalogues print "18 DZ 1210 18 Carburettor Kit" as one text run.
 * Peels a leading figure / serial number and part number off such a cell,
 * placing the pieces proportionally along the run, so the column rules apply.
 */
export function expandCells(cells: Segment[]): Segment[] {
  const out: Segment[] = [];
  for (const cell of cells) {
    const words = cell.text.split(' ');
    if (words.length < 2 || looksLikePartNumber(cell.text)) {
      out.push(cell);
      continue;
    }
    const pieces: string[] = [];
    let i = 0;
    if (FIG.test(words[0]!) && words.length > 2) pieces.push(words[i++]!);
    let part: string | null = null;
    for (let k = Math.min(4, words.length - i); k >= 1 && !part; k--) {
      const candidate = words.slice(i, i + k).join(' ');
      if (looksLikePartNumber(candidate) && /[0-9]/.test(words[i]!)) part = candidate;
    }
    if (!part) {
      out.push(cell);
      continue;
    }
    pieces.push(part);
    const rest = words.slice(i + part.split(' ').length).join(' ');
    if (rest) pieces.push(rest);
    const perChar = (cell.x1 - cell.x) / Math.max(1, cell.text.length);
    let offset = 0;
    for (const piece of pieces) {
      const x = cell.x + offset * perChar;
      out.push({ ...cell, text: piece, x, x1: x + piece.length * perChar });
      offset += piece.length + 1;
    }
  }
  return out;
}

/**
 * The part number starting at cell `i`, joining up to four closely spaced
 * cells ("36" "3110" "06"). Cells must start before `limit`.
 */
function takePart(cells: Segment[], i: number, limit: number): { text: string; next: number } | null {
  for (let j = Math.min(i + 3, cells.length - 1); j >= i; j--) {
    let ok = cells[j]!.x < limit;
    for (let k = i + 1; k <= j && ok; k++) ok = cells[k]!.x - cells[k - 1]!.x1 <= Math.max(cells[k]!.h, 4) * 0.9;
    if (!ok) continue;
    const text = cells.slice(i, j + 1).map((c) => c.text).join(' ');
    if (looksLikePartNumber(text)) return { text: cleanPartNumber(text), next: j + 1 };
  }
  return null;
}

// ── plate tables ──────────────────────────────────────────────────────────

interface TableColumns {
  /** Bottom of the header block; rows start below it. */
  top: number;
  fig: number | null;
  part: number;
  desc: number;
  qty: { x0: number; x1: number } | null;
  remarks: number | null;
}

/**
 * Header words: touching runs first ("Part No." as one cell), then phrases
 * (catalogues that print "Part" and "No." as separate words).
 */
function headerSegments(sheet: Sheet): Segment[] {
  return [...sheet.cells.flatMap((l) => l.segments), ...sheet.lines.flatMap((l) => l.segments)];
}

function findTableColumns(sheet: Sheet): TableColumns | null {
  const all = headerSegments(sheet);
  const partHeads = all.filter((s) => /^part\s*no\.?$/i.test(s.text));
  for (const part of partHeads) {
    const near = all.filter((s) => Math.abs(s.y - part.y) <= Math.max(14, part.h * 1.6));
    const desc = near.find((s) => /^desc/i.test(s.text) && s.x > part.x);
    if (!desc) continue;
    if (near.some((s) => /kit\s*desc/i.test(s.text))) continue;
    const fig = near.filter((s) => /^(?:sr\.?\s*)?no\.?$/i.test(s.text) && s.x < part.x).sort((a, b) => b.x - a.x)[0];
    const qtyHeads = near.filter((s) => s.x > desc.x && /^(qty|quantity|supply|unit|veh)/i.test(s.text));
    const qty = qtyHeads.length ? { x0: Math.min(...qtyHeads.map((s) => s.x)), x1: Math.max(...qtyHeads.map((s) => s.x1)) } : null;
    const remarks = near.find((s) => s.x > desc.x && /^(remark|application|note)/i.test(s.text));
    return {
      top: Math.max(...near.map((s) => s.y)) + 2,
      fig: fig ? fig.x : null,
      part: part.x,
      desc: desc.x,
      qty,
      remarks: remarks ? remarks.x : null,
    };
  }
  return null;
}

interface RowDraft {
  row: ParsedRow;
  lastY: number;
  lineH: number;
}

/** Reads the rows of a parts table. Rows without a figure inherit the previous one (variants). */
function readTable(sheet: Sheet, cols: TableColumns, previousFig: string | null): { rows: ParsedRow[]; lastFig: string | null } {
  const drafts: RowDraft[] = [];
  let lastFig = previousFig;
  const lines = sheet.cells.filter((l) => l.y > cols.top);
  for (const line of lines) {
    let fig: string | null = null;
    let part: string | null = null;
    const desc: string[] = [];
    const qty: string[] = [];
    const remarks: string[] = [];
    const cells = expandCells(line.segments);
    for (let i = 0; i < cells.length; i++) {
      const seg = cells[i]!;
      const centre = (seg.x + seg.x1) / 2;
      if (!part && fig === null && seg.x < cols.part - 2 && figLabels(seg.text).length === 1 && seg.x1 < cols.part + 4) {
        fig = figLabels(seg.text)[0]!;
        continue;
      }
      if (!part && seg.x < cols.desc - 3) {
        const found = takePart(cells, i, cols.desc - 3);
        if (found) {
          part = found.text;
          i = found.next - 1;
          continue;
        }
      }
      if (cols.qty && QTY.test(seg.text) && centre >= cols.qty.x0 - 22 && centre <= cols.qty.x1 + 22 && qty.length === 0) {
        qty.push(seg.text);
        continue;
      }
      const remarksFrom = cols.qty ? cols.qty.x1 - 4 : (cols.remarks ?? Infinity) - 25;
      if (seg.x >= remarksFrom) remarks.push(seg.text);
      else if (seg.x >= cols.desc - 6) desc.push(seg.text);
    }

    if (part) {
      const figNo = fig ?? lastFig;
      if (!figNo) continue;
      lastFig = figNo;
      drafts.push({
        row: { figNo, partNumber: part, description: desc.join(' '), quantity: qty.join(' '), remarks: remarks.join(' ') },
        lastY: line.y,
        lineH: line.h,
      });
      continue;
    }
    // A wrapped description or remark continues the row above it.
    const prev = drafts.at(-1);
    if (prev && line.y - prev.lastY <= prev.lineH * 1.9 && fig === null && (desc.length || remarks.length)) {
      if (desc.length) prev.row.description = `${prev.row.description} ${desc.join(' ')}`.trim();
      if (remarks.length) prev.row.remarks = `${prev.row.remarks} ${remarks.join(' ')}`.trim();
      prev.lastY = line.y;
    }
  }
  return { rows: drafts.map((d) => d.row).filter((r) => r.description), lastFig };
}

// ── kit list ──────────────────────────────────────────────────────────────

function readKits(sheet: Sheet): ParsedKit[] | null {
  const segs = headerSegments(sheet);
  const kitDesc = segs.find((s) => /^kit\s*desc/i.test(s.text));
  if (!kitDesc) return null;
  const partHeads = segs.filter((s) => /part\s*no/i.test(s.text) && Math.abs(s.y - kitDesc.y) < 16).sort((a, b) => a.x - b.x);
  const component = partHeads.find((s) => s.x > kitDesc.x);
  if (!component) return null;
  const qtyHead = segs.find((s) => /^qty/i.test(s.text) && s.x > component.x && Math.abs(s.y - kitDesc.y) < 16);
  const top = Math.max(kitDesc.y, component.y, qtyHead?.y ?? 0) + 2;

  const kits: ParsedKit[] = [];
  for (const line of sheet.cells.filter((l) => l.y > top)) {
    let kitPart: string | null = null;
    const kitText: string[] = [];
    let compPart: string | null = null;
    const compText: string[] = [];
    let qty = '';
    const cells = expandCells(line.segments);
    for (let i = 0; i < cells.length; i++) {
      const seg = cells[i]!;
      if (seg.x < component.x - 8) {
        const found: ReturnType<typeof takePart> = !kitPart && seg.x < kitDesc.x - 2 ? takePart(cells, i, kitDesc.x - 2) : null;
        if (found) {
          kitPart = found.text;
          i = found.next - 1;
        } else if (kitPart || seg.x >= kitDesc.x - 4) kitText.push(seg.text);
        continue;
      }
      if (!compPart) {
        const found: ReturnType<typeof takePart> = takePart(cells, i, Infinity);
        if (found) {
          compPart = found.text;
          i = found.next - 1;
          continue;
        }
      }
      if (qtyHead && seg.x >= qtyHead.x - 12 && QTY.test(seg.text)) {
        qty = seg.text;
        continue;
      }
      if (compPart) compText.push(seg.text);
    }
    if (kitPart) kits.push({ partNumber: kitPart, description: kitText.join(' '), components: [] });
    const kit = kits.at(-1);
    if (kit && compPart) kit.components.push({ partNumber: compPart, description: compText.join(' '), quantity: qty || '1' } satisfies KitComponent);
  }
  return kits.filter((k) => k.components.length > 0);
}

// ── call-outs ─────────────────────────────────────────────────────────────

function readCallouts(sheet: Sheet, region: Box, figs: Set<string> | null): { callouts: Callout[]; labels: TextRun[] } {
  const inside = sheet.runs.filter((r) => r.x >= region.x0 && r.x + r.w <= region.x1 + 1 && r.y - r.h >= region.y0 - 1 && r.y <= region.y1 + 1);
  const callouts: Callout[] = [];
  const labels: TextRun[] = [];
  // Neighbouring digit runs ("1" "0") are one number.
  for (const line of toLines(inside)) {
    for (const seg of line.segments) {
      const found = figLabels(seg.text).filter((f) => !figs || figs.has(f));
      const y = seg.y - seg.h * 0.36;
      if (found.length && seg.text.length <= 12) {
        const x = (seg.x + seg.x1) / 2;
        for (const figNo of found) callouts.push({ figNo, x, y });
        continue;
      }
      // Neighbouring call-outs read as one phrase ("10 11"): place each word.
      const words = seg.text.split(' ');
      if (words.length > 1 && words.every((w) => figLabels(w).length === 1)) {
        const perChar = (seg.x1 - seg.x) / seg.text.length;
        let offset = 0;
        for (const word of words) {
          const figNo = figLabels(word)[0]!;
          if (!figs || figs.has(figNo)) callouts.push({ figNo, x: seg.x + (offset + word.length / 2) * perChar, y });
          offset += word.length + 1;
        }
        continue;
      }
      labels.push(...seg.runs);
    }
  }
  return { callouts, labels };
}

// ── document ──────────────────────────────────────────────────────────────

function readMeta(pages: PageText[]): DocumentMeta {
  const text = pages
    .slice(0, 4)
    .map((p) => toLines(p.runs).map((l) => l.text).join('\n'))
    .join('\n');
  const docNo = /DOC(?:UMENT)?\.?\s*NO\.?\s*[:.]?\s*([A-Z0-9][A-Z0-9-]{3,})/i.exec(text)?.[1] ?? null;
  const revision = /\bREV(?:ISION)?\.?\s*[:.]?\s*([0-9]{1,3}(?:\s+[A-Z]{3,9}\.?\s*[0-9]{2,4})?)/i.exec(text)?.[1] ?? null;
  const brandCode = /Brand\s*ID\s*[:.]?\s*([A-Z0-9]+)/i.exec(text)?.[1] ?? null;
  const model = /catalogue\s+for\s+[‘'"“]?\s*([A-Z0-9][A-Z0-9 \-]{1,30}?)\s*[’'"”]/i.exec(text)?.[1] ?? null;
  return { docNo, revision: revision ? `REV ${revision.replace(/\s+/g, ' ')}` : null, brandCode, modelHint: model?.trim() ?? null };
}

/** Parses the whole document's text layout. */
export function parseLayout(pages: PageText[]): ParsedLayout {
  type Draft = ParsedPlate & { lastFig: string | null; diagramSheet?: Sheet };
  const plates = new Map<string, Draft>();
  const kits: ParsedKit[] = [];
  const warnings: string[] = [];
  let current: Draft | null = null;

  for (const page of pages) {
    const sheets = toSheets(page);
    const info = sheets.map((sheet) => {
      const headers = sheet.lines.map((l) => ({ line: l, m: PLATE_HEADER.exec(l.text) })).filter((h) => h.m);
      const isIndex = headers.length > 1 || sheet.lines.some((l) => /pictorial\s+index|page\s*no\.?\s*[:.]?$/i.test(l.text));
      return { sheet, header: isIndex ? null : (headers[0] ?? null), isIndex, cols: isIndex ? null : findTableColumns(sheet) };
    });

    info.forEach(({ sheet, header, isIndex, cols }, index) => {
      if (isIndex) return;
      const sheetKits = readKits(sheet);
      if (sheetKits) {
        kits.push(...sheetKits);
        return;
      }
      if (!cols) return;

      let plate = current;
      if (header) {
        const plateNo = header.m![1]!.toUpperCase();
        let title = tidyTitle(header.m![2] ?? '');
        if (!title) {
          const next = sheet.lines.find((l) => l.y > header.line.y && l.y < header.line.y + header.line.h * 3.5 && l.y < cols.top - 6);
          title = next ? tidyTitle(next.text) : '';
        }
        plate = plates.get(plateNo) ?? null;
        if (!plate) {
          plate = { plateNo, title: title || `Plate ${plateNo}`, pages: [], rows: [], diagram: null, lastFig: null };
          plates.set(plateNo, plate);
        }
        current = plate;
      }
      if (!plate) return;

      const { rows, lastFig } = readTable(sheet, cols, plate.lastFig);
      plate.lastFig = lastFig;
      plate.rows.push(...rows);
      if (!plate.pages.includes(sheet.page)) plate.pages.push(sheet.page);
      if (plate.diagram) return;

      // Diagram above the table on the same sheet, or filling the facing sheet.
      const headerBottom = header ? header.line.y + 2 : sheet.box.y0;
      const tableTop = cols.top - 18;
      const sheetH = sheet.box.y1 - sheet.box.y0;
      let source: { sheet: Sheet; region: Box } | null = null;
      if (tableTop - headerBottom > sheetH * 0.3) {
        source = { sheet, region: { x0: sheet.box.x0, x1: sheet.box.x1, y0: headerBottom, y1: tableTop } };
      } else {
        const facing = info.find((other, i) => i !== index && !other.header && !other.cols && !other.isIndex);
        if (facing) source = { sheet: facing.sheet, region: { ...facing.sheet.box } };
      }
      if (source) {
        // Call-outs are matched once every continuation page has been read.
        plate.diagram = { page: source.sheet.page, region: source.region, callouts: [], labels: [] } satisfies DiagramSource;
        plate.diagramSheet = source.sheet;
      }
    });
  }

  const out: ParsedPlate[] = [];
  for (const draft of plates.values()) {
    const { diagramSheet } = draft;
    const plate: ParsedPlate = { plateNo: draft.plateNo, title: draft.title, pages: draft.pages, rows: draft.rows, diagram: draft.diagram };
    if (plate.diagram && diagramSheet) {
      const figs = new Set(plate.rows.map((r) => r.figNo));
      Object.assign(plate.diagram, readCallouts(diagramSheet, plate.diagram.region, figs.size ? figs : null));
    }
    if (plate.rows.length === 0) {
      warnings.push(`Plate ${plate.plateNo} (${plate.title}): no parts rows found`);
      continue;
    }
    if (!plate.diagram) warnings.push(`Plate ${plate.plateNo} (${plate.title}): no diagram found`);
    else if (plate.diagram.callouts.length === 0) warnings.push(`Plate ${plate.plateNo} (${plate.title}): call-out numbers are not text; place them by hand`);
    out.push(plate);
  }
  if (out.length === 0) warnings.push('No plates found. Is this a parts catalogue with selectable text (not a scan)?');
  return { meta: readMeta(pages), plates: out, kits, warnings };
}
