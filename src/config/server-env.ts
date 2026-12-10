import 'server-only';

/**
 * Server-only configuration. Nothing here is exposed to the browser: the
 * admin portal talks to the NestJS API exclusively through its own route
 * handlers (src/app/api), so the API URL and tokens never reach client code.
 *
 * Values are read on first use (at request time), not at import, so a
 * production build does not need runtime configuration, and a missing
 * variable fails loudly on the first request instead of silently.
 */
function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) throw new Error(`Missing required environment variable ${name}`);
  return value;
}

export const serverEnv = {
  /** e.g. https://bikesparepart-api.onrender.com/api/v1 (no trailing slash) */
  get apiBaseUrl(): string {
    return required('API_BASE_URL', process.env.NODE_ENV === 'production' ? undefined : 'http://localhost:3000/api/v1').replace(/\/+$/, '');
  },
  get isProduction(): boolean {
    return process.env.NODE_ENV === 'production';
  },
};
