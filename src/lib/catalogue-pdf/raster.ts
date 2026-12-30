/**
 * Pixel helpers for cleaning rendered diagram crops. Pure functions over RGBA
 * buffers, so they run the same in the browser and in tests.
 */

export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface PixelBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Anything that is not paper: dark lines, or clearly coloured fills. */
function isInk(data: Uint8ClampedArray, i: number): boolean {
  const r = data[i]!;
  const g = data[i + 1]!;
  const b = data[i + 2]!;
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const chroma = Math.max(r, g, b) - Math.min(r, g, b);
  return lum < 225 || (chroma > 38 && lum < 248);
}

function inkMask(px: Pixels): Uint8Array {
  const mask = new Uint8Array(px.width * px.height);
  for (let p = 0, i = 0; p < mask.length; p++, i += 4) mask[p] = isInk(px.data, i) ? 1 : 0;
  return mask;
}

/** Longest run of ink along each row (horizontal) or column (vertical). */
function longestRuns(mask: Uint8Array, width: number, height: number, horizontal: boolean): Int32Array {
  const lines = horizontal ? height : width;
  const length = horizontal ? width : height;
  const out = new Int32Array(lines);
  for (let a = 0; a < lines; a++) {
    let best = 0;
    let run = 0;
    for (let b = 0; b < length; b++) {
      const ink = horizontal ? mask[a * width + b] : mask[b * width + a];
      // Bridge single-pixel gaps (anti-aliasing, dashed frames).
      if (ink || (run > 0 && b + 1 < length && (horizontal ? mask[a * width + b + 1] : mask[(b + 1) * width + a]))) {
        run++;
        if (run > best) best = run;
      } else {
        run = 0;
      }
    }
    out[a] = best;
  }
  return out;
}

/**
 * Inner edge of a frame line near one side: scans from the edge inwards over
 * `band` of the size; returns the first index past the last frame line, or
 * `from` when there is none.
 */
function frameEdge(runs: Int32Array, threshold: number, from: number, to: number): number {
  const step = from < to ? 1 : -1;
  let edge = from;
  for (let i = from; i !== to; i += step) {
    if (runs[i]! >= threshold) {
      // Skip the full thickness of this line (and an adjoining one, e.g. a header bar).
      let j = i;
      while (j !== to && runs[j]! >= threshold * 0.6) j += step;
      edge = j;
      i = j - step;
    }
  }
  return edge;
}

/**
 * Box around the drawing: inside any frame lines near the edges, trimmed to
 * the ink, with a small margin. Null when the area is (nearly) empty.
 */
export function drawingBox(px: Pixels): PixelBox | null {
  const { width, height } = px;
  const mask = inkMask(px);
  const rows = longestRuns(mask, width, height, true);
  const cols = longestRuns(mask, width, height, false);

  const bandY = Math.round(height * 0.22);
  const bandX = Math.round(width * 0.22);
  let y0 = frameEdge(rows, width * 0.5, 0, bandY);
  let y1 = frameEdge(rows, width * 0.5, height - 1, height - 1 - bandY);
  let x0 = frameEdge(cols, height * 0.45, 0, bandX);
  let x1 = frameEdge(cols, height * 0.45, width - 1, width - 1 - bandX);
  if (y1 - y0 < height * 0.3 || x1 - x0 < width * 0.3) {
    x0 = 0;
    y0 = 0;
    x1 = width - 1;
    y1 = height - 1;
  }
  // Stay clear of the frame's anti-aliased edge.
  const inset = Math.max(2, Math.round(Math.min(width, height) * 0.004));
  x0 += inset;
  y0 += inset;
  x1 -= inset;
  y1 -= inset;

  // Trim to the ink; ignore isolated specks.
  let tx0 = Infinity;
  let ty0 = Infinity;
  let tx1 = -Infinity;
  let ty1 = -Infinity;
  for (let y = y0; y <= y1; y++) {
    let count = 0;
    let first = -1;
    let last = -1;
    for (let x = x0; x <= x1; x++) {
      if (mask[y * width + x]) {
        count++;
        if (first < 0) first = x;
        last = x;
      }
    }
    if (count >= 2) {
      ty0 = Math.min(ty0, y);
      ty1 = Math.max(ty1, y);
      tx0 = Math.min(tx0, first);
      tx1 = Math.max(tx1, last);
    }
  }
  if (!Number.isFinite(tx0) || (tx1 - tx0) * (ty1 - ty0) < width * height * 0.01) return null;
  const margin = Math.round(Math.max(tx1 - tx0, ty1 - ty0) * 0.035);
  return {
    x0: Math.max(x0, tx0 - margin),
    y0: Math.max(y0, ty0 - margin),
    x1: Math.min(x1, tx1 + margin),
    y1: Math.min(y1, ty1 + margin),
  };
}

/** Paper tones (scan noise, off-white page colour) become pure white. */
export function whitenPaper(px: Pixels): void {
  const { data } = px;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]!;
    const g = data[i + 1]!;
    const b = data[i + 2]!;
    if (r > 238 && g > 238 && b > 238 && Math.max(r, g, b) - Math.min(r, g, b) < 12) {
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
    }
    data[i + 3] = 255;
  }
}
