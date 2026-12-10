import { NextResponse, type NextRequest } from 'next/server';
import { serverEnv } from '@/config/server-env';
import { ACCESS_COOKIE } from '@/lib/session';

/** Current admin (role + permissions), read fresh from the API. 401 → the client refreshes once. */
export async function GET(request: NextRequest) {
  const token = request.cookies.get(ACCESS_COOKIE)?.value;
  if (!token) return NextResponse.json({ message: 'Session expired' }, { status: 401 });
  try {
    const upstream = await fetch(`${serverEnv.apiBaseUrl}/admin/auth/me`, {
      headers: { authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    const data = await upstream.json().catch(() => ({}));
    return NextResponse.json(data, { status: upstream.status, headers: { 'cache-control': 'no-store' } });
  } catch {
    return NextResponse.json({ message: 'The API is unreachable' }, { status: 502 });
  }
}
