import type { UploadedImage } from '@/types/api';

/**
 * Browser client for the admin API. Every call goes to our own origin
 * (/api/backend/* → API /admin/*); tokens live in httpOnly cookies and are
 * never visible here. On a 401 the session is refreshed once (shared by all
 * concurrent requests) and the request retried; if that fails, the admin is
 * sent to the sign-in page.
 */

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly messages: string[],
  ) {
    super(messages[0] ?? `Request failed (${status})`);
    this.name = 'ApiError';
  }
}

export type QueryValue = string | number | boolean | null | undefined | string[];
export type QueryParams = Record<string, QueryValue>;

const MUTATION_HEADER = { 'x-bsp-admin': '1' } as const;

let refreshing: Promise<boolean> | null = null;

/** Single-flight token refresh. Resolves true when a new session was issued. */
export function refreshSession(): Promise<boolean> {
  refreshing ??= fetch('/api/auth/refresh', { method: 'POST', headers: MUTATION_HEADER, credentials: 'same-origin' })
    .then((response) => response.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export function redirectToLogin(): void {
  if (typeof window === 'undefined') return;
  const next = window.location.pathname + window.location.search;
  // Full navigation: cookies were cleared server-side and proxy.ts must see that.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`/login${next && next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`);
}

export function buildQuery(params?: QueryParams): string {
  if (!params) return '';
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) value.forEach((v) => search.append(key, v));
    else search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

async function errorFrom(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as { message?: string | string[] } | null;
  const raw = body?.message;
  const messages = Array.isArray(raw) ? raw : raw ? [raw] : [defaultMessage(response.status)];
  return new ApiError(response.status, messages);
}

function defaultMessage(status: number): string {
  if (status === 403) return 'You do not have permission to do this.';
  if (status === 404) return 'Not found.';
  if (status === 429) return 'Too many requests. Wait a moment and try again.';
  if (status >= 500) return 'The server could not complete the request. Try again shortly.';
  return `Request failed (${status})`;
}

/** Low-level request to an arbitrary same-origin URL with refresh-and-retry. */
export async function request<T>(url: string, init: RequestInit = {}, retry = true): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = new Headers(init.headers);
  if (method !== 'GET') headers.set('x-bsp-admin', '1');
  if (init.body && typeof init.body === 'string' && !headers.has('content-type')) headers.set('content-type', 'application/json');

  let response: Response;
  try {
    response = await fetch(url, { ...init, method, headers, credentials: 'same-origin', cache: 'no-store' });
  } catch {
    throw new ApiError(0, ['Network error. Check your connection and try again.']);
  }

  if (response.status === 401 && retry) {
    if (await refreshSession()) return request<T>(url, init, false);
    redirectToLogin();
    throw new ApiError(401, ['Your session has expired. Please sign in again.']);
  }
  if (!response.ok) throw await errorFrom(response);
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

const backend = (path: string, params?: QueryParams) => `/api/backend/${path.replace(/^\/+/, '')}${buildQuery(params)}`;

export const api = {
  get: <T>(path: string, params?: QueryParams) => request<T>(backend(path, params)),
  post: <T>(path: string, body?: unknown) => request<T>(backend(path), { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown) => request<T>(backend(path), { method: 'PATCH', body: JSON.stringify(body) }),
  delete: <T = void>(path: string) => request<T>(backend(path), { method: 'DELETE' }),
  /** Uploads one image to Supabase Storage through the API; returns its public URL. */
  uploadImage: (folder: 'products' | 'brands' | 'categories' | 'promotions' | 'diagrams', file: File | Blob, fileName?: string) => {
    const form = new FormData();
    form.append('file', file, fileName ?? (file instanceof File ? file.name : 'image'));
    return request<UploadedImage>(backend(`uploads/images/${folder}`), { method: 'POST', body: form });
  },
};

/** Flattens an error into a user-facing sentence list. */
export function errorMessages(error: unknown): string[] {
  if (error instanceof ApiError) return error.messages;
  if (error instanceof Error) return [error.message];
  return ['Something went wrong.'];
}

export function errorMessage(error: unknown): string {
  return errorMessages(error).join(' ');
}
