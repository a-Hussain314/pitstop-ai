import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, isValidSession } from '@/server/session';

// Runs before every page request (Next.js 16 "proxy", formerly middleware).
// Only an optimistic check for the pages: redirect to /login without a valid cookie.
// The real protection is in tRPC (protectedProcedure), where the data is.
export function proxy(request: NextRequest) {
  const loggedIn = isValidSession(request.cookies.get(SESSION_COOKIE)?.value);
  const { pathname } = request.nextUrl;
  const onLoginPage = pathname === '/login';

  // The customer pages are public: the landing page and the chat (calls go to the phone agent)
  if (pathname === '/' || pathname === '/chat') return NextResponse.next();

  if (!loggedIn && !onLoginPage) return NextResponse.redirect(new URL('/login', request.url));
  if (loggedIn && onLoginPage) return NextResponse.redirect(new URL('/dashboard', request.url));
  return NextResponse.next();
}

// Pages only: skip the API (protected by tRPC itself), Next.js internals and static files
export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)'],
};
