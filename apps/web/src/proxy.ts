// Author: RAUSHAN KUMAR CHAUDHARY
import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';

const PUBLIC = ['/login', '/register', '/forgot-password', '/privacy', '/data-deletion', '/terms', '/help', '/contact'];

/**
 * Cheap cookie check for protected pages; the API validates the session on every
 * request. Never redirect *away* from /login on cookie presence alone — a stale
 * cookie would loop (login pages check the session with the API instead).
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = !!getSessionCookie(request);
  const isPublic = PUBLIC.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (!hasSession && !isPublic) {
    const url = new URL('/login', request.url);
    if (pathname !== '/') url.searchParams.set('next', pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|images|favicon.ico|icon.png|apple-icon.png).*)'],
};
