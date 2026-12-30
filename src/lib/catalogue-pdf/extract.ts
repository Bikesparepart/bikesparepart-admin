import { parseLayout, type PageText } from './layout';
import { drawingBox, whitenPaper } from './raster';
import type { ParsedCatalogue, ParsedPlate, PlateArtwork, TextRun } from './types';

/**
 * Reads a catalogue PDF entirely on this device: text layout → plates and
 * rows; each plate's diagram is re-rendered from the vector drawing at high
 * resolution, without the printed call-out numbers (shown as interactive
 * hotspots instead), cropped to the drawing and exported as WebP.
 *
 * The PDF library and the canvas implementation are passed in, so the same
 * code runs in the admin portal and in Node tests.
 */

// Structural types: just what this module uses from pdf.js.
interface PdfViewport {
  width: number;
  height: number;
  convertToViewportPoint(x: number, y: number): number[];
}
interface PdfTextItem {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
}
interface PdfOperatorList {
  fnArray: number[];
}
interface PdfPage {
  getViewport(params: { scale: number }): PdfViewport;
  getTextContent(): Promise<{ items: PdfTextItem[] }>;
  render(params: Record<string, unknown>): { promise: Promise<void> };
  cleanup(): void;
}
interface PdfDocument {
  numPages: number;
  getPage(n: number): Promise<PdfPage>;
}
export interface PdfJs {
  getDocument(params: Record<string, unknown>): { promise: Promise<PdfDocument>; destroy(): Promise<void> };
  OPS: { beginText: number; endText: number };
}

export interface Canvas2D {
  fillStyle: string | CanvasGradient | CanvasPattern;
  font: string;
  textBaseline: CanvasTextBaseline;
  imageSmoothingQuality: ImageSmoothingQuality;
  fillRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  getImageData(x: number, y: number, w: number, h: number): ImageData;
  putImageData(data: ImageData, x: number, y: number): void;
  drawImage(image: unknown, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number): void;
}
export interface CanvasLike {
  width: number;
  height: number;
  getContext(type: '2d'): Canvas2D | null;
}
export interface RasterBackend {
  create(width: number, height: number): CanvasLike;
  /** WebP when supported, otherwise PNG. */
  encode(canvas: CanvasLike, quality: number): Promise<Blob>;
}

export interface ExtractOptions {
  pdfjs: PdfJs;
  raster: RasterBackend;
  fileName: string;
  /** Called as work progresses: phase, done, total. */
  onProgress?: (phase: 'reading' | 'diagrams', done: number, total: number) => void;
  signal?: AbortSignal;
}

/** Longest edge of the stored diagram, px. Enough for 2× zoom on a desktop. */
export const DIAGRAM_MAX_PX = 2000;
export const THUMB_PX = 480;

export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function pageText(page: PdfPage, number: number): Promise<PageText> {
  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const runs: TextRun[] = [];
  for (const item of content.items) {
    if (!item.str?.trim() || !item.transform) continue;
    const [, , c, d, e, f] = item.transform as [number, number, number, number, number, number];
    const [x, y] = viewport.convertToViewportPoint(e, f) as [number, number];
    runs.push({ str: item.str, x, y, w: item.width ?? 0, h: Math.hypot(c, d) || item.height || 0 });
  }
  return { page: number, width: viewport.width, height: viewport.height, runs };
}

/** Skips every text-drawing operation (BT … ET), keeping vector art and images. */
function withoutText(ops: PdfJs['OPS']) {
  let scanned = 0;
  let inText = false;
  const skip: boolean[] = [];
  return (index: number, list: PdfOperatorList) => {
    while (scanned < list.fnArray.length) {
      const fn = list.fnArray[scanned]!;
      if (fn === ops.beginText) inText = true;
      skip[scanned] = inText;
      if (fn === ops.endText) inText = false;
      scanned++;
    }
    return !skip[index];
  };
}

async function renderArtwork(doc: PdfDocument, plate: ParsedPlate, options: ExtractOptions): Promise<PlateArtwork | null> {
  const source = plate.diagram;
  if (!source) return null;
  const { region } = source;
  const regionW = region.x1 - region.x0;
  const regionH = region.y1 - region.y0;
  if (regionW < 40 || regionH < 40) return null;

  const page = await doc.getPage(source.page);
  try {
    const scale = Math.min(5, (DIAGRAM_MAX_PX * 1.15) / Math.max(regionW, regionH));
    const viewport = page.getViewport({ scale });
    const canvas = options.raster.create(Math.ceil(regionW * scale), Math.ceil(regionH * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({
      canvas,
      canvasContext: ctx,
      viewport,
      transform: [1, 0, 0, 1, -region.x0 * scale, -region.y0 * scale],
      background: '#ffffff',
      operationsFilter: withoutText(options.pdfjs.OPS),
    }).promise;

    // Labels that are not call-outs ("LH", "N.I.") are drawn back in a clean face.
    ctx.fillStyle = '#26262b';
    ctx.textBaseline = 'alphabetic';
    for (const run of source.labels) {
      ctx.font = `500 ${Math.max(6, run.h * scale * 0.92)}px Inter, Arial, Helvetica, sans-serif`;
      ctx.fillText(run.str, (run.x - region.x0) * scale, (run.y - region.y0) * scale);
    }

    const full = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const box = drawingBox(full);
    if (!box) return null;
    const cropW = box.x1 - box.x0 + 1;
    const cropH = box.y1 - box.y0 + 1;
    const crop = ctx.getImageData(box.x0, box.y0, cropW, cropH);
    whitenPaper(crop);

    const fit = Math.min(1, DIAGRAM_MAX_PX / Math.max(cropW, cropH));
    const outW = Math.round(cropW * fit);
    const outH = Math.round(cropH * fit);
    const cropped = options.raster.create(cropW, cropH);
    cropped.getContext('2d')!.putImageData(crop, 0, 0);
    const out = fit < 1 ? resized(options.raster, cropped, outW, outH) : cropped;
    const thumbFit = Math.min(1, THUMB_PX / Math.max(outW, outH));
    const thumb = resized(options.raster, out, Math.round(outW * thumbFit), Math.round(outH * thumbFit));

    const hotspots = source.callouts
      .map((c) => ({
        figNo: c.figNo,
        x: ((c.x - region.x0) * scale - box.x0) / cropW,
        y: ((c.y - region.y0) * scale - box.y0) / cropH,
      }))
      .filter((h) => h.x > -0.03 && h.x < 1.03 && h.y > -0.03 && h.y < 1.03)
      .map((h) => ({ figNo: h.figNo, x: round4(clamp01(h.x)), y: round4(clamp01(h.y)) }));

    return {
      diagram: await options.raster.encode(out, 0.88),
      thumb: await options.raster.encode(thumb, 0.8),
      width: outW,
      height: outH,
      hotspots,
    };
  } finally {
    page.cleanup();
  }
}

function resized(raster: RasterBackend, source: CanvasLike, width: number, height: number): CanvasLike {
  const target = raster.create(width, height);
  const ctx = target.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, source.width, source.height, 0, 0, width, height);
  return target;
}

export async function extractCatalogue(bytes: ArrayBuffer, options: ExtractOptions): Promise<ParsedCatalogue> {
  const sha256 = await sha256Hex(bytes);
  // pdf.js takes ownership of the buffer it is given: pass a copy.
  const task = options.pdfjs.getDocument({ data: new Uint8Array(bytes.slice(0)), isEvalSupported: false, disableFontFace: true });
  try {
    const doc = await task.promise;
    const pages: PageText[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      options.signal?.throwIfAborted();
      const page = await doc.getPage(n);
      pages.push(await pageText(page, n));
      page.cleanup();
      options.onProgress?.('reading', n, doc.numPages);
    }
    const layout = parseLayout(pages);
    const artwork = new Map<string, PlateArtwork>();
    let done = 0;
    for (const plate of layout.plates) {
      options.signal?.throwIfAborted();
      try {
        const art = await renderArtwork(doc, plate, options);
        if (art) artwork.set(plate.plateNo, art);
        else layout.warnings.push(`Plate ${plate.plateNo} (${plate.title}): the diagram could not be extracted`);
      } catch (error) {
        layout.warnings.push(`Plate ${plate.plateNo} (${plate.title}): diagram failed (${error instanceof Error ? error.message : String(error)})`);
      }
      options.onProgress?.('diagrams', ++done, layout.plates.length);
    }
    return { ...layout, fileName: options.fileName, sha256, pageCount: doc.numPages, artwork };
  } finally {
    await task.destroy();
  }
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const round4 = (n: number) => Math.round(n * 10_000) / 10_000;
