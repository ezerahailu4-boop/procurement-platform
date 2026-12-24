import { NextRequest, NextResponse } from 'next/server'
import { getSessionUser, type SessionUser } from './auth'
import { prisma } from './prisma'

/** Middleware wrapper: enforces authentication and optional permissions */
export async function withAuth(
  req: NextRequest,
  handler: (user: SessionUser, req: NextRequest) => Promise<NextResponse>,
  requiredPermission?: string
): Promise<NextResponse> {
  const user = await getSessionUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (requiredPermission) {
    const { hasPermission } = await import('./auth')
    if (!hasPermission(user, requiredPermission)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
  }

  return handler(user, req)
}

/** Extract client IP from request */
export function getClientIP(req: NextRequest): string | undefined {
  const xff = req.headers.get('x-forwarded-for')
  if (xff) return xff.split(',')[0].trim()
  const xrip = req.headers.get('x-real-ip')
  if (xrip) return xrip
  return undefined
}

/** Activity log helper */
export async function logActivity({
  companyId,
  userId,
  action,
  entity,
  entityId,
  oldValue,
  newValue,
  channel,
  ipAddress,
}: {
  companyId?: string
  userId?: string
  action: string
  entity: string
  entityId?: string
  oldValue?: string
  newValue?: string
  channel: 'WEBSITE' | 'TELEGRAM' | 'API'
  ipAddress?: string
}): Promise<void> {
  await prisma.activityLog.create({
    data: {
      companyId,
      userId,
      action,
      entity,
      entityId,
      oldValue,
      newValue,
      channel,
      ipAddress,
    },
  })
}
