import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

const COOKIE_NAME = process.env.COOKIE_NAME || 'pp_session'

const PUBLIC_EXACT_PATHS = new Set([
  '/',
  '/tma',
  '/terms',
  '/privacy',
  '/contact',
  '/robots.txt',
  '/sitemap.xml',
  '/opengraph-image',
  '/auth/login',
  '/auth/register',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/accept-invite',
  '/api/auth/register',
  '/api/auth/login',
  '/api/auth/admin-verify',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/auth/pin-reset',
  '/api/auth/telegram',
  '/api/companies/resubmit',
  '/api/users/accept-invite',
  '/api/telegram/webhook',
  '/api/categories',
  '/api/units',
  '/api/upload',
  '/api/cron/cleanup-logs',
  '/api/cron/stage2-deadlines',
  '/taf-mark.png',
  '/taf-logo.png',
  '/icon.png',
])

function base64UrlToUint8Array(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(str.length / 4) * 4, '=')
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

/** Lightweight HS256 JWT verification using Web Crypto (works in both Edge and Node runtimes) */
async function hasValidSessionJwt(token: string): Promise<boolean> {
  const secret = process.env.JWT_SECRET
  if (!secret) return false

  const parts = token.split('.')
  if (parts.length !== 3) return false

  try {
    const [headerB64, payloadB64, sigB64] = parts
    const encoder = new TextEncoder()
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    )

    const sigBytes = base64UrlToUint8Array(sigB64)
    const dataBytes = encoder.encode(`${headerB64}.${payloadB64}`)
    const validSig = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes.buffer as ArrayBuffer,
      dataBytes.buffer as ArrayBuffer
    )
    if (!validSig) return false

    const payloadJson = new TextDecoder().decode(base64UrlToUint8Array(payloadB64))
    const payload = JSON.parse(payloadJson) as { exp?: number; userId?: string }
    if (!payload.userId) return false
    if (typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now()) {
      return false
    }
    return true
  } catch {
    return false
  }
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl

  if (
    PUBLIC_EXACT_PATHS.has(pathname) ||
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api/telegram/webhook') ||
    pathname.startsWith('/uploads/') ||
    /\.(?:png|jpg|jpeg|svg|webp|ico|gif|woff2?)$/i.test(pathname)
  ) {
    return NextResponse.next()
  }

  // Allow public POST to /api/telegram (handler enforces bot secret header)
  if (pathname === '/api/telegram' && req.method === 'POST') {
    return NextResponse.next()
  }

  const sessionToken = req.cookies.get(COOKIE_NAME)?.value
  const isValid = sessionToken ? await hasValidSessionJwt(sessionToken) : false

  if (!isValid) {
    if (pathname.startsWith('/api')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    return NextResponse.redirect(new URL('/auth/login', req.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.png|.*\\.(?:png|jpg|jpeg|svg|webp|ico|gif|woff2?)$).*)'],
}
