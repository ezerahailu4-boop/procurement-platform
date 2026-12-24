import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { hashPassword, hashPin } from '@/lib/auth'
import { logActivity, getClientIP } from '@/lib/security'
import { acceptInviteSchema } from '@/lib/validations'

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const body = await req.json()
    const { inviteToken, password, phone, signatureImageUrl, pin } =
      acceptInviteSchema.parse(body)

    const user = await prisma.user.findFirst({
      where: {
        inviteToken,
        inviteExpires: { gt: new Date() },
        status: 'INVITED',
      },
      include: { company: true },
    })

    if (!user) {
      return NextResponse.json(
        { error: 'Invalid or expired invite token' },
        { status: 400 }
      )
    }

    // Check company is active
    if (user.company.status !== 'ACTIVE') {
      return NextResponse.json(
        { error: 'Company is not active yet' },
        { status: 403 }
      )
    }

    const passwordHash = await hashPassword(password)
    const updateData: any = {
      passwordHash,
      phone,
      status: 'ACTIVE',
      inviteToken: null,
      inviteExpires: null,
    }

    if (signatureImageUrl) {
      updateData.signatureImageUrl = signatureImageUrl
    }

    if (pin) {
      updateData.pinHash = await hashPin(pin)
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: updateData,
    })

    await logActivity({
      companyId: user.companyId,
      userId: user.id,
      action: 'INVITE_ACCEPTED',
      entity: 'User',
      entityId: user.id,
      channel: 'WEBSITE',
      ipAddress: getClientIP(req),
    })

    return NextResponse.json({
      message: 'Invite accepted. Account activated.',
      user: {
        id: updated.id,
        fullName: updated.fullName,
        email: updated.email,
        role: updated.role,
        telegramCode: updated.telegramCode,
        telegramLinked: updated.telegramLinked,
      },
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.flatten().fieldErrors },
        { status: 400 }
      )
    }
    console.error('Accept invite error:', error)
    return NextResponse.json(
      { error: 'Something went wrong. Try again.' },
      { status: 500 }
    )
  }
}
