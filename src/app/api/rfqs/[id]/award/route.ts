import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { verifyPin, isLocked } from '@/lib/auth'
import { logActivity, getClientIP, withAuth } from '@/lib/security'
import { findEligibleSuppliers } from '@/lib/stage2-storage'
import { computeComparableTotal, hasPermission } from '@/lib/stage3-rules'
import { awardNewRoundSchema, awardSelectSchema } from '@/lib/stage3-validations'
import { notifyCompanyAdmins } from '@/lib/notifications'

const MAX_PIN_ATTEMPTS = 5
const LOCK_MINUTES = 15
const AWARD_TTL_HOURS = 48

// POST /api/rfqs/[id]/award — Selector awards winning quotation with PIN
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  return withAuth(req, async (sessionUser, req) => {
    try {
      const { id } = await context.params
      const body = await req.json()
      const data = awardSelectSchema.parse(body)
      const ipAddress = getClientIP(req)

      const user = await prisma.user.findUnique({
        where: { id: sessionUser.id },
        include: { company: true },
      })
      if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

      // Only selector of buyer company awards (no platform admin bypass)
      if (
        !hasPermission(
          { role: user.role, permissions: sessionUser.permissions },
          'SELECTOR'
        )
      ) {
        return NextResponse.json({ error: 'Only selectors can award quotations.' }, { status: 403 })
      }
      if (user.company.status === 'SUSPENDED') {
        return NextResponse.json(
          { error: 'Your company is suspended and cannot start new awards.' },
          { status: 403 }
        )
      }

      const rfq = await prisma.rfq.findUnique({
        where: { id },
        include: {
          signatures: { where: { decision: 'SIGNED' }, select: { userId: true } },
        },
      })
      if (!rfq) return NextResponse.json({ error: 'RFQ not found' }, { status: 404 })
      if (rfq.companyId !== user.companyId) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      }
      if (rfq.status === 'AWAITING_SUPPLIER' || rfq.status === 'AWARDED') {
        if (
          rfq.status === 'AWAITING_SUPPLIER' &&
          rfq.awardExpiresAt &&
          rfq.awardExpiresAt.getTime() <= Date.now()
        ) {
          return NextResponse.json(
            { error: 'The previous award has expired and is awaiting reset. Please try again in a moment.' },
            { status: 409 }
          )
        }
        return NextResponse.json({ error: 'A winner is already selected' }, { status: 409 })
      }
      if (rfq.status !== 'EVALUATING') {
        return NextResponse.json(
          { error: `Cannot select a winner while RFQ is ${rfq.status}.` },
          { status: 400 }
        )
      }

      // Check PIN + lockout
      if (isLocked(user.pinLockedUntil)) {
        return NextResponse.json(
          { error: 'Awarding is locked for 15 minutes due to 5 wrong PIN attempts.' },
          { status: 423 }
        )
      }
      if (!user.pinHash) {
        return NextResponse.json(
          { error: 'Set a 6-digit PIN in Settings before selecting a winner.' },
          { status: 400 }
        )
      }
      const okPin = await verifyPin(data.pin, user.pinHash)
      if (!okPin) {
        const nextAttempts = user.pinFailedAttempts + 1
        const lockedUntil =
          nextAttempts >= MAX_PIN_ATTEMPTS
            ? new Date(Date.now() + LOCK_MINUTES * 60 * 1000)
            : null
        await prisma.user.update({
          where: { id: user.id },
          data: { pinFailedAttempts: nextAttempts, pinLockedUntil: lockedUntil },
        })
        return NextResponse.json(
          {
            error: lockedUntil
              ? 'Wrong PIN. 5 wrong attempts — locked for 15 minutes.'
              : `Wrong PIN. ${MAX_PIN_ATTEMPTS - nextAttempts} attempt(s) remaining.`,
          },
          { status: lockedUntil ? 423 : 401 }
        )
      }
      if (user.pinFailedAttempts > 0 || user.pinLockedUntil) {
        await prisma.user.update({
          where: { id: user.id },
          data: { pinFailedAttempts: 0, pinLockedUntil: null },
        })
      }

      const quote = await prisma.quotation.findFirst({
        where: { id: data.quotationId, rfqId: rfq.id, round: rfq.round },
        include: { supplier: true },
      })
      if (!quote || quote.status !== 'SUBMITTED') {
        return NextResponse.json(
          { error: 'Selected quotation is not available for award.' },
          { status: 400 }
        )
      }
      if (quote.validUntil.getTime() < Date.now()) {
        return NextResponse.json({ error: 'This quote has expired' }, { status: 400 })
      }
      if (quote.supplier.status === 'SUSPENDED') {
        return NextResponse.json(
          { error: 'This supplier is currently suspended and cannot receive new awards.' },
          { status: 400 }
        )
      }

      // Check estimated transport cost if delivery is needed & winner offers NOT_OFFERED
      if (rfq.deliveryNeeded && quote.deliveryType === 'NOT_OFFERED') {
        if (data.estimatedTransportCost == null || data.estimatedTransportCost < 0) {
          return NextResponse.json(
            { error: 'Estimated transport cost is required when delivery is needed and the winner offers none.' },
            { status: 400 }
          )
        }
      }

      // Compute lowest comparable total among valid submitted comparable quotes
      const allValid = await prisma.quotation.findMany({
        where: {
          rfqId: rfq.id,
          round: rfq.round,
          status: 'SUBMITTED',
          validUntil: { gte: new Date() },
        },
        select: {
          id: true,
          subtotal: true,
          vatTotal: true,
          deliveryType: true,
          deliveryFee: true,
        },
      })
      const compValues = allValid
        .map((q) => ({
          id: q.id,
          ...computeComparableTotal({
            subtotal: Number(q.subtotal),
            vatTotal: Number(q.vatTotal),
            deliveryNeeded: rfq.deliveryNeeded,
            deliveryType: q.deliveryType,
            deliveryFee: Number(q.deliveryFee),
          }),
        }))
        .filter((x) => x.comparable)
      const lowestTotal =
        compValues.length > 0 ? Math.min(...compValues.map((x) => x.comparableTotal)) : null
      const chosenComp = computeComparableTotal({
        subtotal: Number(quote.subtotal),
        vatTotal: Number(quote.vatTotal),
        deliveryNeeded: rfq.deliveryNeeded,
        deliveryType: quote.deliveryType,
        deliveryFee: Number(quote.deliveryFee),
      })
      const aboveLowest =
        lowestTotal !== null &&
        (!chosenComp.comparable || chosenComp.comparableTotal > lowestTotal + 0.005)
      if (aboveLowest && (!data.reason || data.reason.trim().length < 10)) {
        return NextResponse.json(
          { error: 'A reason (10–500 characters) is required when not choosing the lowest comparable total.' },
          { status: 400 }
        )
      }

      // Spec: When one person signs AND selects, flag it (do NOT block it!)
      const sameSignerAndSelector = rfq.signatures.some((s) => s.userId === user.id)
      const now = new Date()
      const awardExpiresAt = new Date(now.getTime() + AWARD_TTL_HOURS * 60 * 60 * 1000)

      const updated = await prisma.$transaction(async (tx) => {
        const cas = await tx.rfq.updateMany({
          where: { id: rfq.id, status: 'EVALUATING' },
          data: {
            status: 'AWAITING_SUPPLIER',
            selectedQuotationId: quote.id,
            selectedBy: user.id,
            selectionReason: data.reason?.trim() || null,
            estimatedTransportCost:
              rfq.deliveryNeeded && quote.deliveryType === 'NOT_OFFERED'
                ? data.estimatedTransportCost ?? 0
                : null,
            sameSignerAndSelector,
            awardedAt: now,
            awardExpiresAt,
            remindedAward24h: false,
          },
        })
        if (cas.count === 0) return null

        await tx.quotation.update({
          where: { id: quote.id },
          data: { status: 'SELECTED', awardedAt: now },
        })
        return true
      })

      if (!updated) {
        return NextResponse.json({ error: 'A winner is already selected' }, { status: 409 })
      }

      await logActivity({
        companyId: rfq.companyId,
        userId: user.id,
        action: sameSignerAndSelector ? 'RFQ_AWARDED_SAME_SIGNER_SELECTOR' : 'RFQ_AWARDED',
        entity: 'Rfq',
        entityId: rfq.id,
        oldValue: 'EVALUATING',
        newValue: `AWAITING_SUPPLIER (${quote.number} — ${quote.supplier.name})${
          data.reason ? ` | Reason: ${data.reason.trim()}` : ''
        }`,
        channel: 'WEBSITE',
        ipAddress,
      })
      if (sameSignerAndSelector || aboveLowest) {
        await prisma.activityLog
          .updateMany({
            where: { entityId: rfq.id, action: { startsWith: 'RFQ_AWARDED' } },
            data: { flagged: true, recordNumber: rfq.number },
          })
          .catch(() => {})
      }

      await notifyCompanyAdmins({
        companyId: quote.supplierId,
        type: 'SYSTEM',
        title: 'You Won an Award — Response Needed',
        message: `Your quotation ${quote.number} was selected for ${rfq.number} (${rfq.title}). Please accept or decline within 48 hours.`,
      })

      return NextResponse.json({
        message: `Award sent to ${quote.supplier.name}. They have 48 hours to accept or decline.`,
        awardExpiresAt: awardExpiresAt.toISOString(),
        sameSignerAndSelector,
      })
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json({ error: error.issues[0]?.message || 'Validation error' }, { status: 400 })
      }
      console.error('Award RFQ error:', error)
      return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
    }
  })
}

// PUT /api/rfqs/[id]/award — Request new quotes (opens new round & invites category again)
export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  return withAuth(req, async (sessionUser, req) => {
    try {
      const { id } = await context.params
      const body = await req.json()
      const { deadline } = awardNewRoundSchema.parse(body)

      const rfq = await prisma.rfq.findUnique({ where: { id } })
      if (!rfq) return NextResponse.json({ error: 'RFQ not found' }, { status: 404 })
      if (rfq.companyId !== sessionUser.companyId) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      }
      if (!hasPermission(sessionUser, 'SELECTOR')) {
        return NextResponse.json({ error: 'Only selectors can request new quotes.' }, { status: 403 })
      }
      if (rfq.status !== 'EVALUATING' && rfq.status !== 'NO_QUOTES') {
        return NextResponse.json(
          { error: `Cannot start a new round while RFQ is ${rfq.status}.` },
          { status: 400 }
        )
      }

      const newDeadline = new Date(deadline)
      if (Number.isNaN(newDeadline.getTime()) || newDeadline.getTime() <= Date.now()) {
        return NextResponse.json({ error: 'New deadline must be in the future.' }, { status: 400 })
      }

      const nextRound = rfq.round + 1
      const eligible = await findEligibleSuppliers(rfq.categoryId)

      await prisma.$transaction(async (tx) => {
        await tx.rfq.update({
          where: { id: rfq.id },
          data: {
            round: nextRound,
            status: 'OPEN',
            deadline: newDeadline,
            selectedQuotationId: null,
            awardedAt: null,
            awardExpiresAt: null,
            remindedAward24h: false,
            remindedSelect48h: false,
          },
        })
        for (const sup of eligible) {
          await tx.rfqRecipient.upsert({
            where: {
              rfqId_supplierId_round: {
                rfqId: rfq.id,
                supplierId: sup.id,
                round: nextRound,
              },
            },
            create: {
              rfqId: rfq.id,
              supplierId: sup.id,
              round: nextRound,
              notifiedAt: new Date(),
            },
            update: { notifiedAt: new Date() },
          })
        }
      })

      for (const sup of eligible) {
        await notifyCompanyAdmins({
          companyId: sup.id,
          type: 'SYSTEM',
          title: `New Quote Round (Round ${nextRound})`,
          message: `${rfq.number} (${rfq.title}) is open for Round ${nextRound} quotations until ${newDeadline.toISOString().slice(0, 16).replace('T', ' ')} UTC.`,
        })
      }

      await logActivity({
        companyId: rfq.companyId,
        userId: sessionUser.id,
        action: 'RFQ_NEW_ROUND_OPENED',
        entity: 'Rfq',
        entityId: rfq.id,
        oldValue: `Round ${rfq.round}`,
        newValue: `Round ${nextRound}`,
        channel: 'WEBSITE',
        ipAddress: getClientIP(req),
      })

      return NextResponse.json({
        message: `Round ${nextRound} opened and ${eligible.length} supplier(s) invited.`,
        round: nextRound,
        invitedCount: eligible.length,
      })
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json({ error: error.issues[0]?.message || 'Validation error' }, { status: 400 })
      }
      console.error('New round error:', error)
      return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
    }
  })
}
