import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { logActivity, getClientIP, withAuth } from '@/lib/security'
import {
  canTransitionDeliveryStatus,
  canTransitionPaymentStatus,
  hasPermission,
} from '@/lib/stage3-rules'
import {
  orderAdminCloseSchema,
  orderCancelSchema,
  orderDeliveryUpdateSchema,
  orderPaymentConfirmSchema,
  orderPaymentSubmitSchema,
} from '@/lib/stage3-validations'
import { notifyCompanyAdmins, notifyCompanyUsers, notifyPlatformAdmins } from '@/lib/notifications'

// GET /api/orders/[id] — order detail + locked awarded items + timeline + dispute + review
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { id } = await context.params
    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        buyer: { select: { id: true, name: true, city: true, phone: true, address: true, tin: true } },
        supplier: { select: { id: true, name: true, city: true, phone: true, address: true, tin: true } },
        rfq: {
          select: {
            id: true,
            number: true,
            title: true,
            items: { include: { unit: { select: { name: true } } } },
          },
        },
        quotation: {
          select: {
            id: true,
            number: true,
            validUntil: true,
            notes: true,
            items: true,
          },
        },
        events: { orderBy: { createdAt: 'desc' } },
        cancellationReview: true,
        disputes: {
          orderBy: { createdAt: 'desc' },
          include: { _count: { select: { messages: true } } },
        },
        review: true,
      },
    })

    if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 })

    const admin = isPlatformAdmin(user)
    const isBuyer = order.buyerId === user.companyId
    const isSupplier = order.supplierId === user.companyId
    if (!isBuyer && !isSupplier && !admin) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const qItemMap = new Map(order.quotation.items.map((i) => [i.rfqItemId, i]))

    return NextResponse.json({
      id: order.id,
      number: order.number,
      status: order.status,
      round: order.round,
      currency: order.currency,
      subtotal: Number(order.subtotal),
      vatTotal: Number(order.vatTotal),
      deliveryType: order.deliveryType,
      deliveryFee: Number(order.deliveryFee),
      estimatedTransportCost:
        order.estimatedTransportCost != null ? Number(order.estimatedTransportCost) : null,
      total: Number(order.total),
      leadTimeDays: order.leadTimeDays,
      paymentTerm: order.paymentTerm,
      deliveryNeeded: order.deliveryNeeded,
      deliveryLocation: order.deliveryLocation,
      deliveryStatus: order.deliveryStatus,
      expectedDeliveryDate: order.expectedDeliveryDate?.toISOString() || null,
      deliveredAt: order.deliveredAt?.toISOString() || null,
      goodsReceivedAt: order.goodsReceivedAt?.toISOString() || null,
      goodsReceivedByName: order.goodsReceivedByName,
      paymentStatus: order.paymentStatus,
      paymentReference: order.paymentReference,
      paymentAttachmentUrl: order.paymentAttachmentUrl,
      paymentSubmittedAt: order.paymentSubmittedAt?.toISOString() || null,
      paymentConfirmedAt: order.paymentConfirmedAt?.toISOString() || null,
      paymentNote: order.paymentNote,
      cancelledAt: order.cancelledAt?.toISOString() || null,
      cancelledBySide: order.cancelledBySide,
      cancelReason: order.cancelReason,
      closedAt: order.closedAt?.toISOString() || null,
      closeReason: order.closeReason,
      createdAt: order.createdAt.toISOString(),
      buyer: order.buyer,
      supplier: order.supplier,
      rfq: { id: order.rfq.id, number: order.rfq.number, title: order.rfq.title },
      quotation: { id: order.quotation.id, number: order.quotation.number, notes: order.quotation.notes },
      items: order.rfq.items.map((it) => {
        const qi = qItemMap.get(it.id)
        return {
          id: it.id,
          description: it.description,
          quantity: Number(it.quantity),
          unitName: it.unit.name,
          unitPrice: qi ? Number(qi.unitPrice) : 0,
          vatType: qi?.vatType || 'EXCLUDED',
          vatRate: qi ? Number(qi.vatRate) : 15,
          lineTotal: qi ? Number(qi.lineTotal) : 0,
        }
      }),
      events: order.events.map((e) => ({
        ...e,
        createdAt: e.createdAt.toISOString(),
      })),
      cancellationReview: order.cancellationReview,
      disputes: order.disputes.map((d) => ({
        id: d.id,
        number: d.number,
        status: d.status,
        description: d.description,
        outcome: d.outcome,
        messagesCount: d._count.messages,
        createdAt: d.createdAt.toISOString(),
      })),
      review: order.review,
      viewerSide: isBuyer ? 'BUYER' : isSupplier ? 'SUPPLIER' : 'ADMIN',
      permissions: {
        canPay: isBuyer && hasPermission(user, 'ATTACH_PAYMENT'),
        canReceive: isBuyer && hasPermission(user, 'CONFIRM_RECEIPT'),
        canCancel:
          (isBuyer && hasPermission(user, 'CANCEL_ORDER')) ||
          (isSupplier && user.role !== 'VIEWER'),
        canReview: isBuyer && hasPermission(user, 'REVIEW_SUPPLIER'),
        canDeliver: isSupplier && user.role !== 'VIEWER',
        canConfirmPayment: isSupplier && user.role !== 'VIEWER',
        isAdmin: admin,
      },
    })
  } catch (error) {
    console.error('Get order error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}

// PATCH /api/orders/[id] — delivery, goods_received, payment_submit, payment_confirm, cancel, admin_close
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  return withAuth(req, async (user, req) => {
    try {
      const { id } = await context.params
      const body = await req.json()
      const action = String(body.action || '')
      const ipAddress = getClientIP(req)

      const order = await prisma.order.findUnique({
        where: { id },
        include: { buyer: { select: { name: true } }, supplier: { select: { name: true } } },
      })
      if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 })

      const admin = isPlatformAdmin(user)
      const isBuyer = order.buyerId === user.companyId
      const isSupplier = order.supplierId === user.companyId
      if (!isBuyer && !isSupplier && !admin) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      }

      // Admin closes a stuck order with a recorded reason
      if (action === 'admin_close') {
        if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        const data = orderAdminCloseSchema.parse(body)
        if (order.status !== 'OPEN') {
          return NextResponse.json({ error: `Order is already ${order.status}.` }, { status: 400 })
        }
        await prisma.$transaction([
          prisma.order.update({
            where: { id },
            data: {
              status: 'CLOSED',
              closedAt: new Date(),
              closedBy: user.id,
              closeReason: data.reason,
            },
          }),
          prisma.orderEvent.create({
            data: {
              orderId: id,
              actorId: user.id,
              actorName: user.fullName,
              type: 'ADMIN_CLOSED',
              note: data.reason,
            },
          }),
        ])
        await logActivity({
          companyId: order.buyerId,
          userId: user.id,
          action: 'ORDER_ADMIN_CLOSED',
          entity: 'Order',
          entityId: id,
          oldValue: order.status,
          newValue: `CLOSED: ${data.reason}`,
          channel: 'WEBSITE',
          ipAddress,
        })
        await notifyCompanyAdmins({
          companyId: order.buyerId,
          type: 'SYSTEM',
          title: 'Order Closed by Admin',
          message: `Order ${order.number} was closed by platform admin. Reason: ${data.reason}`,
        })
        await notifyCompanyAdmins({
          companyId: order.supplierId,
          type: 'SYSTEM',
          title: 'Order Closed by Admin',
          message: `Order ${order.number} was closed by platform admin. Reason: ${data.reason}`,
        })
        return NextResponse.json({ message: `Order ${order.number} closed.` })
      }

      if (order.status === 'CANCELLED') {
        return NextResponse.json({ error: 'This order is cancelled' }, { status: 400 })
      }
      if (order.status === 'CLOSED') {
        return NextResponse.json({ error: 'This order is already closed.' }, { status: 400 })
      }

      // 1. Supplier updates delivery status
      if (action === 'delivery') {
        if (!isSupplier || user.role === 'VIEWER') {
          return NextResponse.json({ error: 'Only the supplier can update delivery status.' }, { status: 403 })
        }
        const data = orderDeliveryUpdateSchema.parse(body)
        if (!canTransitionDeliveryStatus(order.deliveryStatus, data.deliveryStatus)) {
          return NextResponse.json(
            { error: `Invalid delivery change: ${order.deliveryStatus} cannot move to ${data.deliveryStatus}.` },
            { status: 400 }
          )
        }
        // Pay-before gate!
        if (
          order.paymentTerm === 'BEFORE_DELIVERY' &&
          order.paymentStatus !== 'CONFIRMED' &&
          (data.deliveryStatus === 'OUT_FOR_DELIVERY' || data.deliveryStatus === 'DELIVERED')
        ) {
          return NextResponse.json({ error: 'Pay-before order: confirm payment first' }, { status: 400 })
        }

        let expectedDate: Date | null | undefined = undefined
        if (data.expectedDeliveryDate) {
          const parsed = new Date(`${data.expectedDeliveryDate}T23:59:59+03:00`)
          const todayStart = new Date()
          todayStart.setHours(0, 0, 0, 0)
          if (Number.isNaN(parsed.getTime()) || parsed.getTime() < todayStart.getTime()) {
            return NextResponse.json({ error: 'Expected delivery date must be today or later.' }, { status: 400 })
          }
          expectedDate = parsed
        }

        await prisma.$transaction([
          prisma.order.update({
            where: { id },
            data: {
              deliveryStatus: data.deliveryStatus,
              ...(expectedDate !== undefined ? { expectedDeliveryDate: expectedDate } : {}),
              ...(data.deliveryStatus === 'DELIVERED' ? { deliveredAt: new Date() } : {}),
            },
          }),
          prisma.orderEvent.create({
            data: {
              orderId: id,
              actorId: user.id,
              actorName: user.fullName,
              type: `DELIVERY_${data.deliveryStatus}`,
              note: expectedDate ? `Expected delivery: ${data.expectedDeliveryDate}` : null,
            },
          }),
        ])

        await logActivity({
          companyId: order.supplierId,
          userId: user.id,
          action: `ORDER_DELIVERY_${data.deliveryStatus}`,
          entity: 'Order',
          entityId: id,
          oldValue: order.deliveryStatus,
          newValue: data.deliveryStatus,
          channel: 'WEBSITE',
          ipAddress,
        })

        await notifyCompanyUsers({
          companyId: order.buyerId,
          roles: ['COMPANY_ADMIN', 'PURCHASER', 'CONFIRM_RECEIPT'],
          type: 'SYSTEM',
          title: 'Order Delivery Updated',
          message: `Order ${order.number} is now ${data.deliveryStatus.replaceAll('_', ' ')}.`,
        })

        return NextResponse.json({ message: `Delivery updated to ${data.deliveryStatus.replaceAll('_', ' ')}.` })
      }

      // 2. Permitted buyer user confirms Goods Received (only after DELIVERED)
      if (action === 'goods_received') {
        if (!isBuyer || !hasPermission(user, 'CONFIRM_RECEIPT')) {
          return NextResponse.json(
            { error: 'Only permitted buyer users can confirm goods received.' },
            { status: 403 }
          )
        }
        if (order.deliveryStatus !== 'DELIVERED') {
          return NextResponse.json(
            { error: 'Goods can only be confirmed after delivery status is Delivered.' },
            { status: 400 }
          )
        }
        if (order.goodsReceivedAt) {
          return NextResponse.json({ error: 'Goods received was already confirmed.' }, { status: 400 })
        }

        const now = new Date()
        // Per Stage 3 spec p.5: pay-after orders close automatically on goods received;
        // pay-before orders close when both received AND paymentStatus === 'CONFIRMED'.
        const shouldClose =
          order.paymentTerm === 'AFTER_DELIVERY' || order.paymentStatus === 'CONFIRMED'

        await prisma.$transaction([
          prisma.order.update({
            where: { id },
            data: {
              goodsReceivedAt: now,
              goodsReceivedById: user.id,
              goodsReceivedByName: user.fullName,
              ...(shouldClose ? { status: 'CLOSED', closedAt: now } : {}),
            },
          }),
          prisma.orderEvent.create({
            data: {
              orderId: id,
              actorId: user.id,
              actorName: user.fullName,
              type: shouldClose ? 'GOODS_RECEIVED_AND_CLOSED' : 'GOODS_RECEIVED',
              note: `Confirmed received by ${user.fullName}.`,
            },
          }),
        ])

        await logActivity({
          companyId: order.buyerId,
          userId: user.id,
          action: shouldClose ? 'ORDER_CLOSED' : 'ORDER_GOODS_RECEIVED',
          entity: 'Order',
          entityId: id,
          oldValue: order.status,
          newValue: shouldClose ? 'CLOSED' : 'GOODS_RECEIVED',
          channel: 'WEBSITE',
          ipAddress,
        })

        await notifyCompanyAdmins({
          companyId: order.supplierId,
          type: 'SYSTEM',
          title: shouldClose ? 'Goods Received — Order Closed' : 'Goods Received Confirmed',
          message: `${order.buyer.name} (${user.fullName}) confirmed receipt for order ${order.number}.`,
        })

        return NextResponse.json({
          message: shouldClose
            ? `Goods received confirmed and order ${order.number} is now Closed.`
            : 'Goods received confirmed.',
        })
      }

      // 3. Buyer adds payment reference / proof (pay-before orders only per p.5)
      if (action === 'payment_submit') {
        if (!isBuyer || !hasPermission(user, 'ATTACH_PAYMENT')) {
          return NextResponse.json(
            { error: 'Only permitted buyer users can attach payment references.' },
            { status: 403 }
          )
        }
        if (order.paymentTerm !== 'BEFORE_DELIVERY' || !order.paymentStatus) {
          return NextResponse.json(
            { error: 'Payment tracking is only used for pay-before-delivery orders.' },
            { status: 400 }
          )
        }
        const data = orderPaymentSubmitSchema.parse(body)
        if (!canTransitionPaymentStatus(order.paymentStatus, 'SUBMITTED')) {
          return NextResponse.json(
            { error: `Cannot submit payment when payment status is ${order.paymentStatus}.` },
            { status: 400 }
          )
        }
        if (!data.paymentReference && !data.paymentAttachmentUrl) {
          return NextResponse.json(
            { error: 'Enter a payment reference or upload a receipt attachment.' },
            { status: 400 }
          )
        }

        await prisma.$transaction([
          prisma.order.update({
            where: { id },
            data: {
              paymentStatus: 'SUBMITTED',
              paymentReference: data.paymentReference || null,
              paymentAttachmentUrl: data.paymentAttachmentUrl || null,
              paymentSubmittedAt: new Date(),
              paymentNote: null,
              remindedPayment24h: false,
            },
          }),
          prisma.orderEvent.create({
            data: {
              orderId: id,
              actorId: user.id,
              actorName: user.fullName,
              type: 'PAYMENT_SUBMITTED',
              note: data.paymentReference ? `Ref: ${data.paymentReference}` : 'Receipt attached',
            },
          }),
        ])

        await logActivity({
          companyId: order.buyerId,
          userId: user.id,
          action: 'ORDER_PAYMENT_SUBMITTED',
          entity: 'Order',
          entityId: id,
          oldValue: order.paymentStatus,
          newValue: 'SUBMITTED',
          channel: 'WEBSITE',
          ipAddress,
        })

        await notifyCompanyAdmins({
          companyId: order.supplierId,
          type: 'SYSTEM',
          title: 'Payment Reference Added',
          message: `${order.buyer.name} attached a payment reference for order ${order.number}. Please verify and confirm.`,
        })

        return NextResponse.json({ message: 'Payment reference sent to supplier.' })
      }

      // 4. Supplier confirms payment RECEIVED or NOT_FOUND (pay-before orders only)
      if (action === 'payment_confirm') {
        if (!isSupplier || user.role === 'VIEWER') {
          return NextResponse.json({ error: 'Only the supplier can confirm payments.' }, { status: 403 })
        }
        if (order.paymentTerm !== 'BEFORE_DELIVERY' || !order.paymentStatus) {
          return NextResponse.json(
            { error: 'Payment tracking is only used for pay-before-delivery orders.' },
            { status: 400 }
          )
        }
        const data = orderPaymentConfirmSchema.parse(body)
        if (!canTransitionPaymentStatus(order.paymentStatus, data.result)) {
          return NextResponse.json(
            { error: `Cannot mark payment ${data.result} from ${order.paymentStatus}.` },
            { status: 400 }
          )
        }

        const now = new Date()
        const shouldClose = data.result === 'CONFIRMED' && Boolean(order.goodsReceivedAt)

        await prisma.$transaction([
          prisma.order.update({
            where: { id },
            data: {
              paymentStatus: data.result,
              paymentNote: data.note?.trim() || null,
              ...(data.result === 'CONFIRMED' ? { paymentConfirmedAt: now } : {}),
              ...(shouldClose ? { status: 'CLOSED', closedAt: now } : {}),
            },
          }),
          prisma.orderEvent.create({
            data: {
              orderId: id,
              actorId: user.id,
              actorName: user.fullName,
              type: data.result === 'CONFIRMED' ? 'PAYMENT_CONFIRMED' : 'PAYMENT_NOT_FOUND',
              note: data.note?.trim() || null,
            },
          }),
        ])

        await logActivity({
          companyId: order.supplierId,
          userId: user.id,
          action: data.result === 'CONFIRMED' ? 'ORDER_PAYMENT_CONFIRMED' : 'ORDER_PAYMENT_NOT_FOUND',
          entity: 'Order',
          entityId: id,
          oldValue: order.paymentStatus,
          newValue: data.result,
          channel: 'WEBSITE',
          ipAddress,
        })

        await notifyCompanyUsers({
          companyId: order.buyerId,
          roles: ['ATTACH_PAYMENT', 'COMPANY_ADMIN'],
          type: 'SYSTEM',
          title: data.result === 'CONFIRMED' ? 'Payment Confirmed' : 'Payment Not Found',
          message:
            data.result === 'CONFIRMED'
              ? `Supplier confirmed payment for order ${order.number}.`
              : `Supplier could not find payment for order ${order.number}. Note: ${data.note?.trim()}`,
        })

        return NextResponse.json({
          message:
            data.result === 'CONFIRMED'
              ? 'Payment confirmed.'
              : 'Marked as payment not found and returned to buyer.',
        })
      }

      // 5. Cancel order (before Delivered only!)
      if (action === 'cancel') {
        const canCancel =
          (isBuyer && hasPermission(user, 'CANCEL_ORDER')) ||
          (isSupplier && user.role !== 'VIEWER')
        if (!canCancel) {
          return NextResponse.json({ error: 'You do not have permission to cancel this order.' }, { status: 403 })
        }
        if (order.deliveryStatus === 'DELIVERED') {
          return NextResponse.json({ error: 'A delivered order cannot be cancelled' }, { status: 400 })
        }
        const data = orderCancelSchema.parse(body)
        const side = isSupplier ? 'SUPPLIER' : 'BUYER'
        const isPaid = order.paymentStatus === 'CONFIRMED'

        // Per Stage 3 spec: after payment is confirmed, cancellation needs admin review
        // and the order stays OPEN until finance confirms refund or replacement!
        const staysOpenForAdmin = isPaid

        await prisma.$transaction(async (tx) => {
          if (!staysOpenForAdmin) {
            await tx.order.update({
              where: { id },
              data: {
                status: 'CANCELLED',
                cancelledAt: new Date(),
                cancelledBy: user.id,
                cancelledBySide: side,
                cancelReason: data.reason,
              },
            })
          }
          if (side === 'SUPPLIER' || isPaid) {
            await tx.cancellationReview.upsert({
              where: { orderId: id },
              create: {
                orderId: id,
                supplierId: order.supplierId,
                status: 'PENDING',
                reason: `${side}: ${data.reason}`,
              },
              update: {
                status: 'PENDING',
                reason: `${side}: ${data.reason}`,
              },
            })
          }
          await tx.orderEvent.create({
            data: {
              orderId: id,
              actorId: user.id,
              actorName: user.fullName,
              type: staysOpenForAdmin ? 'CANCELLATION_REQUESTED_POST_PAYMENT' : `CANCELLED_BY_${side}`,
              note: data.reason,
            },
          })
        })

        await logActivity({
          companyId: user.companyId,
          userId: user.id,
          action: staysOpenForAdmin ? 'ORDER_CANCEL_REVIEW_REQUIRED' : 'ORDER_CANCELLED',
          entity: 'Order',
          entityId: id,
          oldValue: order.status,
          newValue: staysOpenForAdmin ? 'PENDING_ADMIN_REVIEW' : `CANCELLED (${side}): ${data.reason}`,
          channel: 'WEBSITE',
          ipAddress,
        })

        const otherCompanyId = isSupplier ? order.buyerId : order.supplierId
        await notifyCompanyAdmins({
          companyId: otherCompanyId,
          type: 'SYSTEM',
          title: staysOpenForAdmin ? 'Cancellation Requested (Paid Order)' : 'Order Cancelled',
          message: `Order ${order.number} ${
            staysOpenForAdmin ? 'has a cancellation request pending admin review' : `was cancelled by ${side.toLowerCase()}`
          }. Reason: ${data.reason}`,
        })

        if (side === 'SUPPLIER' || isPaid) {
          await notifyPlatformAdmins({
            companyId: order.supplierId,
            type: 'SYSTEM',
            title: 'Cancellation Review Needed',
            message: `Order ${order.number} (${side} cancellation${isPaid ? ', paid order' : ''}) needs admin review. Reason: ${data.reason}`,
          })
        }

        return NextResponse.json({
          message: staysOpenForAdmin
            ? 'Cancellation sent to platform admin review. Because payment is confirmed, the order stays open pending refund/replacement.'
            : 'Order cancelled.',
        })
      }

      return NextResponse.json({ error: 'Unknown order action' }, { status: 400 })
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json({ error: error.issues[0]?.message || 'Validation error' }, { status: 400 })
      }
      console.error('Update order error:', error)
      return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
    }
  })
}
