import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser, verifyPassword, hashPin } from '@/lib/auth'
import { logActivity, getClientIP } from '@/lib/security'
import { pinResetRequestSchema, pinResetConfirmSchema } from '@/lib/validations'
import { sendEmail } from '@/lib/email'

function escapeHtml(v: string): string {
  return v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

// POST /api/auth/pin-reset - verify password and email a one-time PIN reset link
export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const sessionUser = await getSessionUser()
    if (!sessionUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json()
    const { password } = pinResetRequestSchema.parse(body)

    const dbUser = await prisma.user.findUnique({ where: { id: sessionUser.id } })
    if (!dbUser || !dbUser.passwordHash) {
      return NextResponse.json({ error: 'Account not found' }, { status: 404 })
    }

    const valid = await verifyPassword(password, dbUser.passwordHash)
    if (!valid) {
      return NextResponse.json({ error: 'Incorrect password' }, { status: 401 })
    }

    const token = crypto.randomBytes(32).toString('hex')
    const expires = new Date(Date.now() + 60 * 60 * 1000) // 1 hour

    await prisma.user.update({
      where: { id: dbUser.id },
      data: { pinResetToken: token, pinResetExpires: expires },
    })

    await logActivity({
      companyId: dbUser.companyId,
      userId: dbUser.id,
      action: 'PIN_RESET_REQUESTED',
      entity: 'User',
      entityId: dbUser.id,
      channel: 'WEBSITE',
      ipAddress: getClientIP(req),
    })

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin
    const resetUrl = `${appUrl}/settings?pinResetToken=${token}`

    let emailSent = true
    try {
      await sendEmail({
        to: dbUser.email,
        subject: 'Reset your 6-digit PIN',
        html: `
          <h2>PIN Reset Request</h2>
          <p>Hi ${escapeHtml(dbUser.fullName)},</p>
          <p>Click the button below to set a new 6-digit PIN. This link expires in 1 hour.</p>
          <p><a href="${escapeHtml(resetUrl)}" style="background:#2563eb;color:#fff;padding:12px 24px;text-decoration:none;border-radius:8px;display:inline-block;">Reset PIN</a></p>
        `,
        text: `Hi ${dbUser.fullName}, reset your 6-digit PIN here (valid 1 hour): ${resetUrl}`,
      })
    } catch (err) {
      emailSent = false
      console.error('Failed to send PIN reset email:', err)
    }

    return NextResponse.json({
      message: emailSent
        ? 'PIN reset link sent to your email.'
        : 'PIN reset link generated, but SMTP email delivery is not configured yet.',
      emailSent,
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.flatten().fieldErrors },
        { status: 400 }
      )
    }
    console.error('PIN reset request error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}

// PUT /api/auth/pin-reset - confirm one-time token and set a new 6-digit PIN
export async function PUT(req: NextRequest): Promise<NextResponse> {
  try {
    const body = await req.json()
    const { token, newPin } = pinResetConfirmSchema.parse(body)

    const user = await prisma.user.findFirst({
      where: {
        pinResetToken: token,
        pinResetExpires: { gt: new Date() },
        status: 'ACTIVE',
      },
    })

    if (!user) {
      return NextResponse.json({ error: 'Invalid or expired PIN reset link' }, { status: 400 })
    }

    const pinHash = await hashPin(newPin)

    await prisma.user.update({
      where: { id: user.id },
      data: { pinHash, pinResetToken: null, pinResetExpires: null },
    })

    await logActivity({
      companyId: user.companyId,
      userId: user.id,
      action: 'PIN_RESET_COMPLETED',
      entity: 'User',
      entityId: user.id,
      channel: 'WEBSITE',
      ipAddress: getClientIP(req),
    })

    return NextResponse.json({ message: 'PIN reset successfully' })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.flatten().fieldErrors },
        { status: 400 }
      )
    }
    console.error('PIN reset confirm error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}
