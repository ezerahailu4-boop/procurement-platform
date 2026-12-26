import { NextResponse } from 'next/server'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export async function GET(): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const admin = isPlatformAdmin(user)

    const [company, users, activityCount] = await Promise.all([
      prisma.company.findUnique({
        where: { id: user.companyId },
        select: { id: true, name: true, status: true, type: true, createdAt: true },
      }),
      prisma.user.findMany({
        where: admin ? {} : { companyId: user.companyId },
        select: { id: true, status: true, telegramLinked: true },
      }),
      prisma.activityLog.count({
        where: admin ? {} : { companyId: user.companyId },
      }),
    ])

    const activeUsers = users.filter((u) => u.status === 'ACTIVE').length
    const telegramLinked = users.filter((u) => u.telegramLinked).length

    return NextResponse.json({
      company,
      stats: {
        totalUsers: users.length,
        activeUsers,
        telegramLinked,
        recentActivity: activityCount,
      },
    })
  } catch (error) {
    if ((error as { digest?: string })?.digest === 'HANGING_PROMISE_REJECTION') {
      throw error
    }
    console.error('Dashboard stats error:', error)
    return NextResponse.json(
      { error: 'Something went wrong. Try again.' },
      { status: 500 }
    )
  }
}
