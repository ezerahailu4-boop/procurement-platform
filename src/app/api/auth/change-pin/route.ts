import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser } from '@/lib/auth'
import { verifyPin, hashPin } from '@/lib/auth'
import { logActivity, getClientIP } from '@/lib/security'
import { createNotification } from '@/lib/notifications'

const schema = z.object({
  currentPin: z.string().length(6, 'Current PIN must be 6 digits').regex(/^\d{6}$/, 'PIN must be 6 digits'),
  newPin: z.string().length(6, 'New PIN must be 6 digits').regex(/^\d{6}$/, 'PIN must be 6 digits'),
})

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json()
    const { currentPin, newPin } = schema.parse(body)

    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
    })

    if (!dbUser || !dbUser.pinHash) {
      return NextResponse.json(
        { error: 'No PIN set for this account' },
        { status: 404 }
      )
    }

    const isValid = await verifyPin(currentPin, dbUser.pinHash)
    if (!isValid) {
      return NextResponse.json(
        { error: 'Current PIN is incorrect' },
        { status: 400 }
      )
    }

    const pinHash = await hashPin(newPin)

    await prisma.user.update({
      where: { id: user.id },
      data: { pinHash },
    })

    await logActivity({
      companyId: user.companyId,
      userId: user.id,
      action: 'PIN_CHANGED',
      entity: 'User',
      entityId: user.id,
      channel: 'WEBSITE',
      ipAddress: getClientIP(req),
    })

    await createNotification({
      companyId: user.companyId,
      userId: user.id,
      type: 'SECURITY',
      title: 'Signing PIN Changed',
      message: 'Your 6-digit signing PIN was just updated.',
    }).catch(() => {})

    return NextResponse.json({ message: 'PIN changed successfully' })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.flatten().fieldErrors },
        { status: 400 }
      )
    }
    console.error('Change PIN error:', error)
    return NextResponse.json(
      { error: 'Something went wrong. Try again.' },
      { status: 500 }
    )
  }
}
