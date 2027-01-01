import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { logActivity, getClientIP, withAuth } from '@/lib/security'
import { awardResponseSchema } from '@/lib/stage3-validations'
import { nextOrderNumber } from '@/lib/stage3-storage'
import { notifyCompanyAdmins, notifyCompanyUsers } from '@/lib/notifications'

// GET /api/awards — list awards waiting (or responded) for the logged-in supplier
export async function GET(): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const company = await prisma.company.findUnique({
      where: { id: user.companyId },
      select: { id: true, type: true },
    })
    if (company?.type !== 'SUPPLIER' && !isPlatformAdmin(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const awards = await prisma.quotation.findMany({
      where: {
        ...(isPlatformAdmin(user) ? {} : { supplierId: user.companyId }),
        status: { in: ['SELECTED', 'ACCEPTED', 'DECLINED', 'NOT_SELECTED'] },
      },
      include: {
        rfq: {
          select: {
            id: true,
            number: true,
            title: true,
            status: true,
            deliveryNeeded: true,
            deliveryLocation: true,
            awardExpiresAt: true,
            company: { select: { id: true, name: true, city: true } },
            items: { include: { unit: { select: { name: true } } } },
          },
        },
        items: true,
        order: { select: { id: true, number: true, status: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    })

    const now = new Date()
    return NextResponse.json(
      awards.map((a) => ({
        id: a.id,
        number: a.number,
        status: a.status,
        currency: a.currency,
        subtotal: Number(a.subtotal),
        vatTotal: Number(a.vatTotal),
        deliveryType: a.deliveryType,
        deliveryFee: Number(a.deliveryFee),
        total: Number(a.total),
        leadTimeDays: a.leadTimeDays,
        paymentTerm: a.paymentTerm,
        validUntil: a.validUntil.toISOString(),
        awardedAt: a.awardedAt?.toISOString() || null,
        respondedAt: a.respondedAt?.toISOString() || null,
        declineReason: a.declineReason,
        awardExpired: Boolean(
          a.status === 'SELECTED' &&
            a.rfq.awardExpiresAt &&
            a.rfq.awardExpiresAt.getTime() <= now.getTime()
        ),
        rfq: {
          ...a.rfq,
          awardExpiresAt: a.rfq.awardExpiresAt?.toISOString() || null,
          items: a.rfq.items.map((it) => ({ ...it, quantity: Number(it.quantity) })),
        },
        items: a.items.map((it) => ({
          rfqItemId: it.rfqItemId,
          unitPrice: Number(it.unitPrice),
          vatType: it.vatType,
          vatRate: Number(it.vatRate),
          lineTotal: Number(it.lineTotal),
        })),
        order: a.order,
      }))
    )
  } catch (error) {
    console.error('List awards error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}

// POST /api/awards — Winning supplier accepts (creates 1 Order) or declines (returns RFQ to EVALUATING)
export async function POST(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (user, req) => {
    try {
      const body = await req.json()
      const quotationId = String(body.quotationId || '')
      if (!quotationId) {
        return NextResponse.json({ error: 'Missing quotationId' }, { status: 400 })
      }
      const data = awardResponseSchema.parse(body)
      const ipAddress = getClientIP(req)

      if (user.role === 'VIEWER') {
        return NextResponse.json({ error: 'View-only users cannot respond to awards.' }, { status: 403 })
      }

      const quote = await prisma.quotation.findUnique({
        where: { id: quotationId },
        include: {
          rfq: true,
          supplier: { select: { id: true, name: true, status: true } },
        },
      })
      if (!quote || quote.supplierId !== user.companyId) {
        return NextResponse.json({ error: 'Award not found' }, { status: 404 })
      }

      // Enforce expiry directly from current timestamp even before the next cron run
      const now = new Date()
      if (quote.status !== 'SELECTED' || quote.rfq.status !== 'AWAITING_SUPPLIER' || quote.rfq.selectedQuotationId !== quote.id) {
        return NextResponse.json({ error: 'This award was withdrawn' }, { status: 409 })
      }
      if (quote.rfq.awardExpiresAt && quote.rfq.awardExpiresAt.getTime() <= now.getTime()) {
        return NextResponse.json({ error: 'This award has expired' }, { status: 409 })
      }

      const fresh = quote

      if (data.decision === 'DECLINE') {
        await prisma.$transaction(async (tx) => {
          await tx.quotation.update({
            where: { id: fresh.id },
            data: {
              status: 'DECLINED',
              respondedAt: now,
              declineReason: data.reason?.trim() || null,
            },
          })
          await tx.rfq.update({
            where: { id: fresh.rfqId },
            data: {
              status: 'EVALUATING',
              selectedQuotationId: null,
              awardedAt: null,
              awardExpiresAt: null,
              remindedAward24h: false,
            },
          })
        })

        await logActivity({
          companyId: fresh.rfq.companyId,
          userId: user.id,
          action: 'AWARD_DECLINED',
          entity: 'Rfq',
          entityId: fresh.rfqId,
          oldValue: 'AWAITING_SUPPLIER',
          newValue: `EVALUATING (Declined by ${quote.supplier.name}: ${data.reason?.trim()})`,
          channel: 'WEBSITE',
          ipAddress,
        })

        await notifyCompanyUsers({
          companyId: fresh.rfq.companyId,
          roles: ['SELECTOR'],
          userIds: [fresh.rfq.createdBy],
          type: 'SYSTEM',
          title: 'Award Declined by Supplier',
          message: `${quote.supplier.name} declined the award for ${fresh.rfq.number}. Reason: ${data.reason?.trim()}. You can select another quote.`,
        })

        return NextResponse.json({ message: 'Award declined. The RFQ returned to the buyer for re-selection.' })
      }

      // ACCEPT — atomically mark ACCEPTED, mark other quotes NOT_SELECTED, mark RFQ AWARDED, create 1 Order!
      if (quote.supplier.status === 'SUSPENDED') {
        return NextResponse.json(
          { error: 'Suspended companies cannot accept new awards.' },
          { status: 403 }
        )
      }

      const orderNumber = await nextOrderNumber()

      const otherSuppliers = await prisma.quotation.findMany({
        where: {
          rfqId: fresh.rfqId,
          round: fresh.round,
          id: { not: fresh.id },
          status: 'SUBMITTED',
        },
        select: { supplierId: true, number: true },
      })

      const createdOrder = await prisma.$transaction(async (tx) => {
        const cas = await tx.rfq.updateMany({
          where: {
            id: fresh.rfqId,
            status: 'AWAITING_SUPPLIER',
            selectedQuotationId: fresh.id,
            OR: [{ awardExpiresAt: null }, { awardExpiresAt: { gt: now } }],
          },
          data: { status: 'AWARDED' },
        })
        if (cas.count === 0) return null

        await tx.quotation.update({
          where: { id: fresh.id },
          data: { status: 'ACCEPTED', respondedAt: now },
        })

        await tx.quotation.updateMany({
          where: {
            rfqId: fresh.rfqId,
            round: fresh.round,
            id: { not: fresh.id },
            status: 'SUBMITTED',
          },
          data: { status: 'NOT_SELECTED' },
        })

        const order = await tx.order.create({
          data: {
            number: orderNumber,
            rfqId: fresh.rfqId,
            quotationId: fresh.id,
            buyerId: fresh.rfq.companyId,
            supplierId: fresh.supplierId,
            round: fresh.round,
            currency: fresh.currency,
            subtotal: fresh.subtotal,
            vatTotal: fresh.vatTotal,
            deliveryType: fresh.deliveryType,
            deliveryFee: fresh.deliveryFee,
            estimatedTransportCost: fresh.rfq.estimatedTransportCost,
            total: fresh.total,
            leadTimeDays: fresh.leadTimeDays,
            paymentTerm: fresh.paymentTerm,
            deliveryNeeded: fresh.rfq.deliveryNeeded,
            deliveryLocation: fresh.rfq.deliveryLocation,
            status: 'OPEN',
            deliveryStatus: 'NOT_STARTED',
            // Stage 3 spec p.5: remove payment statuses for pay-after orders!
            paymentStatus: fresh.paymentTerm === 'BEFORE_DELIVERY' ? 'UNPAID' : null,
            events: {
              create: {
                actorId: user.id,
                actorName: user.fullName,
                type: 'ORDER_CREATED',
                note: `Award accepted by ${quote.supplier.name} (${fresh.number}).`,
              },
            },
          },
        })

        return order
      })

      if (!createdOrder) {
        return NextResponse.json({ error: 'This award was withdrawn' }, { status: 409 })
      }

      await logActivity({
        companyId: fresh.rfq.companyId,
        userId: user.id,
        action: 'ORDER_CREATED',
        entity: 'Order',
        entityId: createdOrder.id,
        newValue: `${createdOrder.number} created from ${fresh.rfq.number} / ${fresh.number}`,
        channel: 'WEBSITE',
        ipAddress,
      })

      // Notifications per Stage 3 spec:
      // 1) Award accepted -> Selector & Purchaser
      await notifyCompanyUsers({
        companyId: fresh.rfq.companyId,
        roles: ['SELECTOR'],
        userIds: [fresh.rfq.createdBy],
        type: 'SYSTEM',
        title: 'Award Accepted — Order Created',
        message: `${quote.supplier.name} accepted ${fresh.rfq.number}. Order ${createdOrder.number} is now open.`,
      })
      // 2) Order created -> Buyer company users & supplier admins
      await notifyCompanyAdmins({
        companyId: fresh.rfq.companyId,
        type: 'SYSTEM',
        title: 'New Order Created',
        message: `Order ${createdOrder.number} (${fresh.rfq.title}) has been created with ${quote.supplier.name}.`,
      })
      await notifyCompanyAdmins({
        companyId: fresh.supplierId,
        type: 'SYSTEM',
        title: 'New Order Created',
        message: `Order ${createdOrder.number} (${fresh.rfq.title}) is confirmed. Proceed with ${
          fresh.paymentTerm === 'BEFORE_DELIVERY' ? 'waiting for buyer payment reference' : 'order processing'
        }.`,
      })
      // 3) Another quote accepted -> Other quoting suppliers
      for (const other of otherSuppliers) {
        await notifyCompanyAdmins({
          companyId: other.supplierId,
          type: 'SYSTEM',
          title: 'RFQ Awarded to Another Supplier',
          message: `Thank you for quoting ${other.number} for ${fresh.rfq.number}. Another supplier was selected.`,
        })
      }

      return NextResponse.json({
        message: `Award accepted! Order ${createdOrder.number} has been created.`,
        orderId: createdOrder.id,
        orderNumber: createdOrder.number,
      })
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json({ error: error.issues[0]?.message || 'Validation error' }, { status: 400 })
      }
      console.error('Respond award error:', error)
      return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
    }
  })
}
