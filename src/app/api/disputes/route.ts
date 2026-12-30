import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { logActivity, getClientIP, withAuth } from '@/lib/security'
import { disputeCreateSchema } from '@/lib/stage3-validations'
import { nextDisputeNumber } from '@/lib/stage3-storage'
import { notifyCompanyAdmins, notifyPlatformAdmins } from '@/lib/notifications'

// GET /api/disputes — list disputes scoped to company or all for platform admin
export async function GET(): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const admin = isPlatformAdmin(user)
    const disputes = await prisma.dispute.findMany({
      where: admin
        ? {}
        : {
            order: {
              OR: [{ buyerId: user.companyId }, { supplierId: user.companyId }],
            },
          },
      include: {
        order: {
          select: {
            id: true,
            number: true,
            total: true,
            status: true,
            buyer: { select: { id: true, name: true } },
            supplier: { select: { id: true, name: true } },
          },
        },
        openedByCompany: { select: { id: true, name: true } },
        _count: { select: { messages: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 150,
    })

    return NextResponse.json(
      disputes.map((d) => ({
        ...d,
        createdAt: d.createdAt.toISOString(),
        updatedAt: d.updatedAt.toISOString(),
        resolvedAt: d.resolvedAt?.toISOString() || null,
        order: { ...d.order, total: Number(d.order.total) },
        messagesCount: d._count.messages,
      }))
    )
  } catch (error) {
    console.error('List disputes error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}

// POST /api/disputes — buyer or supplier opens a dispute from an order
export async function POST(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (user, req) => {
    try {
      const body = await req.json()
      const data = disputeCreateSchema.parse(body)

      const order = await prisma.order.findUnique({ where: { id: data.orderId } })
      if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 })
      if (order.buyerId !== user.companyId && order.supplierId !== user.companyId) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      }
      if (user.role === 'VIEWER') {
        return NextResponse.json({ error: 'View-only users cannot open disputes.' }, { status: 403 })
      }

      const number = await nextDisputeNumber()
      const dispute = await prisma.dispute.create({
        data: {
          number,
          orderId: order.id,
          openedByCompanyId: user.companyId,
          openedByUserId: user.id,
          description: data.description,
          attachmentUrl: data.attachmentUrl || null,
          status: 'OPEN',
        },
      })

      await logActivity({
        companyId: user.companyId,
        userId: user.id,
        action: 'DISPUTE_OPENED',
        entity: 'Dispute',
        entityId: dispute.id,
        newValue: `${dispute.number} on order ${order.number}`,
        channel: 'WEBSITE',
        ipAddress: getClientIP(req),
      })

      const otherCompanyId = order.buyerId === user.companyId ? order.supplierId : order.buyerId
      await notifyCompanyAdmins({
        companyId: otherCompanyId,
        type: 'SYSTEM',
        title: 'Dispute Opened',
        message: `Dispute ${dispute.number} was opened on order ${order.number}.`,
      })
      await notifyPlatformAdmins({
        companyId: order.buyerId,
        type: 'SYSTEM',
        title: 'New Dispute to Review',
        message: `Dispute ${dispute.number} opened on order ${order.number}.`,
      })

      return NextResponse.json({ message: `Dispute ${dispute.number} opened.`, dispute }, { status: 201 })
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json({ error: error.issues[0]?.message || 'Validation error' }, { status: 400 })
      }
      console.error('Open dispute error:', error)
      return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
    }
  })
}
