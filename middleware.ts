import { NextResponse, type NextRequest } from 'next/server';

const PORTAL_URL = (process.env.NEXT_PUBLIC_PORTAL_URL || 'https://bhargava-portal.vercel.app').replace(/\/$/, '');

/**
 * The public website hosts ZERO logins, ZERO session cookies and ZERO student personal data.
 * Any legacy authenticated path is forwarded to Bhargava Portal on its separate domain.
 */
export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (pathname === '/login' || pathname === '/app' || pathname.startsWith('/app/') || pathname === '/crm' || pathname.startsWith('/crm/')) {
    return NextResponse.redirect(`${PORTAL_URL}${pathname}${search}`, 307);
  }
  return NextResponse.next();
}

export const config = { matcher: ['/login', '/crm', '/crm/:path*', '/app', '/app/:path*'] };
