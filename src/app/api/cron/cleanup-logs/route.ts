import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'

// GET /api/cron/cleanup-logs - delete activity logs older than 60 days (Vercel Cron or platform admin)
export async function GET(req: NextRequest): Promise<NextResponse> {
  const cronSecret = process.env.CRON_SECRET
  const authHeader = req.headers.get('authorization')

  let authorized = false
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    authorized = true
  } else {
    const user = await getSessionUser()
    if (user && isPlatformAdmin(user)) {
      authorized = true
    }
  }

  if (!authorized) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const retentionDays = parseInt(process.env.ACTIVITY_LOG_RETENTION_DAYS || '60', 10)
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000)

  const result = await prisma.activityLog.deleteMany({
    where: { createdAt: { lt: cutoff } },
  })

  return NextResponse.json({
    ok: true,
    retentionDays,
    deletedCount: result.count,
    cutoff: cutoff.toISOString(),
  })
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  return GET(req)
}
