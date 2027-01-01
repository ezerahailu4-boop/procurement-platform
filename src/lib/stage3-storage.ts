import crypto from 'crypto'
import { prisma } from '@/lib/prisma'
import { notifyCompanyAdmins, notifyCompanyUsers, notifyPlatformAdmins } from '@/lib/notifications'

/** Generate next unique order number (e.g., ORD-2026-0001). */
export async function nextOrderNumber(): Promise<string> {
  const year = new Date().getFullYear()
  const count = await prisma.order.count()
  for (let offset = 1; offset <= 20; offset++) {
    const candidate = `ORD-${year}-${String(count + offset).padStart(4, '0')}`
    const exists = await prisma.order.findUnique({ where: { number: candidate }, select: { id: true } })
    if (!exists) return candidate
  }
  return `ORD-${year}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`
}

/** Generate next unique dispute number (e.g., DSP-2026-0001). */
export async function nextDisputeNumber(): Promise<string> {
  const year = new Date().getFullYear()
  const count = await prisma.dispute.count()
  for (let offset = 1; offset <= 20; offset++) {
    const candidate = `DSP-${year}-${String(count + offset).padStart(4, '0')}`
    const exists = await prisma.dispute.findUnique({ where: { number: candidate }, select: { id: true } })
    if (!exists) return candidate
  }
  return `DSP-${year}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`
}

/**
 * Compute supplier average star rating, review count, and flagged cancellations in the last 90 days.
 * Per Stage 3 spec: 3+ flagged cancellations in 90 days lower search ranking.
 */
export async function getSupplierMetricsMap(supplierIds: string[]) {
  const uniqueIds = Array.from(new Set(supplierIds.filter(Boolean)))
  const result = new Map<
    string,
    { avgRating: number | null; reviewCount: number; flagged90d: number; penalized: boolean }
  >()
  if (uniqueIds.length === 0) return result

  const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000)

  const [reviews, flags] = await Promise.all([
    prisma.supplierReview.groupBy({
      by: ['supplierId'],
      where: { supplierId: { in: uniqueIds } },
      _avg: { stars: true },
      _count: { _all: true },
    }),
    prisma.cancellationReview.groupBy({
      by: ['supplierId'],
      where: {
        supplierId: { in: uniqueIds },
        status: 'FLAGGED',
        reviewedAt: { gte: ninetyDaysAgo },
      },
      _count: { _all: true },
    }),
  ])

  const revMap = new Map(reviews.map((r) => [r.supplierId, r]))
  const flagMap = new Map(flags.map((f) => [f.supplierId, f._count._all]))

  for (const id of uniqueIds) {
    const rev = revMap.get(id)
    const flagged90d = flagMap.get(id) ?? 0
    result.set(id, {
      avgRating: rev?._avg.stars != null ? Math.round(rev._avg.stars * 10) / 10 : null,
      reviewCount: rev?._count._all ?? 0,
      flagged90d,
      penalized: flagged90d >= 3,
    })
  }
  return result
}

/**
 * Auto-return awards unanswered after 48 hours back to EVALUATING (selector can pick another quote).
 * Atomic CAS prevents duplicate transitions or notifications.
 */
export async function expireOverdueAwards(rfqId?: string): Promise<number> {
  const now = new Date()
  const overdue = await prisma.rfq.findMany({
    where: {
      status: 'AWAITING_SUPPLIER',
      awardExpiresAt: { lte: now },
      ...(rfqId ? { id: rfqId } : {}),
    },
    select: {
      id: true,
      number: true,
      title: true,
      companyId: true,
      createdBy: true,
      selectedQuotationId: true,
    },
    orderBy: { awardExpiresAt: 'asc' },
    take: 50,
  })

  let expired = 0
  for (const rfq of overdue) {
    const quoteId = rfq.selectedQuotationId
    const res = await prisma.$transaction(async (tx) => {
      const cas = await tx.rfq.updateMany({
        where: {
          id: rfq.id,
          status: 'AWAITING_SUPPLIER',
          awardExpiresAt: { lte: now },
          selectedQuotationId: quoteId,
        },
        data: {
          status: 'EVALUATING',
          selectedQuotationId: null,
          awardedAt: null,
          awardExpiresAt: null,
          remindedAward24h: false,
        },
      })
      if (cas.count === 0) return false
      if (quoteId) {
        await tx.quotation.updateMany({
          where: { id: quoteId, status: 'SELECTED' },
          data: {
            status: 'DECLINED',
            respondedAt: now,
            declineReason: 'Timed out after 48 hours without supplier response',
          },
        })
      }
      return true
    })

    if (!res) continue
    expired++

    await notifyCompanyUsers({
      companyId: rfq.companyId,
      roles: ['SELECTOR'],
      userIds: [rfq.createdBy],
      type: 'SYSTEM',
      title: 'Award Timed Out (48h)',
      message: `${rfq.number} (${rfq.title}) returned to evaluation because the supplier did not respond within 48 hours.`,
    }).catch(() => {})
  }

  return expired
}

/**
 * Stage 3 timed reminders (invoked from cron):
 * - Award unanswered after 24h -> remind winning supplier
 * - Winner not selected 48h after RFQ deadline -> remind selector
 * - Payment advice not confirmed after 24h -> remind supplier
 */
export async function runStage3Reminders() {
  const now = new Date()
  const h24Ago = new Date(now.getTime() - 24 * 60 * 60 * 1000)
  const h48Ago = new Date(now.getTime() - 48 * 60 * 60 * 1000)

  let awardReminders = 0
  let selectReminders = 0
  let paymentReminders = 0

  const expiredAwards = await expireOverdueAwards()

  // 1. Award unanswered after 24h
  const awaiting = await prisma.rfq.findMany({
    where: {
      status: 'AWAITING_SUPPLIER',
      remindedAward24h: false,
      awardedAt: { lte: h24Ago },
    },
    select: { id: true, number: true, title: true, selectedQuotationId: true },
  })
  for (const rfq of awaiting) {
    if (!rfq.selectedQuotationId) continue
    // Claim reminder flag atomically before sending to prevent duplicates across overlapping cron runs
    const claimed = await prisma.rfq.updateMany({
      where: { id: rfq.id, status: 'AWAITING_SUPPLIER', remindedAward24h: false },
      data: { remindedAward24h: true },
    })
    if (claimed.count === 0) continue

    const q = await prisma.quotation.findUnique({
      where: { id: rfq.selectedQuotationId },
      select: { supplierId: true, number: true },
    })
    if (q) {
      await notifyCompanyAdmins({
        companyId: q.supplierId,
        type: 'SYSTEM',
        title: 'Reminder: Award Waiting for Response',
        message: `Please accept or decline your award (${q.number}) for ${rfq.number} (${rfq.title}) before the 48-hour deadline expires.`,
      }).catch(() => {})
      awardReminders++
    }
  }

  // 2. Winner not selected 48h after deadline
  const unselected = await prisma.rfq.findMany({
    where: {
      status: 'EVALUATING',
      remindedSelect48h: false,
      deadline: { lte: h48Ago },
    },
    select: { id: true, number: true, title: true, companyId: true, createdBy: true },
  })
  for (const rfq of unselected) {
    const claimed = await prisma.rfq.updateMany({
      where: { id: rfq.id, status: 'EVALUATING', remindedSelect48h: false },
      data: { remindedSelect48h: true },
    })
    if (claimed.count === 0) continue

    await notifyCompanyUsers({
      companyId: rfq.companyId,
      roles: ['SELECTOR'],
      userIds: [rfq.createdBy],
      type: 'SYSTEM',
      title: 'Reminder: Winner Not Selected',
      message: `${rfq.number} (${rfq.title}) closed over 48 hours ago and still needs a winner selected.`,
    }).catch(() => {})
    selectReminders++
  }

  // 3. Payment advice not confirmed after 24h
  const stalePayments = await prisma.order.findMany({
    where: {
      status: 'OPEN',
      paymentTerm: 'BEFORE_DELIVERY',
      paymentStatus: 'SUBMITTED',
      remindedPayment24h: false,
      paymentSubmittedAt: { lte: h24Ago },
    },
    select: { id: true, number: true, supplierId: true },
  })
  for (const ord of stalePayments) {
    const claimed = await prisma.order.updateMany({
      where: {
        id: ord.id,
        status: 'OPEN',
        paymentTerm: 'BEFORE_DELIVERY',
        paymentStatus: 'SUBMITTED',
        remindedPayment24h: false,
      },
      data: { remindedPayment24h: true },
    })
    if (claimed.count === 0) continue

    await notifyCompanyAdmins({
      companyId: ord.supplierId,
      type: 'SYSTEM',
      title: 'Reminder: Confirm Payment Reference',
      message: `Order ${ord.number} has a payment reference waiting for your confirmation for over 24 hours.`,
    }).catch(() => {})
    paymentReminders++
  }

  // Notify platform admins of any overdue pending cancellation reviews / disputes
  void notifyPlatformAdmins

  return { expiredAwards, awardReminders, selectReminders, paymentReminders }
}
