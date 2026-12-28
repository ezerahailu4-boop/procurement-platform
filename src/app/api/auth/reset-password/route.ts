import bcrypt from 'bcryptjs'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { hashPassword } from '@/lib/auth'
import { normalizePhone } from '@/lib/sms'
import { logActivity, getClientIP } from '@/lib/security'
import { resetPasswordSchema } from '@/lib/validations'
import { createNotification } from '@/lib/notifications'

const otpResetSchema = z.object({
  identifier: z.string().trim().min(3, 'Phone number or email is required'),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit reset code'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
})

const MAX_OTP_ATTEMPTS = 5

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const body = await req.json()

    // Flow A: 6-digit SMS / Telegram OTP reset
    if (typeof body?.code === 'string' && typeof body?.identifier === 'string') {
      const { identifier, code, password } = otpResetSchema.parse(body)
      const looksLikeEmail = identifier.includes('@')
      const normalizedPhone = !looksLikeEmail ? normalizePhone(identifier) : ''

      const user = await prisma.user.findFirst({
        where: looksLikeEmail
          ? { email: identifier.toLowerCase() }
          : {
              OR: [
                { phone: identifier },
                ...(normalizedPhone ? [{ phone: normalizedPhone }] : []),
                ...(normalizedPhone.startsWith('+251')
                  ? [{ phone: `0${normalizedPhone.slice(4)}` }]
                  : []),
              ],
            },
      })

      if (!user || !user.passwordResetOtpHash || !user.passwordResetOtpExpires) {
        return NextResponse.json(
          { error: 'Invalid or expired reset code. Request a new code.' },
          { status: 400 }
        )
      }

      if (user.status === 'DEACTIVATED') {
        return NextResponse.json(
          { error: 'This account has been deactivated. Contact your administrator.' },
          { status: 403 }
        )
      }

      if (new Date() > user.passwordResetOtpExpires) {
        await prisma.user.update({
          where: { id: user.id },
          data: { passwordResetOtpHash: null, passwordResetOtpExpires: null, passwordResetOtpAttempts: 0 },
        })
        return NextResponse.json(
          { error: 'This code has expired. Please request a new reset code.' },
          { status: 400 }
        )
      }

      if (user.passwordResetOtpAttempts >= MAX_OTP_ATTEMPTS) {
        await prisma.user.update({
          where: { id: user.id },
          data: { passwordResetOtpHash: null, passwordResetOtpExpires: null, passwordResetOtpAttempts: 0 },
        })
        return NextResponse.json(
          { error: 'Too many wrong codes. Please request a new reset code.' },
          { status: 429 }
        )
      }

      const valid = await bcrypt.compare(code, user.passwordResetOtpHash)
      if (!valid) {
        const nextAttempts = user.passwordResetOtpAttempts + 1
        await prisma.user.update({
          where: { id: user.id },
          data:
            nextAttempts >= MAX_OTP_ATTEMPTS
              ? { passwordResetOtpHash: null, passwordResetOtpExpires: null, passwordResetOtpAttempts: 0 }
              : { passwordResetOtpAttempts: nextAttempts },
        })
        return NextResponse.json(
          {
            error:
              nextAttempts >= MAX_OTP_ATTEMPTS
                ? 'Too many wrong codes. Please request a new reset code.'
                : `Incorrect code. ${MAX_OTP_ATTEMPTS - nextAttempts} attempt(s) remaining.`,
          },
          { status: 400 }
        )
      }

      const passwordHash = await hashPassword(password)
      await prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash,
          passwordResetOtpHash: null,
          passwordResetOtpExpires: null,
          passwordResetOtpAttempts: 0,
          passwordResetToken: null,
          passwordResetExpires: null,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      })

      await logActivity({
        companyId: user.companyId,
        userId: user.id,
        action: 'PASSWORD_RESET_COMPLETED',
        entity: 'User',
        entityId: user.id,
        channel: 'WEBSITE',
        ipAddress: getClientIP(req),
      })

      await createNotification({
        companyId: user.companyId,
        userId: user.id,
        type: 'SECURITY',
        title: 'Password Reset Successful',
        message: 'Your account password was just reset. If this was not you, contact your administrator immediately.',
      }).catch(() => {})

      return NextResponse.json({ message: 'Password reset successfully' })
    }

    // Flow B: Link token reset (/auth/reset-password?token=...)
    const { token, password } = resetPasswordSchema.parse(body)

    const user = await prisma.user.findFirst({
      where: {
        passwordResetToken: token,
        passwordResetExpires: { gt: new Date() },
      },
    })

    if (!user) {
      return NextResponse.json(
        { error: 'Invalid or expired reset token' },
        { status: 400 }
      )
    }

    if (user.status === 'DEACTIVATED') {
      return NextResponse.json(
        { error: 'This account has been deactivated. Contact your administrator.' },
        { status: 403 }
      )
    }

    const passwordHash = await hashPassword(password)

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        passwordResetToken: null,
        passwordResetExpires: null,
        passwordResetOtpHash: null,
        passwordResetOtpExpires: null,
        passwordResetOtpAttempts: 0,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    })

    await logActivity({
      companyId: user.companyId,
      userId: user.id,
      action: 'PASSWORD_RESET_COMPLETED',
      entity: 'User',
      entityId: user.id,
      channel: 'WEBSITE',
      ipAddress: getClientIP(req),
    })

    await createNotification({
      companyId: user.companyId,
      userId: user.id,
      type: 'SECURITY',
      title: 'Password Reset Successful',
      message: 'Your account password was just reset. If this was not you, contact your administrator immediately.',
    }).catch(() => {})

    return NextResponse.json({ message: 'Password reset successfully' })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message || 'Validation error', details: error.flatten().fieldErrors },
        { status: 400 }
      )
    }
    console.error('Reset password error:', error)
    return NextResponse.json(
      { error: 'Something went wrong. Try again.' },
      { status: 500 }
    )
  }
}
