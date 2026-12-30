/**
 * Shapes produced by the catalogue PDF parser. Coordinates are PDF points with
 * the origin at the top left of the page (y grows downwards).
 */

/** One text run as positioned on the page. `y` is the baseline. */
export interface TextRun {
  str: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface ParsedRow {
  figNo: string;
  partNumber: string;
  description: string;
  quantity: string;
  remarks: string;
}

export interface Callout {
  figNo: string;
  /** Centre of the printed number, page points. */
  x: number;
  y: number;
}

/** Where a plate's diagram is on the page, found from the text layout. */
export interface DiagramSource {
  page: number;
  region: Box;
  callouts: Callout[];
  /** Text inside the region that is not a call-out (labels), redrawn after rendering. */
  labels: TextRun[];
}

export interface ParsedPlate {
  plateNo: string;
  title: string;
  /** 1-based pages the plate's table spans. */
  pages: number[];
  rows: ParsedRow[];
  diagram: DiagramSource | null;
}

export interface KitComponent {
  partNumber: string;
  description: string;
  quantity: string;
}

export interface ParsedKit {
  partNumber: string;
  description: string;
  components: KitComponent[];
}

export interface DocumentMeta {
  docNo: string | null;
  revision: string | null;
  brandCode: string | null;
  /** Model name guessed from the cover / foreword ("PLATINA"). */
  modelHint: string | null;
}

export interface ParsedLayout {
  meta: DocumentMeta;
  plates: ParsedPlate[];
  kits: ParsedKit[];
  warnings: string[];
}

/** Final diagram artwork for a plate, cleaned and cropped. */
export interface PlateArtwork {
  diagram: Blob;
  thumb: Blob;
  width: number;
  height: number;
  /** Call-outs mapped onto the cropped image, as fractions 0..1. */
  hotspots: { figNo: string; x: number; y: number }[];
}

export interface ParsedCatalogue extends ParsedLayout {
  fileName: string;
  sha256: string;
  pageCount: number;
  artwork: Map<string, PlateArtwork>;
}
