import { NextResponse, type NextRequest } from 'next/server';
import { serverEnv } from '@/config/server-env';
import { clearSessionCookies, isTrustedMutation, REFRESH_COOKIE } from '@/lib/session';

export async function POST(request: NextRequest) {
  if (!isTrustedMutation(request)) return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (refreshToken) {
    // Revoke server-side; cookies are cleared even if the API is unreachable.
    await fetch(`${serverEnv.apiBaseUrl}/admin/auth/logout`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
    }).catch(() => undefined);
  }
  const response = new NextResponse(null, { status: 204 });
  clearSessionCookies(response);
  return response;
}
