import { NextResponse } from 'next/server'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { getSupplierMetricsMap } from '@/lib/stage3-storage'

export async function GET(): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const admin = isPlatformAdmin(user)
    const now = new Date()

    const [company, users, activityCount] = await Promise.all([
      prisma.company.findUnique({
        where: { id: user.companyId },
        select: { id: true, name: true, status: true, type: true, createdAt: true },
      }),
      prisma.user.findMany({
        where: admin ? {} : { companyId: user.companyId },
        select: { id: true, status: true, telegramLinked: true },
      }),
      prisma.activityLog.count({
        where: admin ? {} : { companyId: user.companyId },
      }),
    ])

    const activeUsers = users.filter((u) => u.status === 'ACTIVE').length
    const telegramLinked = users.filter((u) => u.telegramLinked).length

    let stage3: Record<string, unknown> = {}

    if (company?.type === 'SUPPLIER') {
      const [
        invitedOpen,
        submittedQuotes,
        awardsWaiting,
        ordersToDeliver,
        paymentsToConfirm,
        expiredPrices,
        metricsMap,
      ] = await Promise.all([
        prisma.rfqRecipient.findMany({
          where: { supplierId: user.companyId, rfq: { status: 'OPEN', deadline: { gt: now } } },
          select: { rfqId: true, round: true },
        }),
        prisma.quotation.findMany({
          where: { supplierId: user.companyId, status: { in: ['SUBMITTED', 'SELECTED', 'ACCEPTED'] } },
          select: { rfqId: true, round: true },
        }),
        prisma.quotation.count({
          where: { supplierId: user.companyId, status: 'SELECTED', rfq: { status: 'AWAITING_SUPPLIER' } },
        }),
        prisma.order.count({
          where: { supplierId: user.companyId, status: 'OPEN', deliveryStatus: { not: 'DELIVERED' } },
        }),
        prisma.order.count({
          where: {
            supplierId: user.companyId,
            status: 'OPEN',
            paymentTerm: 'BEFORE_DELIVERY',
            paymentStatus: 'SUBMITTED',
          },
        }),
        prisma.product.count({
          where: { companyId: user.companyId, validUntil: { lt: now } },
        }),
        getSupplierMetricsMap([user.companyId]),
      ])

      const quotedKeys = new Set(submittedQuotes.map((q) => `${q.rfqId}:${q.round}`))
      const newRfqs = invitedOpen.filter((r) => !quotedKeys.has(`${r.rfqId}:${r.round}`)).length
      const m = metricsMap.get(user.companyId)

      stage3 = {
        kind: 'SUPPLIER',
        newRfqs,
        awardsWaiting,
        ordersToDeliver,
        paymentsToConfirm,
        expiredPrices,
        avgRating: m?.avgRating ?? null,
        reviewCount: m?.reviewCount ?? 0,
        flagged90d: m?.flagged90d ?? 0,
      }
    } else {
      const rfqScope = admin ? {} : { companyId: user.companyId }
      const orderScope = admin ? {} : { buyerId: user.companyId }
      const [
        waitingToSign,
        waitingToAward,
        openRfqs,
        nextOpenRfq,
        ordersOpen,
        ordersClosed,
        ordersCancelled,
        lateOrders,
        missingPaymentRef,
      ] = await Promise.all([
        prisma.rfq.count({ where: { ...rfqScope, status: 'WAITING_SIGNATURE' } }),
        prisma.rfq.count({ where: { ...rfqScope, status: 'EVALUATING' } }),
        prisma.rfq.count({ where: { ...rfqScope, status: 'OPEN', deadline: { gt: now } } }),
        prisma.rfq.findFirst({
          where: { ...rfqScope, status: 'OPEN', deadline: { gt: now } },
          orderBy: { deadline: 'asc' },
          select: { number: true, deadline: true },
        }),
        prisma.order.count({ where: { ...orderScope, status: 'OPEN' } }),
        prisma.order.count({ where: { ...orderScope, status: 'CLOSED' } }),
        prisma.order.count({ where: { ...orderScope, status: 'CANCELLED' } }),
        prisma.order.count({
          where: {
            ...orderScope,
            status: 'OPEN',
            deliveryStatus: { not: 'DELIVERED' },
            expectedDeliveryDate: { lt: now },
          },
        }),
        // Per Stage 3 spec p.3: missing payment advice for advance (BEFORE_DELIVERY) orders ONLY
        prisma.order.count({
          where: {
            ...orderScope,
            status: 'OPEN',
            paymentTerm: 'BEFORE_DELIVERY',
            paymentStatus: { in: ['UNPAID', 'NOT_FOUND'] },
          },
        }),
      ])

      stage3 = {
        kind: 'BUYER',
        waitingToSign,
        waitingToAward,
        openRfqs,
        nextDeadline: nextOpenRfq?.deadline.toISOString() || null,
        nextRfqNumber: nextOpenRfq?.number || null,
        ordersOpen,
        ordersClosed,
        ordersCancelled,
        lateOrders,
        missingPaymentRef,
      }
    }

    return NextResponse.json({
      company,
      stats: {
        totalUsers: users.length,
        activeUsers,
        telegramLinked,
        recentActivity: activityCount,
      },
      stage3,
    })
  } catch (error) {
    if ((error as { digest?: string })?.digest === 'HANGING_PROMISE_REJECTION') {
      throw error
    }
    console.error('Dashboard stats error:', error)
    return NextResponse.json(
      { error: 'Something went wrong. Try again.' },
      { status: 500 }
    )
  }
}
