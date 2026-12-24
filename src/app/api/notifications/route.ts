import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'

// GET /api/notifications - list notifications for the current user (plus unread count)
export async function GET(): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const where = isPlatformAdmin(user)
      ? { OR: [{ userId: user.id }, { companyId: user.companyId }, { type: 'REGISTRATION' }] }
      : { OR: [{ userId: user.id }, { companyId: user.companyId, userId: null }] }

    const notifications = await prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
    })

    const unreadCount = notifications.filter((n) => !n.read).length

    return NextResponse.json({ notifications, unreadCount })
  } catch (error) {
    console.error('List notifications error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}

// PATCH /api/notifications - mark one or all notifications as read
export async function PATCH(req: NextRequest): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json()
    const { id, markAll } = body ?? {}

    if (markAll) {
      const where = isPlatformAdmin(user)
        ? { read: false, OR: [{ userId: user.id }, { companyId: user.companyId }, { type: 'REGISTRATION' }] }
        : { read: false, OR: [{ userId: user.id }, { companyId: user.companyId, userId: null }] }

      await prisma.notification.updateMany({ where, data: { read: true } })
      return NextResponse.json({ message: 'All notifications marked as read' })
    }

    if (!id || typeof id !== 'string') {
      return NextResponse.json({ error: 'Missing notification id' }, { status: 400 })
    }

    const notif = await prisma.notification.findUnique({ where: { id } })
    if (!notif) {
      return NextResponse.json({ error: 'Notification not found' }, { status: 404 })
    }

    const allowed =
      notif.userId === user.id ||
      notif.companyId === user.companyId ||
      isPlatformAdmin(user)
    if (!allowed) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    await prisma.notification.update({ where: { id }, data: { read: true } })
    return NextResponse.json({ message: 'Marked as read' })
  } catch (error) {
    console.error('Update notification error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}
