import * as crypto from 'crypto'
import bcrypt from 'bcryptjs'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { isSmsConfigured, maskPhone, normalizePhone, sendPasswordResetOtpSms } from '@/lib/sms'
import { isEmailConfigured, sendPasswordResetEmail } from '@/lib/email'
import { sendTelegramNotificationWithRetry } from '@/lib/telegram'
import { logActivity, getClientIP } from '@/lib/security'

const requestSchema = z
  .object({
    identifier: z.string().trim().min(3).optional(),
    email: z.string().trim().email().optional(),
    phone: z.string().trim().min(7).optional(),
  })
  .refine((d) => Boolean(d.identifier || d.email || d.phone), {
    message: 'Enter your phone number or work email',
  })

const OTP_TTL_MS = 10 * 60 * 1000 // 10 minutes
const LINK_TTL_MS = 60 * 60 * 1000 // 1 hour

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const body = await req.json()
    const parsed = requestSchema.parse(body)
    const rawIdentifier = (parsed.identifier || parsed.email || parsed.phone || '').trim()
    const looksLikeEmail = rawIdentifier.includes('@')
    const normalizedPhone = !looksLikeEmail ? normalizePhone(rawIdentifier) : ''

    const user = await prisma.user.findFirst({
      where: looksLikeEmail
        ? { email: rawIdentifier.toLowerCase() }
        : {
            OR: [
              { phone: rawIdentifier },
              ...(normalizedPhone ? [{ phone: normalizedPhone }] : []),
              ...(normalizedPhone.startsWith('+251')
                ? [{ phone: `0${normalizedPhone.slice(4)}` }]
                : []),
            ],
          },
      include: { company: true },
    })

    // Return generic response when account doesn't exist (prevents enumeration)
    if (!user) {
      return NextResponse.json({
        message: 'If the account exists, a 6-digit reset code has been sent via SMS.',
        sent: true,
        channel: 'sms',
      })
    }

    if (user.status === 'DEACTIVATED') {
      return NextResponse.json(
        { error: 'This account has been deactivated. Contact your administrator.' },
        { status: 403 }
      )
    }

    // Generate both a 6-digit SMS OTP (10 min) and a fallback link token (1 hr)
    const otpCode = String(crypto.randomInt(100000, 1000000))
    const otpHash = await bcrypt.hash(otpCode, 10)
    const resetToken = crypto.randomBytes(32).toString('hex')

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetOtpHash: otpHash,
        passwordResetOtpExpires: new Date(Date.now() + OTP_TTL_MS),
        passwordResetOtpAttempts: 0,
        passwordResetToken: resetToken,
        passwordResetExpires: new Date(Date.now() + LINK_TTL_MS),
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
    const resetUrl = `${appUrl}/auth/reset-password?token=${resetToken}`

    let sentSms = false
    let sentEmail = false
    let sentTelegram = false
    const channels: string[] = []

    // 1. Primary: send 6-digit OTP via SMS
    if (user.phone && isSmsConfigured()) {
      try {
        await sendPasswordResetOtpSms({ to: user.phone, code: otpCode })
        sentSms = true
        channels.push('SMS')
      } catch (err) {
        console.error('Password reset SMS failed:', err)
      }
    }

    // 2. Also send via Telegram if linked (instant zero-cost backup)
    if (user.telegramLinked && user.telegramChatId) {
      const tgResult = await sendTelegramNotificationWithRetry({
        chatId: user.telegramChatId,
        text:
          `<b>Password Reset Code</b>\n\n` +
          `Your 6-digit TAF Procurement reset code is: <code>${otpCode}</code>\n` +
          `Expires in 10 minutes. Do not share this code.\n\n` +
          `Or open this link (valid 1 hour): ${resetUrl}`,
      })
      if (tgResult.sent) {
        sentTelegram = true
        channels.push('Telegram')
      }
    }

    // 3. Also send reset link via Email if SMTP/Resend is configured
    if (!sentSms && isEmailConfigured()) {
      try {
        await sendPasswordResetEmail({
          to: user.email,
          fullName: user.fullName,
          resetUrl,
        })
        sentEmail = true
        channels.push('Email')
      } catch (err) {
        console.error('Password reset email failed:', err)
      }
    }

    if (!sentSms && !sentTelegram && !sentEmail) {
      const missingPhone = !user.phone
      return NextResponse.json(
        {
          error: missingPhone
            ? 'No phone number is saved on this account for SMS reset. Ask your admin to update your phone number.'
            : 'SMS delivery is not configured on the server yet. Set AFROMESSAGE_API_KEY (Ethiopia) or TWILIO_ACCOUNT_SID/TWILIO_AUTH_TOKEN/TWILIO_FROM_NUMBER in Vercel.',
        },
        { status: missingPhone ? 400 : 503 }
      )
    }

    return NextResponse.json({
      sent: true,
      channel: channels.join(' & '),
      maskedPhone: user.phone ? maskPhone(user.phone) : undefined,
      message: `A 6-digit reset code has been sent via ${channels.join(' & ')}.`,
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Enter a valid phone number or email address.' },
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
