import { NextResponse, type NextRequest } from 'next/server';
import { serverEnv } from '@/config/server-env';
import { clearSessionCookies, forwardedHeaders, isTrustedMutation, setSessionCookies, type BackendSession } from '@/lib/session';

export async function POST(request: NextRequest) {
  if (!isTrustedMutation(request)) return NextResponse.json({ message: 'Forbidden' }, { status: 403 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: 'Invalid request' }, { status: 400 });
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${serverEnv.apiBaseUrl}/admin/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...forwardedHeaders(request) },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
  } catch {
    return NextResponse.json({ message: 'The API is unreachable. Try again shortly.' }, { status: 502 });
  }

  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    const response = NextResponse.json({ message: data.message ?? 'Sign-in failed' }, { status: upstream.status });
    clearSessionCookies(response);
    return response;
  }
  const session = data as BackendSession;
  const response = NextResponse.json({ admin: session.admin });
  setSessionCookies(response, session);
  return response;
}
