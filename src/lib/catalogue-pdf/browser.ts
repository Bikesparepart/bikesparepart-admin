'use client';

import { extractCatalogue, type CanvasLike, type ExtractOptions, type PdfJs, type RasterBackend } from './extract';
import type { ParsedCatalogue } from './types';

/** Largest PDF the browser is asked to read. Catalogues are usually 5–20 MB. */
export const MAX_PDF_MB = 80;

const raster: RasterBackend = {
  create(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas as unknown as CanvasLike;
  },
  async encode(canvas, quality) {
    const element = canvas as unknown as HTMLCanvasElement;
    const blob = (type: string) => new Promise<Blob | null>((resolve) => element.toBlob(resolve, type, quality));
    // Safari cannot encode WebP and silently returns PNG; both are accepted by the API.
    const webp = await blob('image/webp');
    if (webp && webp.type === 'image/webp') return webp;
    const png = webp ?? (await blob('image/png'));
    if (!png) throw new Error('This browser could not encode the diagram image');
    return png;
  },
};

let loading: Promise<PdfJs> | null = null;

/** Loads pdf.js on demand (it is large) with its worker served from our own origin. */
function loadPdfJs(): Promise<PdfJs> {
  loading ??= import('pdfjs-dist').then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
    return pdfjs as unknown as PdfJs;
  });
  return loading;
}

/** Reads a catalogue PDF on this device. Nothing is uploaded here. */
export async function readCataloguePdf(file: File, options: Pick<ExtractOptions, 'onProgress' | 'signal'> = {}): Promise<ParsedCatalogue> {
  if (file.size > MAX_PDF_MB * 1024 * 1024) throw new Error(`The PDF is larger than ${MAX_PDF_MB} MB`);
  const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  if (String.fromCharCode(...head) !== '%PDF-') throw new Error('This file is not a PDF');
  const pdfjs = await loadPdfJs();
  return extractCatalogue(await file.arrayBuffer(), { pdfjs, raster, fileName: file.name, ...options });
}
