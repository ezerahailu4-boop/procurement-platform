import { NextRequest, NextResponse } from 'next/server'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { csvCell } from '@/lib/stage3-rules'

const DEFAULT_LIMIT = 100
const MAX_LIMIT = 500

// GET /api/activity-logs — immutable viewer with filters & CSV export
export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const rawLimit = parseInt(searchParams.get('limit') || String(DEFAULT_LIMIT), 10)
    const limit = Number.isFinite(rawLimit)
      ? Math.min(Math.max(rawLimit, 1), MAX_LIMIT)
      : DEFAULT_LIMIT

    const from = searchParams.get('from')?.trim() || ''
    const to = searchParams.get('to')?.trim() || ''
    const action = searchParams.get('action')?.trim() || ''
    const companyId = searchParams.get('companyId')?.trim() || ''
    const userId = searchParams.get('userId')?.trim() || ''
    const recordNumber = searchParams.get('recordNumber')?.trim() || ''
    const flaggedOnly = searchParams.get('flagged') === 'true'
    const format = searchParams.get('format') || 'json'

    const admin = isPlatformAdmin(user)
    const where: Record<string, unknown> = admin ? {} : { companyId: user.companyId }

    if (admin && companyId && companyId !== 'ALL') where.companyId = companyId
    if (userId && userId !== 'ALL') where.userId = userId
    if (action && action !== 'ALL') where.action = { contains: action, mode: 'insensitive' }
    if (flaggedOnly) where.flagged = true
    if (recordNumber) {
      where.OR = [
        { recordNumber: { contains: recordNumber, mode: 'insensitive' } },
        { entityId: { contains: recordNumber, mode: 'insensitive' } },
        { newValue: { contains: recordNumber, mode: 'insensitive' } },
      ]
    }
    if (from || to) {
      const range: Record<string, Date> = {}
      if (from) range.gte = new Date(`${from}T00:00:00.000Z`)
      if (to) range.lte = new Date(`${to}T23:59:59.999Z`)
      where.createdAt = range
    }

    const logs = await prisma.activityLog.findMany({
      where,
      include: {
        user: { select: { fullName: true, email: true } },
        company: { select: { name: true, type: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    })

    if (format === 'csv') {
      const rows = [
        ['Date', 'Company', 'User', 'Action', 'Entity', 'Record', 'Flagged', 'Old Value', 'New Value', 'Channel', 'IP'],
        ...logs.map((l) => [
          l.createdAt.toISOString(),
          l.company?.name || '',
          l.user?.fullName || l.user?.email || '',
          l.action,
          l.entity,
          l.recordNumber || l.entityId || '',
          l.flagged ? 'YES' : 'NO',
          l.oldValue || '',
          l.newValue || '',
          l.channel,
          l.ipAddress || '',
        ]),
      ]
      const csv = rows.map((r) => r.map(csvCell).join(',')).join('\n')
      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="taf-activity-logs.csv"',
        },
      })
    }

    return NextResponse.json(logs)
  } catch (error) {
    if ((error as { digest?: string })?.digest === 'HANGING_PROMISE_REJECTION') {
      throw error
    }
    console.error('Activity logs error:', error)
    return NextResponse.json(
      { error: 'Something went wrong. Try again.' },
      { status: 500 }
    )
  }
}
