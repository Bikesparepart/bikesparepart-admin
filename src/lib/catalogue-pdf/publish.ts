import { api, ApiError } from '@/lib/api';
import type { CatalogueSummary, PlateUpsertResult } from '@/types/api';
import type { ParsedKit, ParsedRow, PlateArtwork } from './types';

export interface PlateDraft {
  plateNo: string;
  title: string;
  categoryId: string | null;
  include: boolean;
  rows: ParsedRow[];
  artwork: PlateArtwork | null;
}

export interface CatalogueDraft {
  modelId: string;
  brandId: string;
  title: string;
  docNo: string;
  revision: string;
  fileName: string;
  sha256: string;
  pageCount: number;
  plates: PlateDraft[];
  kits: ParsedKit[];
}

export interface UploadProgress {
  done: number;
  total: number;
  current: string;
}

export interface UploadResult {
  catalogueId: string;
  resumed: boolean;
  plates: number;
  createdParts: number;
  linkedParts: number;
  kitsUpdated: number;
  failures: { plateNo: string; message: string }[];
  skippedRows: string[];
}

const PARALLEL = 3;
const KIT_CHUNK = 100;

/** Retries network errors, rate limits and server errors; validation errors fail at once. */
async function withRetry<T>(fn: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  const delays = [800, 2500, 6000];
  for (let attempt = 0; ; attempt++) {
    signal?.throwIfAborted();
    try {
      return await fn();
    } catch (error) {
      const retryable = error instanceof ApiError && (error.status === 0 || error.status === 429 || error.status >= 500);
      if (!retryable || attempt >= delays.length) throw error;
      await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
    }
  }
}

const ext = (blob: Blob) => (blob.type === 'image/webp' ? 'webp' : blob.type === 'image/jpeg' ? 'jpg' : 'png');

/**
 * Sends a reviewed catalogue to the API: creates (or resumes) the draft, then
 * each plate with its uploaded artwork, a few at a time, then the kit list.
 * A plate that fails is reported and can be sent again; the rest continue.
 */
export async function uploadCatalogue(draft: CatalogueDraft, onProgress: (p: UploadProgress) => void, signal?: AbortSignal): Promise<UploadResult> {
  const doc = await withRetry(
    () =>
      api.post<CatalogueSummary & { resumed: boolean }>('catalogues', {
        modelId: draft.modelId,
        brandId: draft.brandId,
        title: draft.title,
        docNo: draft.docNo || undefined,
        revision: draft.revision || undefined,
        fileName: draft.fileName.slice(0, 200),
        fileSha256: draft.sha256,
        pageCount: draft.pageCount,
      }),
    signal,
  );

  const plates = draft.plates.filter((p) => p.include && p.categoryId && p.rows.length > 0);
  const total = plates.length + (draft.kits.length ? 1 : 0);
  const result: UploadResult = { catalogueId: doc.id, resumed: doc.resumed, plates: 0, createdParts: 0, linkedParts: 0, kitsUpdated: 0, failures: [], skippedRows: [] };
  let done = 0;

  const sendPlate = async (plate: PlateDraft, index: number) => {
    onProgress({ done, total, current: `Plate ${plate.plateNo}: ${plate.title}` });
    try {
      let diagram: { url: string; path: string; width: number; height: number } | undefined;
      let thumb: { url: string; path: string } | undefined;
      if (plate.artwork) {
        const art = plate.artwork;
        const safe = plate.plateNo.replace(/[^A-Za-z0-9]+/g, '-');
        const big = await withRetry(() => api.uploadImage('diagrams', art.diagram, `plate-${safe}.${ext(art.diagram)}`), signal);
        const small = await withRetry(() => api.uploadImage('diagrams', art.thumb, `plate-${safe}-thumb.${ext(art.thumb)}`), signal);
        diagram = { url: big.url, path: big.path, width: art.width, height: art.height };
        thumb = { url: small.url, path: small.path };
      }
      const saved = await withRetry(
        () =>
          api.post<PlateUpsertResult>(`catalogues/${doc.id}/plates`, {
            plateNo: plate.plateNo,
            title: plate.title.slice(0, 160),
            categoryId: plate.categoryId,
            sortOrder: (index + 1) * 10,
            diagram,
            thumb,
            hotspots: plate.artwork?.hotspots ?? [],
            items: plate.rows.map((row) => ({
              figNo: row.figNo,
              partNumber: row.partNumber,
              description: row.description.slice(0, 200),
              quantity: row.quantity.slice(0, 20) || undefined,
              remarks: row.remarks.slice(0, 300) || undefined,
            })),
          }),
        signal,
      );
      result.plates++;
      result.createdParts += saved.createdParts;
      result.linkedParts += saved.linkedParts;
      result.skippedRows.push(...saved.skippedRows.map((row) => `Plate ${plate.plateNo}: ${row}`));
    } catch (error) {
      if (signal?.aborted) throw error;
      result.failures.push({ plateNo: plate.plateNo, message: error instanceof Error ? error.message : String(error) });
    } finally {
      done++;
      onProgress({ done, total, current: `Plate ${plate.plateNo}: ${plate.title}` });
    }
  };

  // Small worker pool: a few plates in flight keeps uploads quick without flooding the API.
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(PARALLEL, plates.length) }, async () => {
      while (next < plates.length) {
        const index = next++;
        await sendPlate(plates[index]!, draft.plates.indexOf(plates[index]!));
      }
    }),
  );

  if (draft.kits.length) {
    onProgress({ done, total, current: 'Kit list' });
    try {
      for (let i = 0; i < draft.kits.length; i += KIT_CHUNK) {
        const chunk = draft.kits.slice(i, i + KIT_CHUNK).map((kit) => ({
          partNumber: kit.partNumber,
          description: kit.description.slice(0, 200),
          components: kit.components.slice(0, 100).map((c) => ({ partNumber: c.partNumber, description: c.description.slice(0, 200) || c.partNumber, quantity: c.quantity.slice(0, 20) || undefined })),
        }));
        const saved = await withRetry(() => api.post<{ updated: number }>(`catalogues/${doc.id}/kits`, { kits: chunk }), signal);
        result.kitsUpdated += saved.updated;
      }
    } catch (error) {
      if (signal?.aborted) throw error;
      result.failures.push({ plateNo: 'Kit list', message: error instanceof Error ? error.message : String(error) });
    }
    done++;
    onProgress({ done, total, current: 'Done' });
  }
  return result;
}
