import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'

const isSqlite = () => (process.env.DATABASE_URL || '').startsWith('file:')

// GET /api/orders?status=&search=&from=&to=
export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { searchParams } = new URL(req.url)
    const status = searchParams.get('status')?.trim() || ''
    const search = searchParams.get('search')?.trim() || ''
    const from = searchParams.get('from')?.trim() || ''
    const to = searchParams.get('to')?.trim() || ''

    if (from && to && new Date(from).getTime() > new Date(to).getTime()) {
      return NextResponse.json({ error: 'Start date cannot be after end date.' }, { status: 400 })
    }

    const admin = isPlatformAdmin(user)
    const where: Record<string, unknown> = {}

    if (!admin) {
      where.OR = [{ buyerId: user.companyId }, { supplierId: user.companyId }]
    }
    if (status && status !== 'ALL') {
      where.status = status
    }
    if (from || to) {
      const range: Record<string, Date> = {}
      if (from) range.gte = new Date(`${from}T00:00:00.000Z`)
      if (to) range.lte = new Date(`${to}T23:59:59.999Z`)
      where.createdAt = range
    }
    if (search) {
      const contains = isSqlite()
        ? { contains: search }
        : { contains: search, mode: 'insensitive' as const }
      const searchCond = [
        { number: contains },
        { buyer: { name: contains } },
        { supplier: { name: contains } },
        { rfq: { number: contains } },
        { rfq: { title: contains } },
      ]
      if (where.OR) {
        where.AND = [{ OR: where.OR }, { OR: searchCond }]
        delete where.OR
      } else {
        where.OR = searchCond
      }
    }

    const orders = await prisma.order.findMany({
      where,
      include: {
        buyer: { select: { id: true, name: true, city: true } },
        supplier: { select: { id: true, name: true, city: true } },
        rfq: { select: { id: true, number: true, title: true } },
        quotation: { select: { id: true, number: true } },
        review: { select: { id: true, stars: true } },
        _count: { select: { disputes: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    })

    return NextResponse.json(
      orders.map((o) => ({
        id: o.id,
        number: o.number,
        status: o.status,
        deliveryStatus: o.deliveryStatus,
        paymentTerm: o.paymentTerm,
        paymentStatus: o.paymentStatus,
        deliveryNeeded: o.deliveryNeeded,
        expectedDeliveryDate: o.expectedDeliveryDate?.toISOString() || null,
        goodsReceivedAt: o.goodsReceivedAt?.toISOString() || null,
        currency: o.currency,
        subtotal: Number(o.subtotal),
        vatTotal: Number(o.vatTotal),
        deliveryFee: Number(o.deliveryFee),
        total: Number(o.total),
        createdAt: o.createdAt.toISOString(),
        buyer: o.buyer,
        supplier: o.supplier,
        rfq: o.rfq,
        quotation: o.quotation,
        review: o.review,
        disputesCount: o._count.disputes,
        viewerSide:
          o.buyerId === user.companyId ? 'BUYER' : o.supplierId === user.companyId ? 'SUPPLIER' : 'ADMIN',
      }))
    )
  } catch (error) {
    if ((error as { digest?: string })?.digest === 'HANGING_PROMISE_REJECTION') throw error
    console.error('List orders error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}
