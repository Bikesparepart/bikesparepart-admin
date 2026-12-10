import { NextResponse, type NextRequest } from 'next/server';
import { serverEnv } from '@/config/server-env';
import { clearSessionCookies, forwardedHeaders, isTrustedMutation, REFRESH_COOKIE, setSessionCookies, type BackendSession } from '@/lib/session';

/** Rotates the token pair. The browser client calls this once (single-flight) after a 401. */
export async function POST(request: NextRequest) {
  if (!isTrustedMutation(request)) return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (!refreshToken) {
    const response = NextResponse.json({ message: 'Session expired' }, { status: 401 });
    clearSessionCookies(response);
    return response;
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${serverEnv.apiBaseUrl}/admin/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...forwardedHeaders(request) },
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
    });
  } catch {
    // Keep the session: the API being down is not a sign-out.
    return NextResponse.json({ message: 'The API is unreachable' }, { status: 502 });
  }

  if (!upstream.ok) {
    const response = NextResponse.json({ message: 'Session expired. Please sign in again.' }, { status: 401 });
    clearSessionCookies(response);
    return response;
  }
  const session = (await upstream.json()) as BackendSession;
  const response = NextResponse.json({ admin: session.admin });
  setSessionCookies(response, session);
  return response;
}
