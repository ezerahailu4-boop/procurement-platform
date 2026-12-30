import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser } from '@/lib/auth'
import { logActivity, getClientIP, withAuth } from '@/lib/security'
import { hasPermission } from '@/lib/stage3-rules'
import { supplierReviewSchema } from '@/lib/stage3-validations'
import { notifyCompanyAdmins } from '@/lib/notifications'

// GET /api/reviews?supplierId=...
export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const supplierId = new URL(req.url).searchParams.get('supplierId') || user.companyId
    const reviews = await prisma.supplierReview.findMany({
      where: { supplierId },
      include: {
        buyer: { select: { name: true } },
        order: { select: { number: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    })

    const avg =
      reviews.length > 0
        ? Math.round((reviews.reduce((s, r) => s + r.stars, 0) / reviews.length) * 10) / 10
        : null

    return NextResponse.json({ avgRating: avg, count: reviews.length, reviews })
  } catch (error) {
    console.error('Get reviews error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}

// POST /api/reviews — buyer rates & reviews supplier from received or cancelled order (once per order)
export async function POST(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (user, req) => {
    try {
      const body = await req.json()
      const data = supplierReviewSchema.parse(body)

      const order = await prisma.order.findUnique({ where: { id: data.orderId } })
      if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 })
      if (order.buyerId !== user.companyId) {
        return NextResponse.json({ error: 'Only the buying company can review this order.' }, { status: 403 })
      }
      if (!hasPermission(user, 'REVIEW_SUPPLIER')) {
        return NextResponse.json({ error: 'You do not have permission to review suppliers.' }, { status: 403 })
      }
      if (!order.goodsReceivedAt && order.status !== 'CANCELLED') {
        return NextResponse.json(
          { error: 'Reviews can only be added on received or cancelled orders.' },
          { status: 400 }
        )
      }

      const existing = await prisma.supplierReview.findUnique({ where: { orderId: order.id } })
      if (existing) {
        return NextResponse.json({ error: 'This order already has a review' }, { status: 409 })
      }

      const review = await prisma.supplierReview.create({
        data: {
          orderId: order.id,
          buyerId: order.buyerId,
          supplierId: order.supplierId,
          userId: user.id,
          stars: data.stars,
          comment: data.comment?.trim() || null,
        },
      })

      await logActivity({
        companyId: order.buyerId,
        userId: user.id,
        action: 'SUPPLIER_REVIEWED',
        entity: 'SupplierReview',
        entityId: review.id,
        newValue: `${data.stars}/5 on ${order.number}`,
        channel: 'WEBSITE',
        ipAddress: getClientIP(req),
      })

      await notifyCompanyAdmins({
        companyId: order.supplierId,
        type: 'SYSTEM',
        title: 'New Supplier Review',
        message: `You received a ${data.stars}-star review for order ${order.number}.`,
      })

      return NextResponse.json({ message: 'Review submitted.', review }, { status: 201 })
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json({ error: error.issues[0]?.message || 'Validation error' }, { status: 400 })
      }
      console.error('Submit review error:', error)
      return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
    }
  })
}
