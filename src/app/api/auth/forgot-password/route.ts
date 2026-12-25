import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { isEmailConfigured, sendPasswordResetEmail } from '@/lib/email'
import { sendTelegramNotificationWithRetry } from '@/lib/telegram'
import { logActivity, getClientIP } from '@/lib/security'
import * as crypto from 'crypto'

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const body = await req.json()
    const { email } = z.object({ email: z.string().email() }).parse(body)

    const user = await prisma.user.findFirst({
      where: { email },
      include: { company: true },
    })

    // Always return generic success when account doesn't exist (prevents email enumeration)
    if (!user) {
      return NextResponse.json({ message: 'If the email exists, a reset link has been sent.' })
    }

    const token = crypto.randomBytes(32).toString('hex')
    const expires = new Date(Date.now() + 60 * 60 * 1000) // 1 hour

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetToken: token,
        passwordResetExpires: expires,
      },
    })

    await logActivity({
      companyId: user.companyId,
      userId: user.id,
      action: 'PASSWORD_RESET_REQUESTED',
      entity: 'User',
      entityId: user.id,
      channel: 'WEBSITE',
      ipAddress: getClientIP(req),
    })

    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/+$/, '')
    const resetUrl = `${appUrl}/auth/reset-password?token=${token}`

    let sentEmail = false
    let sentTelegram = false

    // 1. Primary: send reset link via Email (Resend API or SMTP)
    if (isEmailConfigured()) {
      try {
        await sendPasswordResetEmail({
          to: user.email,
          fullName: user.fullName,
          resetUrl,
        })
        sentEmail = true
      } catch (err) {
        console.error('Password reset email send failed:', err)
      }
    }

    // 2. Backup / dual-channel: also send via Telegram if the user linked their bot
    if (user.telegramLinked && user.telegramChatId) {
      const tgResult = await sendTelegramNotificationWithRetry({
        chatId: user.telegramChatId,
        text:
          `<b>Password Reset Request</b>\n\n` +
          `Hi ${user.fullName.replaceAll('<', '&lt;').replaceAll('>', '&gt;')}, open the link below to reset your password (valid for 1 hour):\n` +
          `${resetUrl}`,
      })
      sentTelegram = tgResult.sent
    }

    if (!sentEmail && !sentTelegram) {
      return NextResponse.json(
        {
          error:
            'Email delivery is not configured yet on the server (set SMTP or RESEND_API_KEY in Vercel). Contact your platform admin to reset your password.',
        },
        { status: 503 }
      )
    }

    return NextResponse.json({
      message: sentEmail
        ? 'If the email exists, a reset link has been sent.'
        : 'A password reset link has been sent to your linked Telegram account.',
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.flatten().fieldErrors },
        { status: 400 }
      )
    }
    console.error('Forgot password error:', error)
    return NextResponse.json(
      { error: 'Something went wrong. Try again.' },
      { status: 500 }
    )
  }
}
