import { NextResponse, type NextRequest } from 'next/server';
import { serverEnv } from '@/config/server-env';
import { ACCESS_COOKIE, forwardedHeaders, isTrustedMutation } from '@/lib/session';

/**
 * Same-origin proxy to the admin API: /api/backend/<path> → {API}/admin/<path>.
 * Only admin routes are reachable, the access token is attached from the
 * httpOnly cookie, and the API remains the sole authority for permissions.
 */
const SAFE_SEGMENT = /^[A-Za-z0-9._~-]+$/;

async function forward(request: NextRequest, ctx: RouteContext<'/api/backend/[...path]'>) {
  const { path } = await ctx.params;
  if (!path.length || path.some((segment) => !SAFE_SEGMENT.test(segment) || segment === '..' || segment === '.')) {
    return NextResponse.json({ message: 'Not found' }, { status: 404 });
  }
  if (request.method !== 'GET' && !isTrustedMutation(request)) {
    return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  }
  const token = request.cookies.get(ACCESS_COOKIE)?.value;
  if (!token) return NextResponse.json({ message: 'Session expired' }, { status: 401 });

  const url = `${serverEnv.apiBaseUrl}/admin/${path.join('/')}${request.nextUrl.search}`;
  const headers: Record<string, string> = { authorization: `Bearer ${token}`, ...forwardedHeaders(request) };
  const contentType = request.headers.get('content-type');
  if (contentType) headers['content-type'] = contentType;

  let upstream: Response;
  try {
    upstream = await fetch(url, {
      method: request.method,
      headers,
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.arrayBuffer(),
      cache: 'no-store',
    });
  } catch {
    return NextResponse.json({ message: 'The API is unreachable. Check your connection and try again.' }, { status: 502 });
  }

  const responseHeaders = new Headers();
  const upstreamType = upstream.headers.get('content-type');
  if (upstreamType) responseHeaders.set('content-type', upstreamType);
  responseHeaders.set('cache-control', 'no-store');
  return new NextResponse(upstream.status === 204 ? null : upstream.body, { status: upstream.status, headers: responseHeaders });
}

export const GET = forward;
export const POST = forward;
export const PATCH = forward;
export const DELETE = forward;
