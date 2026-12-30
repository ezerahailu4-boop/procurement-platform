import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { logActivity, getClientIP, withAuth } from '@/lib/security'
import { cancellationReviewDecisionSchema } from '@/lib/stage3-validations'
import { notifyCompanyAdmins } from '@/lib/notifications'

// GET /api/cancellation-reviews — platform admin reviews supplier & post-payment cancellations
export async function GET(): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!isPlatformAdmin(user)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const reviews = await prisma.cancellationReview.findMany({
      include: {
        order: {
          select: {
            id: true,
            number: true,
            status: true,
            paymentStatus: true,
            total: true,
            buyer: { select: { id: true, name: true } },
          },
        },
        supplier: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    })

    return NextResponse.json(
      reviews.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
        reviewedAt: r.reviewedAt?.toISOString() || null,
        order: { ...r.order, total: Number(r.order.total) },
      }))
    )
  } catch (error) {
    console.error('List cancellation reviews error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}

// POST /api/cancellation-reviews — Admin accepts or flags cancellation
export async function POST(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (user, req) => {
    if (!isPlatformAdmin(user)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    try {
      const body = await req.json()
      const data = cancellationReviewDecisionSchema.parse(body)

      const review = await prisma.cancellationReview.findUnique({
        where: { id: data.reviewId },
        include: { order: { select: { id: true, number: true } }, supplier: { select: { name: true } } },
      })
      if (!review) return NextResponse.json({ error: 'Cancellation review not found' }, { status: 404 })
      if (review.status !== 'PENDING') {
        return NextResponse.json({ error: 'This cancellation has already been reviewed.' }, { status: 400 })
      }

      await prisma.cancellationReview.update({
        where: { id: review.id },
        data: {
          status: data.decision,
          decisionNote: data.note?.trim() || null,
          reviewedBy: user.id,
          reviewedAt: new Date(),
        },
      })

      await logActivity({
        companyId: review.supplierId,
        userId: user.id,
        action: `CANCELLATION_REVIEW_${data.decision}`,
        entity: 'CancellationReview',
        entityId: review.id,
        oldValue: 'PENDING',
        newValue: `${data.decision}${data.note ? `: ${data.note.trim()}` : ''}`,
        channel: 'WEBSITE',
        ipAddress: getClientIP(req),
      })
      if (data.decision === 'FLAGGED') {
        await prisma.activityLog
          .updateMany({
            where: { entityId: review.id, action: 'CANCELLATION_REVIEW_FLAGGED' },
            data: { flagged: true, recordNumber: review.order.number },
          })
          .catch(() => {})

        const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000)
        const flagCount = await prisma.cancellationReview.count({
          where: { supplierId: review.supplierId, status: 'FLAGGED', reviewedAt: { gte: ninetyDaysAgo } },
        })
        await notifyCompanyAdmins({
          companyId: review.supplierId,
          type: 'SUSPENSION',
          title: 'Cancellation Flagged Warning',
          message: `Your cancellation for order ${review.order.number} was flagged. Note: ${data.note?.trim()}. You now have ${flagCount} flag(s) in the last 90 days (3 lowers search ranking).`,
        })
      }

      return NextResponse.json({
        message:
          data.decision === 'FLAGGED'
            ? 'Cancellation flagged and supplier warned.'
            : 'Cancellation accepted.',
      })
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json({ error: error.issues[0]?.message || 'Validation error' }, { status: 400 })
      }
      console.error('Review cancellation error:', error)
      return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
    }
  })
}
