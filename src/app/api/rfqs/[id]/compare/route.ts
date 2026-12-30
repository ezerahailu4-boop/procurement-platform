import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { isDeadlinePassed } from '@/lib/stage2-rules'
import { closeOverdueRfqs } from '@/lib/stage2-storage'
import { computeComparableTotal, hasPermission } from '@/lib/stage3-rules'
import { expireOverdueAwards, getSupplierMetricsMap } from '@/lib/stage3-storage'
import { linkBaselineSchema } from '@/lib/stage3-validations'

// GET /api/rfqs/[id]/compare — post-deadline quote comparison table
// Strictly sealed before deadline (403). Viewable by selector, purchaser, signer, company admin, or platform admin.
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { id } = await context.params
    await closeOverdueRfqs(id).catch(() => {})
    await expireOverdueAwards(id).catch(() => {})

    const rfq = await prisma.rfq.findUnique({
      where: { id },
      include: {
        company: { select: { id: true, name: true, tin: true, city: true } },
        category: { select: { id: true, name: true } },
        creator: { select: { id: true, fullName: true } },
        items: {
          include: {
            unit: { select: { id: true, name: true } },
            baselinePrice: { include: { unit: { select: { id: true, name: true } } } },
          },
        },
        signatures: {
          where: { decision: 'SIGNED' },
          select: { userId: true, signedAt: true, user: { select: { fullName: true, role: true } } },
        },
        recipients: { select: { supplierId: true, round: true } },
        orders: {
          select: { id: true, number: true, status: true, supplierId: true, total: true },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    })

    if (!rfq) return NextResponse.json({ error: 'RFQ not found' }, { status: 404 })

    const admin = isPlatformAdmin(user)
    const isOwner = rfq.companyId === user.companyId
    if (!isOwner && !admin) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const canView =
      admin ||
      hasPermission(user, 'SELECTOR') ||
      hasPermission(user, 'PURCHASER') ||
      hasPermission(user, 'SIGNER')
    if (!canView) {
      return NextResponse.json(
        { error: 'Only selectors, purchasers, signers, or admins can view quote comparisons.' },
        { status: 403 }
      )
    }

    const now = new Date()
    if (!isDeadlinePassed(rfq.deadline, now)) {
      return NextResponse.json(
        { error: 'Quotations are sealed until the RFQ deadline passes.' },
        { status: 403 }
      )
    }

    const rawQuotes = await prisma.quotation.findMany({
      where: {
        rfqId: rfq.id,
        round: rfq.round,
        status: { in: ['SUBMITTED', 'SELECTED', 'ACCEPTED', 'DECLINED', 'NOT_SELECTED'] },
      },
      include: {
        supplier: { select: { id: true, name: true, city: true, tin: true, status: true } },
        items: true,
      },
    })

    const metricsMap = await getSupplierMetricsMap(rawQuotes.map((q) => q.supplierId))

    const enriched = rawQuotes.map((q) => {
      const subtotal = Number(q.subtotal)
      const vatTotal = Number(q.vatTotal)
      const deliveryFee = Number(q.deliveryFee)
      const total = Number(q.total)
      const { comparable, comparableTotal } = computeComparableTotal({
        subtotal,
        vatTotal,
        deliveryNeeded: rfq.deliveryNeeded,
        deliveryType: q.deliveryType,
        deliveryFee,
      })
      const expired = q.validUntil.getTime() < now.getTime()
      const metrics = metricsMap.get(q.supplierId) || {
        avgRating: null,
        reviewCount: 0,
        flagged90d: 0,
        penalized: false,
      }
      return {
        id: q.id,
        number: q.number,
        status: q.status,
        supplierId: q.supplierId,
        supplier: q.supplier,
        rating: metrics.avgRating,
        reviewCount: metrics.reviewCount,
        flagged90d: metrics.flagged90d,
        penalized: metrics.penalized,
        subtotal,
        vatTotal,
        deliveryType: q.deliveryType,
        deliveryFee,
        total,
        comparable,
        comparableTotal,
        leadTimeDays: q.leadTimeDays,
        paymentTerm: q.paymentTerm,
        validUntil: q.validUntil.toISOString(),
        expired,
        notes: q.notes,
        submittedAt: q.submittedAt?.toISOString() || null,
        awardedAt: q.awardedAt?.toISOString() || null,
        respondedAt: q.respondedAt?.toISOString() || null,
        declineReason: q.declineReason,
        items: q.items.map((it) => ({
          rfqItemId: it.rfqItemId,
          unitPrice: Number(it.unitPrice),
          vatType: it.vatType,
          vatRate: Number(it.vatRate),
          lineTotal: Number(it.lineTotal),
        })),
      }
    })

    // Sort comparable quotes lowest comparableTotal first; separate "No delivery service"
    const comparableQuotes = enriched
      .filter((q) => q.comparable)
      .sort((a, b) => a.comparableTotal - b.comparableTotal)
    const noDeliveryQuotes = enriched
      .filter((q) => !q.comparable)
      .sort((a, b) => a.comparableTotal - b.comparableTotal)

    const validComparable = comparableQuotes.filter(
      (q) => !q.expired && q.status === 'SUBMITTED'
    )
    const lowestComparableTotal =
      validComparable.length > 0 ? validComparable[0].comparableTotal : null

    const baselines = await prisma.baselinePrice.findMany({
      where: { companyId: rfq.companyId },
      include: { unit: { select: { id: true, name: true } } },
      orderBy: { priceDate: 'desc' },
    })

    return NextResponse.json({
      rfq: {
        id: rfq.id,
        number: rfq.number,
        title: rfq.title,
        status: rfq.status,
        round: rfq.round,
        deliveryNeeded: rfq.deliveryNeeded,
        deliveryLocation: rfq.deliveryLocation,
        deadline: rfq.deadline.toISOString(),
        selectedQuotationId: rfq.selectedQuotationId,
        selectionReason: rfq.selectionReason,
        estimatedTransportCost:
          rfq.estimatedTransportCost != null ? Number(rfq.estimatedTransportCost) : null,
        sameSignerAndSelector: rfq.sameSignerAndSelector,
        awardedAt: rfq.awardedAt?.toISOString() || null,
        awardExpiresAt: rfq.awardExpiresAt?.toISOString() || null,
        company: rfq.company,
        category: rfq.category,
        creator: rfq.creator,
        invitedCount: rfq.recipients.filter((r) => r.round === rfq.round).length,
        signedByIds: rfq.signatures.map((s) => s.userId),
        order: rfq.orders[0]
          ? { ...rfq.orders[0], total: Number(rfq.orders[0].total) }
          : null,
        items: rfq.items.map((it) => ({
          id: it.id,
          description: it.description,
          quantity: Number(it.quantity),
          unit: it.unit,
          baselinePriceId: it.baselinePriceId,
          baselinePrice: it.baselinePrice
            ? {
                id: it.baselinePrice.id,
                item: it.baselinePrice.item,
                unitId: it.baselinePrice.unitId,
                unitName: it.baselinePrice.unit.name,
                unitPrice: Number(it.baselinePrice.unitPrice),
                vatType: it.baselinePrice.vatType,
                priceDate: it.baselinePrice.priceDate.toISOString(),
              }
            : null,
        })),
      },
      comparableQuotes,
      noDeliveryQuotes,
      lowestComparableTotal,
      totalQuotes: enriched.length,
      fewerThanThreeWarning:
        enriched.length < 3
          ? `Only ${enriched.length} quotation(s) received — fewer than 3 competitive quotes.`
          : null,
      canAward:
        !admin &&
        isOwner &&
        hasPermission(user, 'SELECTOR') &&
        rfq.status === 'EVALUATING',
      baselines: baselines.map((b) => ({
        id: b.id,
        item: b.item,
        unitId: b.unitId,
        unitName: b.unit.name,
        unitPrice: Number(b.unitPrice),
        vatType: b.vatType,
        priceDate: b.priceDate.toISOString(),
        usualDays: b.usualDays,
      })),
    })
  } catch (error) {
    console.error('Compare RFQ error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}

// PATCH /api/rfqs/[id]/compare — selector links an RFQ line to a baseline price (post-deadline)
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { id } = await context.params
    const body = await req.json()
    const { rfqItemId, baselinePriceId } = linkBaselineSchema.parse(body)

    const rfq = await prisma.rfq.findUnique({ where: { id } })
    if (!rfq) return NextResponse.json({ error: 'RFQ not found' }, { status: 404 })
    if (rfq.companyId !== user.companyId && !isPlatformAdmin(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    if (!hasPermission(user, 'SELECTOR') && !isPlatformAdmin(user)) {
      return NextResponse.json({ error: 'Only selectors can link baseline prices.' }, { status: 403 })
    }
    if (!isDeadlinePassed(rfq.deadline)) {
      return NextResponse.json(
        { error: 'Baseline items can only be linked after the RFQ deadline.' },
        { status: 400 }
      )
    }

    const rfqItem = await prisma.rfqItem.findFirst({ where: { id: rfqItemId, rfqId: id } })
    if (!rfqItem) return NextResponse.json({ error: 'RFQ item not found' }, { status: 404 })

    if (baselinePriceId) {
      const baseline = await prisma.baselinePrice.findFirst({
        where: { id: baselinePriceId, companyId: rfq.companyId },
      })
      if (!baseline) {
        return NextResponse.json({ error: 'Baseline item not found' }, { status: 404 })
      }
      if (baseline.unitId !== rfqItem.unitId) {
        return NextResponse.json(
          { error: 'Baseline unit must match the RFQ item unit.' },
          { status: 400 }
        )
      }
    }

    await prisma.rfqItem.update({
      where: { id: rfqItemId },
      data: { baselinePriceId: baselinePriceId || null },
    })

    return NextResponse.json({ message: 'Baseline link updated.' })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message || 'Validation error' }, { status: 400 })
    }
    console.error('Link baseline error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}
