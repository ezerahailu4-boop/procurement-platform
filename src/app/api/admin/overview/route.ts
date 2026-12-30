import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'

// GET /api/admin/overview — Stage 3 Admin Home KPIs
export async function GET(): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!isPlatformAdmin(user)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const now = new Date()
    const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)

    const [
      pendingCompanies,
      pendingCancellations,
      openDisputes,
      expiringLicences,
      failedTelegram,
      openRfqs,
      openOrders,
    ] = await Promise.all([
      prisma.company.count({ where: { status: 'PENDING' } }),
      prisma.cancellationReview.count({ where: { status: 'PENDING' } }),
      prisma.dispute.count({ where: { status: { in: ['OPEN', 'IN_DISCUSSION'] } } }),
      prisma.company.count({
        where: {
          status: 'ACTIVE',
          tradeLicenceExpiry: { gt: now, lte: in30Days },
        },
      }),
      prisma.notification.count({ where: { telegramStatus: 'FAILED' } }),
      prisma.rfq.count({ where: { status: 'OPEN' } }),
      prisma.order.count({ where: { status: 'OPEN' } }),
    ])

    return NextResponse.json({
      pendingCompanies,
      pendingCancellations,
      openDisputes,
      expiringLicences,
      failedTelegram,
      openRfqs,
      openOrders,
    })
  } catch (error) {
    if ((error as { digest?: string })?.digest === 'HANGING_PROMISE_REJECTION') throw error
    console.error('Admin overview error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}
