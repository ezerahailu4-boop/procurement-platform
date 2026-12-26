import { NextRequest, NextResponse } from 'next/server'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

const DEFAULT_LIMIT = 50
const MAX_LIMIT = 200

export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const rawLimit = parseInt(searchParams.get('limit') || String(DEFAULT_LIMIT), 10)
    const limit = Number.isFinite(rawLimit)
      ? Math.min(Math.max(rawLimit, 1), MAX_LIMIT)
      : DEFAULT_LIMIT

    const logs = await prisma.activityLog.findMany({
      where: isPlatformAdmin(user) ? {} : { companyId: user.companyId },
      include: {
        user: {
          select: { fullName: true, email: true },
        },
        company: {
          select: { name: true, type: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    })

    return NextResponse.json(logs)
  } catch (error) {
    if ((error as { digest?: string })?.digest === 'HANGING_PROMISE_REJECTION') {
      throw error
    }
    console.error('Activity logs error:', error)
    return NextResponse.json(
      { error: 'Something went wrong. Try again.' },
      { status: 500 }
    )
  }
}
