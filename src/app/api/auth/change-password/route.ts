import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser } from '@/lib/auth'
import { verifyPassword, hashPassword } from '@/lib/auth'
import { logActivity, getClientIP } from '@/lib/security'
import { createNotification } from '@/lib/notifications'

const schema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
})

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json()
    const { currentPassword, newPassword } = schema.parse(body)

    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
    })

    if (!dbUser || !dbUser.passwordHash) {
      return NextResponse.json(
        { error: 'User not found or no password set' },
        { status: 404 }
      )
    }

    const isValid = await verifyPassword(currentPassword, dbUser.passwordHash)
    if (!isValid) {
      return NextResponse.json(
        { error: 'Current password is incorrect' },
        { status: 400 }
      )
    }

    const passwordHash = await hashPassword(newPassword)

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
      },
    })

    await logActivity({
      companyId: user.companyId,
      userId: user.id,
      action: 'PASSWORD_CHANGED',
      entity: 'User',
      entityId: user.id,
      channel: 'WEBSITE',
      ipAddress: getClientIP(req),
    })

    await createNotification({
      companyId: user.companyId,
      userId: user.id,
      type: 'SECURITY',
      title: 'Password Changed',
      message: 'Your account password was just changed. If this was not you, reset it immediately.',
    }).catch(() => {})

    return NextResponse.json({ message: 'Password changed successfully' })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.flatten().fieldErrors },
        { status: 400 }
      )
    }
    console.error('Change password error:', error)
    return NextResponse.json(
      { error: 'Something went wrong. Try again.' },
      { status: 500 }
    )
  }
}
