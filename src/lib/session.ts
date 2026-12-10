import 'server-only';
import type { NextResponse } from 'next/server';
import { serverEnv } from '@/config/server-env';
import type { AdminProfile } from '@/types/api';

/**
 * Session cookies. All are httpOnly + SameSite=Strict so page scripts cannot
 * read the tokens and other sites cannot send them.
 * - ACCESS: short-lived admin access token, sent to our own /api routes.
 * - REFRESH: only sent to /api/auth/* (path-scoped), used to rotate tokens.
 * - MARKER: no secret; lets proxy.ts know a session may exist when the
 *   access token has expired, so the page can refresh instead of redirecting.
 */
export const ACCESS_COOKIE = 'bsp_admin_at';
export const REFRESH_COOKIE = 'bsp_admin_rt';
export const MARKER_COOKIE = 'bsp_admin_s';

export interface BackendSession {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  refreshExpiresIn: number;
  admin: AdminProfile;
}

const base = () => ({ httpOnly: true, sameSite: 'strict' as const, secure: serverEnv.isProduction });

export function setSessionCookies(response: NextResponse, session: BackendSession): void {
  response.cookies.set(ACCESS_COOKIE, session.accessToken, { ...base(), path: '/', maxAge: Math.max(60, session.expiresIn - 30) });
  response.cookies.set(REFRESH_COOKIE, session.refreshToken, { ...base(), path: '/api/auth', maxAge: session.refreshExpiresIn });
  response.cookies.set(MARKER_COOKIE, '1', { ...base(), path: '/', maxAge: session.refreshExpiresIn });
}

export function clearSessionCookies(response: NextResponse): void {
  response.cookies.set(ACCESS_COOKIE, '', { ...base(), path: '/', maxAge: 0 });
  response.cookies.set(REFRESH_COOKIE, '', { ...base(), path: '/api/auth', maxAge: 0 });
  response.cookies.set(MARKER_COOKIE, '', { ...base(), path: '/', maxAge: 0 });
}

/** Headers forwarded to the API so its audit log records the real client. */
export function forwardedHeaders(request: Request): Record<string, string> {
  const headers: Record<string, string> = {};
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) headers['x-forwarded-for'] = forwarded;
  const ua = request.headers.get('user-agent');
  if (ua) headers['user-agent'] = ua.slice(0, 200);
  return headers;
}

/**
 * Mutating requests must come from our own pages: same Origin (when the
 * browser sends one) and the custom header our fetch client always adds.
 * Together with SameSite=Strict cookies this blocks cross-site requests.
 */
export function isTrustedMutation(request: Request): boolean {
  if (request.headers.get('x-bsp-admin') !== '1') return false;
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.get('host');
  } catch {
    return false;
  }
}
