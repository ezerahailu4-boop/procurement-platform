import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser, verifyPassword, hashPin } from '@/lib/auth'
import { logActivity, getClientIP } from '@/lib/security'
import { pinResetRequestSchema, pinResetConfirmSchema } from '@/lib/validations'
import { isEmailConfigured, sendEmail } from '@/lib/email'
import { sendTelegramNotificationWithRetry } from '@/lib/telegram'
import { createNotification } from '@/lib/notifications'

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

    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin).replace(/\/+$/, '')
    const resetUrl = `${appUrl}/settings?pinResetToken=${token}`

    const channels: string[] = []
    let emailSent = false
    let telegramSent = false

    // 1. Send via Telegram if linked (instant, zero-cost one-click link)
    if (dbUser.telegramLinked && dbUser.telegramChatId) {
      const tg = await sendTelegramNotificationWithRetry({
        chatId: dbUser.telegramChatId,
        text:
          `<b>PIN Reset Request</b>\n\n` +
          `Open this link within 1 hour to set a new 6-digit PIN:\n${resetUrl}\n\n` +
          `If you did not request this, change your password right away.`,
      })
      if (tg.sent) {
        telegramSent = true
        channels.push('Telegram')
      }
    }

    // 2. Send TAF-branded email link
    if (isEmailConfigured()) {
      try {
        await sendEmail({
          to: dbUser.email,
          subject: 'Reset your 6-digit TAF Procurement PIN',
          html: `
            <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:520px;margin:0 auto;border:1px solid #e4ded5;border-radius:12px;overflow:hidden;background:#ffffff;color:#221b17;">
              <div style="height:4px;background:linear-gradient(90deg,#15803d 0%,#15803d 22%,#d9a006 22%,#d9a006 42%,#b91c1c 42%,#b91c1c 64%,#e65a0e 64%,#f68221 100%);"></div>
              <div style="padding:24px 28px;">
                <div style="font-size:15px;font-weight:800;margin-bottom:12px;">TAF <span style="color:#e65a0e;">Procurement</span></div>
                <h2 style="margin:0 0 12px 0;font-size:20px;">PIN Reset Request</h2>
                <p style="font-size:14px;line-height:1.6;color:#4a3f38;">Hi ${escapeHtml(dbUser.fullName)},</p>
                <p style="font-size:14px;line-height:1.6;color:#4a3f38;">Click the button below to set a new 6-digit signing PIN. This link expires in 1 hour.</p>
                <p style="margin:22px 0;"><a href="${escapeHtml(resetUrl)}" style="background:#e65a0e;color:#ffffff;padding:12px 24px;text-decoration:none;border-radius:8px;font-weight:600;display:inline-block;">Reset 6-Digit PIN</a></p>
                <p style="font-size:12px;color:#7a6f66;">If you did not request this, change your password immediately.</p>
              </div>
            </div>
          `,
          text: `Hi ${dbUser.fullName}, reset your 6-digit PIN here (valid 1 hour): ${resetUrl}`,
        })
        emailSent = true
        channels.push('Email')
      } catch (err) {
        console.error('Failed to send PIN reset email:', err)
      }
    }

    if (!emailSent && !telegramSent) {
      return NextResponse.json(
        {
          error:
            'Could not send PIN reset link. Email delivery is not configured and Telegram is not linked on your account.',
        },
        { status: 503 }
      )
    }

    return NextResponse.json({
      message: `PIN reset link sent via ${channels.join(' & ')}. Click the link to jump straight to setting your new PIN.`,
      emailSent,
      telegramSent,
      channel: channels.join(' & '),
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
      data: {
        pinHash,
        pinResetToken: null,
        pinResetExpires: null,
        pinFailedAttempts: 0,
        pinLockedUntil: null,
      },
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

    await createNotification({
      companyId: user.companyId,
      userId: user.id,
      type: 'SECURITY',
      title: 'Signing PIN Reset',
      message: 'Your 6-digit signing PIN was just reset and any lockout was cleared.',
    }).catch(() => {})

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
