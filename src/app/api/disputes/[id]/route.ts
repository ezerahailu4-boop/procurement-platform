import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { logActivity, getClientIP, withAuth } from '@/lib/security'
import { canTransitionDisputeStatus } from '@/lib/stage3-rules'
import { disputeMessageSchema, disputeStatusSchema } from '@/lib/stage3-validations'
import { notifyCompanyAdmins } from '@/lib/notifications'

// GET /api/disputes/[id]
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { id } = await context.params
    const dispute = await prisma.dispute.findUnique({
      where: { id },
      include: {
        order: {
          select: {
            id: true,
            number: true,
            buyerId: true,
            supplierId: true,
            total: true,
            status: true,
            buyer: { select: { name: true } },
            supplier: { select: { name: true } },
          },
        },
        openedByCompany: { select: { id: true, name: true } },
        messages: {
          orderBy: { createdAt: 'asc' },
          include: { user: { select: { fullName: true } } },
        },
      },
    })
    if (!dispute) return NextResponse.json({ error: 'Dispute not found' }, { status: 404 })

    const admin = isPlatformAdmin(user)
    if (
      !admin &&
      dispute.order.buyerId !== user.companyId &&
      dispute.order.supplierId !== user.companyId
    ) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    return NextResponse.json({
      ...dispute,
      createdAt: dispute.createdAt.toISOString(),
      updatedAt: dispute.updatedAt.toISOString(),
      resolvedAt: dispute.resolvedAt?.toISOString() || null,
      order: { ...dispute.order, total: Number(dispute.order.total) },
      messages: dispute.messages.map((m) => ({
        ...m,
        createdAt: m.createdAt.toISOString(),
        senderName: m.user.fullName,
      })),
    })
  } catch (error) {
    console.error('Get dispute error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}

// POST /api/disputes/[id] — add threaded message (buyer, supplier, or admin)
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  return withAuth(req, async (user, req) => {
    try {
      const { id } = await context.params
      const body = await req.json()
      const data = disputeMessageSchema.parse(body)

      const dispute = await prisma.dispute.findUnique({
        where: { id },
        include: { order: { select: { buyerId: true, supplierId: true, number: true } } },
      })
      if (!dispute) return NextResponse.json({ error: 'Dispute not found' }, { status: 404 })

      const admin = isPlatformAdmin(user)
      const isBuyer = dispute.order.buyerId === user.companyId
      const isSupplier = dispute.order.supplierId === user.companyId
      if (!admin && !isBuyer && !isSupplier) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      }

      const senderRole = admin ? 'ADMIN' : isBuyer ? 'BUYER' : 'SUPPLIER'
      const msg = await prisma.disputeMessage.create({
        data: {
          disputeId: id,
          companyId: user.companyId,
          userId: user.id,
          senderRole,
          body: data.body,
          attachmentUrl: data.attachmentUrl || null,
        },
      })

      if (dispute.status === 'OPEN') {
        await prisma.dispute.update({ where: { id }, data: { status: 'IN_DISCUSSION' } })
      }

      // Notify both sides (except sender's own company if non-admin)
      const targets = [dispute.order.buyerId, dispute.order.supplierId]
      for (const companyId of targets) {
        if (!admin && companyId === user.companyId) continue
        await notifyCompanyAdmins({
          companyId,
          type: 'SYSTEM',
          title: 'Dispute Updated',
          message: `New message on dispute ${dispute.number} (order ${dispute.order.number}).`,
        })
      }

      return NextResponse.json({ message: 'Reply posted.', item: msg }, { status: 201 })
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json({ error: error.issues[0]?.message || 'Validation error' }, { status: 400 })
      }
      console.error('Dispute message error:', error)
      return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
    }
  })
}

// PATCH /api/disputes/[id] — platform admin updates dispute status & records outcome
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  return withAuth(req, async (user, req) => {
    if (!isPlatformAdmin(user)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    try {
      const { id } = await context.params
      const body = await req.json()
      const data = disputeStatusSchema.parse(body)

      const dispute = await prisma.dispute.findUnique({
        where: { id },
        include: { order: { select: { buyerId: true, supplierId: true, number: true } } },
      })
      if (!dispute) return NextResponse.json({ error: 'Dispute not found' }, { status: 404 })

      if (!canTransitionDisputeStatus(dispute.status, data.status)) {
        return NextResponse.json(
          { error: `Invalid dispute status change: ${dispute.status} -> ${data.status}.` },
          { status: 400 }
        )
      }

      const isFinal = data.status === 'RESOLVED' || data.status === 'REFERRED_TO_ARBITRATION'
      await prisma.dispute.update({
        where: { id },
        data: {
          status: data.status,
          outcome: data.outcome?.trim() || dispute.outcome,
          ...(isFinal ? { resolvedBy: user.id, resolvedAt: new Date() } : {}),
        },
      })

      await logActivity({
        companyId: dispute.order.buyerId,
        userId: user.id,
        action: `DISPUTE_${data.status}`,
        entity: 'Dispute',
        entityId: id,
        oldValue: dispute.status,
        newValue: data.status,
        channel: 'WEBSITE',
        ipAddress: getClientIP(req),
      })

      for (const cid of [dispute.order.buyerId, dispute.order.supplierId]) {
        await notifyCompanyAdmins({
          companyId: cid,
          type: 'SYSTEM',
          title: 'Dispute Status Updated',
          message: `Dispute ${dispute.number} (order ${dispute.order.number}) is now ${data.status.replaceAll('_', ' ')}.`,
        })
      }

      return NextResponse.json({ message: `Dispute moved to ${data.status.replaceAll('_', ' ')}.` })
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json({ error: error.issues[0]?.message || 'Validation error' }, { status: 400 })
      }
      console.error('Update dispute error:', error)
      return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
    }
  })
}
