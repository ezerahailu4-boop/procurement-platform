import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { hashPassword, hashPin } from '@/lib/auth'
import { logActivity, getClientIP } from '@/lib/security'
import { acceptInviteSchema } from '@/lib/validations'
import { notifyCompanyAdmins } from '@/lib/notifications'

// GET /api/users/accept-invite?token=... - public metadata for invite screen (no secrets)
export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const token = new URL(req.url).searchParams.get('token') || ''
    if (!token) {
      return NextResponse.json({ error: 'Missing invite token' }, { status: 400 })
    }

    const user = await prisma.user.findFirst({
      where: {
        inviteToken: token,
        inviteExpires: { gt: new Date() },
        status: 'INVITED',
      },
      include: { company: { select: { name: true, status: true } } },
    })

    if (!user) {
      return NextResponse.json({ error: 'Invalid or expired invite link' }, { status: 404 })
    }

    const perms = user.permissions ? user.permissions.split(',').filter(Boolean) : []
    const requiresSignature = user.role === 'SIGNER' || perms.includes('SIGNER')
    const requiresPin =
      requiresSignature || user.role === 'SELECTOR' || perms.includes('SELECTOR')

    return NextResponse.json({
      fullName: user.fullName,
      email: user.email,
      companyName: user.company.name,
      companyStatus: user.company.status,
      role: user.role,
      permissions: perms,
      requiresSignature,
      requiresPin,
    })
  } catch (error) {
    console.error('Get invite error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}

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
      return NextResponse.json({ error: 'Invalid or expired invite token' }, { status: 400 })
    }

    if (user.company.status !== 'ACTIVE') {
      return NextResponse.json({ error: 'Company is not active yet' }, { status: 403 })
    }

    // Safety check: block activating if another user or company already owns this email
    const normalizedEmail = user.email.trim().toLowerCase()
    const [otherUser, otherCompany] = await Promise.all([
      prisma.user.findFirst({
        where: {
          id: { not: user.id },
          email: { equals: normalizedEmail, mode: 'insensitive' },
        },
        select: { id: true },
      }),
      prisma.company.findFirst({
        where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
        select: { id: true },
      }),
    ])
    if (otherUser || otherCompany) {
      return NextResponse.json(
        { error: 'This email is already in use by another account or company.' },
        { status: 409 }
      )
    }

    const perms = user.permissions ? user.permissions.split(',').filter(Boolean) : []
    const requiresSignature = user.role === 'SIGNER' || perms.includes('SIGNER')
    const requiresPin =
      requiresSignature || user.role === 'SELECTOR' || perms.includes('SELECTOR')

    if (requiresSignature && !signatureImageUrl) {
      return NextResponse.json(
        { error: 'Signature image (PNG or JPG, max 2 MB) is required for signers.' },
        { status: 400 }
      )
    }

    if (requiresPin && (!pin || !/^\d{6}$/.test(pin))) {
      return NextResponse.json(
        { error: 'A 6-digit PIN is required for signers and selectors.' },
        { status: 400 }
      )
    }

    const passwordHash = await hashPassword(password)
    const updateData: {
      passwordHash: string
      phone: string
      status: string
      inviteToken: null
      inviteExpires: null
      signatureImageUrl?: string
      pinHash?: string
    } = {
      passwordHash,
      phone,
      status: 'ACTIVE',
      inviteToken: null,
      inviteExpires: null,
    }

    if (signatureImageUrl) updateData.signatureImageUrl = signatureImageUrl
    if (pin) updateData.pinHash = await hashPin(pin)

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
      oldValue: 'INVITED',
      newValue: 'ACTIVE',
      channel: 'WEBSITE',
      ipAddress: getClientIP(req),
    })

    await notifyCompanyAdmins({
      companyId: user.companyId,
      type: 'INVITE',
      title: 'Team Member Joined',
      message: `${updated.fullName} (${updated.email}) accepted the invite and activated their ${updated.role} account.`,
    }).catch(() => {})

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
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}
