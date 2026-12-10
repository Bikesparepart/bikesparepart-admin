import { NextResponse, type NextRequest } from 'next/server';

/**
 * Optimistic route guard: pages need the session marker cookie, otherwise
 * the admin is sent to /login. This is only a UX shortcut; every API call is
 * authorised by the backend, which is the real security boundary.
 */
const MARKER_COOKIE = 'bsp_admin_s';

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasSession = request.cookies.has(MARKER_COOKIE);

  if (pathname === '/login') {
    return hasSession ? NextResponse.redirect(new URL('/', request.url)) : NextResponse.next();
  }
  if (!hasSession) {
    const url = new URL('/login', request.url);
    if (pathname !== '/') url.searchParams.set('next', pathname + search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  // Everything except API routes, Next internals and static files.
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)'],
};
