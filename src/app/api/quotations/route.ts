import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin, verifyPin, isLocked } from '@/lib/auth'
import { logActivity, getClientIP, withAuth } from '@/lib/security'
import { quotationSaveSchema } from '@/lib/stage2-validations'
import {
  computeQuotationTotals,
  isDeadlinePassed,
  isLicenceExpired,
  type DeliveryType,
  type VatType,
} from '@/lib/stage2-rules'
import { getPlatformVatRate, nextQuotationNumber, snapshotStoredImage, closeOverdueRfqs } from '@/lib/stage2-storage'
import { notifyCompanyAdmins } from '@/lib/notifications'

const MAX_PIN_ATTEMPTS = 5
const LOCK_MINUTES = 15

// GET /api/quotations
// - Suppliers see their own quotations.
// - Buyers & Platform Admin: STRICTLY SEALED before RFQ deadline (returns 0 rows for still-open RFQs)!
export async function GET(): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const company = await prisma.company.findUnique({
      where: { id: user.companyId },
      select: { id: true, type: true },
    })

    if (company?.type === 'SUPPLIER') {
      const quotes = await prisma.quotation.findMany({
        where: { supplierId: user.companyId },
        include: {
          rfq: {
            select: {
              id: true,
              number: true,
              title: true,
              status: true,
              deadline: true,
              deliveryNeeded: true,
              company: { select: { name: true } },
            },
          },
          items: true,
        },
        orderBy: { updatedAt: 'desc' },
        take: 150,
      })

      return NextResponse.json(
        quotes.map((q) => ({
          id: q.id,
          number: q.number,
          status: q.status,
          round: q.round,
          currency: q.currency,
          subtotal: Number(q.subtotal),
          vatTotal: Number(q.vatTotal),
          deliveryType: q.deliveryType,
          deliveryFee: Number(q.deliveryFee),
          total: Number(q.total),
          leadTimeDays: q.leadTimeDays,
          paymentTerm: q.paymentTerm,
          validUntil: q.validUntil.toISOString(),
          notes: q.notes,
          submittedAt: q.submittedAt?.toISOString() || null,
          rfq: {
            ...q.rfq,
            deadline: q.rfq.deadline.toISOString(),
            deadlinePassed: isDeadlinePassed(q.rfq.deadline),
          },
          itemsCount: q.items.length,
        }))
      )
    }

    // Buyer / Platform Admin: NEVER return quotation prices before deadline!
    // Return only post-deadline RFQs' submitted quotation counts (full comparison is Stage 3).
    const now = new Date()
    const rfqs = await prisma.rfq.findMany({
      where: isPlatformAdmin(user)
        ? { deadline: { lte: now } }
        : { companyId: user.companyId, deadline: { lte: now } },
      select: {
        id: true,
        number: true,
        title: true,
        status: true,
        deadline: true,
        _count: {
          select: {
            quotations: {
              where: { status: { in: ['SUBMITTED', 'SELECTED', 'ACCEPTED', 'DECLINED', 'NOT_SELECTED'] } },
            },
          },
        },
      },
      orderBy: { deadline: 'desc' },
      take: 100,
    })

    return NextResponse.json({
      sealedNotice:
        'Quotations are strictly sealed until each RFQ deadline passes. Open any closed RFQ to compare submitted quotations and award the winner.',
      postDeadlineSummary: rfqs.map((r) => ({
        rfqId: r.id,
        number: r.number,
        title: r.title,
        status: r.status,
        deadline: r.deadline.toISOString(),
        submittedQuotes: r._count.quotations,
      })),
    })
  } catch (error) {
    console.error('List quotations error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}

// POST /api/quotations — supplier saves draft, submits with PIN (adds sig + stamp), or withdraws BEFORE deadline
export async function POST(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (sessionUser, req) => {
    try {
      const body = await req.json()
      const data = quotationSaveSchema.parse(body)
      const ipAddress = getClientIP(req)

      const user = await prisma.user.findUnique({
        where: { id: sessionUser.id },
        include: { company: { include: { supplierProfile: true } } },
      })
      if (!user || user.company.type !== 'SUPPLIER') {
        return NextResponse.json({ error: 'Only supplier companies can submit quotations.' }, { status: 403 })
      }
      if (user.role === 'VIEWER') {
        return NextResponse.json({ error: 'View-only users cannot submit or modify quotations.' }, { status: 403 })
      }
      if (user.company.status !== 'ACTIVE') {
        return NextResponse.json({ error: 'Your company must be Active to submit quotations.' }, { status: 403 })
      }
      if (isLicenceExpired(user.company.tradeLicenceExpiry)) {
        return NextResponse.json(
          { error: 'Your trade licence has expired. Renew it before submitting quotations.' },
          { status: 403 }
        )
      }

      const rfq = await prisma.rfq.findUnique({
        where: { id: data.rfqId },
        include: { items: true, recipients: true },
      })
      if (!rfq) return NextResponse.json({ error: 'RFQ not found' }, { status: 404 })

      const isInvited = rfq.recipients.some((r) => r.supplierId === user.companyId && r.round === rfq.round)
      if (!isInvited) {
        return NextResponse.json({ error: 'Your company is not invited to quote this RFQ.' }, { status: 403 })
      }

      if (rfq.status !== 'OPEN') {
        return NextResponse.json({ error: `RFQ is ${rfq.status}, not accepting quotations.` }, { status: 400 })
      }

      if (isDeadlinePassed(rfq.deadline)) {
        await closeOverdueRfqs(rfq.id).catch(() => {})
        return NextResponse.json(
          { error: 'The RFQ deadline has passed. Late submissions, edits, and withdrawals are refused.' },
          { status: 400 }
        )
      }

      const existing = await prisma.quotation.findUnique({
        where: {
          rfqId_supplierId_round: {
            rfqId: rfq.id,
            supplierId: user.companyId,
            round: rfq.round,
          },
        },
      })

      // Rule 5: A withdrawn quotation is final; a submitted quotation cannot return to draft.
      if (existing?.status === 'WITHDRAWN') {
        return NextResponse.json(
          { error: 'A withdrawn quotation is final and cannot be edited, resubmitted, or withdrawn again.' },
          { status: 400 }
        )
      }

      if (data.action === 'DRAFT' && existing?.status === 'SUBMITTED') {
        return NextResponse.json(
          { error: 'A submitted quotation cannot return to draft. Edit and re-sign with your PIN, or withdraw before the deadline.' },
          { status: 400 }
        )
      }

      if (data.action === 'WITHDRAW') {
        if (!existing || existing.status !== 'SUBMITTED') {
          return NextResponse.json({ error: 'No submitted quotation to withdraw.' }, { status: 400 })
        }
        await prisma.quotation.update({
          where: { id: existing.id },
          data: { status: 'WITHDRAWN' },
        })
        await logActivity({
          companyId: user.companyId,
          userId: user.id,
          action: 'QUOTATION_WITHDRAWN',
          entity: 'Quotation',
          entityId: existing.id,
          oldValue: `${existing.number} SUBMITTED`,
          newValue: `${existing.number} WITHDRAWN`,
          channel: 'WEBSITE',
          ipAddress,
        })
        // Notify ONLY the supplier's own company (never leak quote activity to buyer before deadline!)
        await notifyCompanyAdmins({
          companyId: user.companyId,
          type: 'SYSTEM',
          title: 'Quotation Withdrawn',
          message: `${existing.number} for ${rfq.number} (${rfq.title}) was withdrawn.`,
        })
        return NextResponse.json({ message: `Quotation ${existing.number} withdrawn.` })
      }

      // Require unit price for EVERY RFQ line item
      const itemMap = new Map(rfq.items.map((it) => [it.id, it]))
      const submittedMap = new Map(data.items.map((it) => [it.rfqItemId, it.unitPrice]))
      for (const rfqItem of rfq.items) {
        const up = submittedMap.get(rfqItem.id)
        if (!up || up <= 0) {
          return NextResponse.json(
            { error: `Enter a positive unit price for "${rfqItem.description}".` },
            { status: 400 }
          )
        }
      }

      // Validate validUntil is AFTER RFQ deadline
      const validUntilDate = new Date(data.validUntil)
      if (Number.isNaN(validUntilDate.getTime()) || validUntilDate.getTime() <= rfq.deadline.getTime()) {
        return NextResponse.json(
          { error: 'Quotation valid-until date must be after the RFQ deadline.' },
          { status: 400 }
        )
      }

      // Delivery rules: if RFQ says "We will collect", no delivery status or fee is entered
      const deliveryType: DeliveryType = rfq.deliveryNeeded
        ? (data.deliveryType || 'NOT_OFFERED')
        : 'NOT_OFFERED'
      const rawDeliveryFee =
        rfq.deliveryNeeded && deliveryType === 'PAID' ? Number(data.deliveryFee || 0) : 0

      if (rfq.deliveryNeeded && deliveryType === 'PAID' && (data.deliveryFee == null || rawDeliveryFee < 0)) {
        return NextResponse.json(
          { error: 'Enter a delivery fee when delivery is Paid.' },
          { status: 400 }
        )
      }

      // Server-side authoritative VAT & total calculation
      const vatRate = await getPlatformVatRate()
      const lineInputs = rfq.items.map((rfqItem) => ({
        quantity: Number(rfqItem.quantity),
        unitPrice: submittedMap.get(rfqItem.id)!,
        vatType: data.vatType as VatType,
        vatRate,
      }))
      const totals = computeQuotationTotals({
        lines: lineInputs,
        deliveryNeeded: rfq.deliveryNeeded,
        deliveryType,
        deliveryFee: rawDeliveryFee,
      })

      let sigSnapshot: string | null = existing?.signatureFile ?? null
      let stampSnapshot: string | null = existing?.stampFile ?? null
      let signedBy: string | null = existing?.signedBy ?? null
      let submittedAt: Date | null = existing?.submittedAt ?? null

      if (data.action === 'SUBMIT') {
        if (isLocked(user.pinLockedUntil)) {
          return NextResponse.json(
            { error: 'Signing is locked for 15 minutes due to 5 wrong PIN attempts.' },
            { status: 423 }
          )
        }
        if (!user.pinHash) {
          return NextResponse.json(
            { error: 'Set a 6-digit PIN in Settings before submitting a quotation.' },
            { status: 400 }
          )
        }
        const okPin = await verifyPin(data.pin || '', user.pinHash)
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
                ? '5 wrong PINs entered. Signing is locked for 15 minutes.'
                : `Incorrect PIN. ${MAX_PIN_ATTEMPTS - nextAttempts} attempt(s) remaining.`,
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
        sigSnapshot = await snapshotStoredImage(user.signatureImageUrl, 'signatures')
        stampSnapshot = await snapshotStoredImage(user.company.stampImageUrl, 'stamps')
        signedBy = user.id
        submittedAt = new Date()
      }

      const prefix = user.company.supplierProfile?.proformaPrefix || 'PI'
      const quoteNumber = existing?.number || (await nextQuotationNumber(user.companyId, prefix))
      const nextStatus = data.action === 'SUBMIT' ? 'SUBMITTED' : 'DRAFT'

      const saved = await prisma.$transaction(async (tx) => {
        if (existing) {
          await tx.quotationItem.deleteMany({ where: { quotationId: existing.id } })
          return tx.quotation.update({
            where: { id: existing.id },
            data: {
              status: nextStatus,
              subtotal: totals.subtotal,
              vatTotal: totals.vatTotal,
              deliveryType,
              deliveryFee: totals.deliveryFee,
              total: totals.total,
              leadTimeDays: data.leadTimeDays,
              paymentTerm: data.paymentTerm,
              validUntil: validUntilDate,
              notes: data.notes || null,
              submittedAt,
              signedBy,
              signatureFile: sigSnapshot,
              stampFile: stampSnapshot,
              items: {
                create: rfq.items.map((rfqItem, idx) => ({
                  rfqItemId: rfqItem.id,
                  unitPrice: submittedMap.get(rfqItem.id)!,
                  vatType: data.vatType,
                  vatRate,
                  lineTotal: totals.lineTotals[idx],
                })),
              },
            },
            include: { items: true },
          })
        }

        return tx.quotation.create({
          data: {
            rfqId: rfq.id,
            supplierId: user.companyId,
            round: rfq.round,
            number: quoteNumber,
            status: nextStatus,
            currency: 'ETB',
            subtotal: totals.subtotal,
            vatTotal: totals.vatTotal,
            deliveryType,
            deliveryFee: totals.deliveryFee,
            total: totals.total,
            leadTimeDays: data.leadTimeDays,
            paymentTerm: data.paymentTerm,
            validUntil: validUntilDate,
            notes: data.notes || null,
            submittedAt,
            signedBy,
            signatureFile: sigSnapshot,
            stampFile: stampSnapshot,
            items: {
              create: rfq.items.map((rfqItem, idx) => ({
                rfqItemId: rfqItem.id,
                unitPrice: submittedMap.get(rfqItem.id)!,
                vatType: data.vatType,
                vatRate,
                lineTotal: totals.lineTotals[idx],
              })),
            },
          },
          include: { items: true },
        })
      })

      await logActivity({
        companyId: user.companyId,
        userId: user.id,
        action: nextStatus === 'SUBMITTED' ? 'QUOTATION_SUBMITTED' : 'QUOTATION_DRAFT_SAVED',
        entity: 'Quotation',
        entityId: saved.id,
        // NEVER include prices in activity logs or notifications before deadline!
        newValue: `${saved.number} for ${rfq.number} (${nextStatus})`,
        channel: 'WEBSITE',
        ipAddress,
      })

      // Notify ONLY the supplier's own company admins on submit (never leak quote activity or prices to buyer pre-deadline!)
      if (nextStatus === 'SUBMITTED') {
        await notifyCompanyAdmins({
          companyId: user.companyId,
          type: 'SYSTEM',
          title: 'Quotation Submitted',
          message: `${saved.number} for ${rfq.number} (${rfq.title}) has been submitted and sealed until the deadline.`,
        })
      }

      return NextResponse.json({
        message:
          nextStatus === 'SUBMITTED'
            ? `Quotation ${saved.number} submitted and sealed until the deadline.`
            : `Draft quotation ${saved.number} saved.`,
        quotation: {
          ...saved,
          subtotal: Number(saved.subtotal),
          vatTotal: Number(saved.vatTotal),
          deliveryFee: Number(saved.deliveryFee),
          total: Number(saved.total),
          items: saved.items.map((it) => ({
            ...it,
            unitPrice: Number(it.unitPrice),
            vatRate: Number(it.vatRate),
            lineTotal: Number(it.lineTotal),
            description: itemMap.get(it.rfqItemId)?.description || '',
          })),
        },
      })
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json({ error: error.issues[0]?.message || 'Validation error' }, { status: 400 })
      }
      console.error('Save quotation error:', error)
      return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
    }
  })
}
