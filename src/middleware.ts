import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  // Public paths
  const publicPaths = [
    '/api/auth/register',
    '/api/auth/login',
    '/api/auth/forgot-password',
    '/api/auth/reset-password',
    '/api/telegram/link',
    '/api/telegram/webhook',
    '/api/categories',
    '/auth/login',
    '/auth/register',
    '/auth/forgot-password',
    '/auth/reset-password',
    '/auth/accept-invite',
  ]

  if (publicPaths.includes(pathname) || pathname.startsWith('/_next') || pathname.startsWith('/api/telegram/webhook')) {
    return NextResponse.next()
  }

  // Check session cookie for protected routes
  const sessionCookie = req.cookies.get('pp_session')
  if (!sessionCookie) {
    if (pathname.startsWith('/api')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    return NextResponse.redirect(new URL('/auth/login', req.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
