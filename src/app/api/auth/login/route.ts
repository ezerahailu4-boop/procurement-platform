import crypto from 'crypto'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import {
  verifyPassword,
  signToken,
  setSessionCookie,
  clearSessionCookie,
  recordFailedLogin,
  resetFailedLogin,
  isLocked,
} from '@/lib/auth'
import { logActivity, getClientIP } from '@/lib/security'
import { loginSchema } from '@/lib/validations'
import { isEmailConfigured, sendEmail } from '@/lib/email'
import { sendTelegramNotificationWithRetry } from '@/lib/telegram'

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const body = await req.json()
    const { email, password } = loginSchema.parse(body)
    const ipAddress = getClientIP(req)

    const user = await prisma.user.findFirst({
      where: { email },
      include: { company: { include: { supplierProfile: { select: { id: true, categories: true } } } } },
    })

    if (!user) {
      await new Promise((r) => setTimeout(r, 300))
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 })
    }

    if (isLocked(user.lockedUntil)) {
      return NextResponse.json({ error: 'Account locked. Try again later.' }, { status: 423 })
    }

    // Verify password first before revealing non-active company/user details if wrong
    if (!user.passwordHash || !(await verifyPassword(password, user.passwordHash))) {
      await recordFailedLogin('user', user.id)
      await logActivity({
        companyId: user.companyId,
        userId: user.id,
        action: 'LOGIN_FAILED',
        entity: 'User',
        entityId: user.id,
        channel: 'WEBSITE',
        ipAddress,
      })
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 })
    }

    if (user.company.status === 'PENDING') {
      return NextResponse.json(
        { error: 'Your company is pending verification by a platform admin.' },
        { status: 403 }
      )
    }

    if (user.company.status === 'REJECTED') {
      return NextResponse.json(
        {
          error: `Your company registration was rejected${
            user.company.verificationReason ? `: ${user.company.verificationReason}` : '.'
          }`,
          companyStatus: 'REJECTED',
          reason: user.company.verificationReason || null,
          canResubmit: user.role === 'COMPANY_ADMIN' || user.role === 'PLATFORM_ADMIN',
        },
        { status: 403 }
      )
    }

    if (user.company.status === 'SUSPENDED') {
      return NextResponse.json(
        { error: 'Your company account is suspended. Contact platform support.' },
        { status: 403 }
      )
    }

    if (user.status !== 'ACTIVE') {
      return NextResponse.json(
        { error: `Your account is ${user.status.toLowerCase()}.` },
        { status: 403 }
      )
    }

    await resetFailedLogin('user', user.id)

    // Stage 3 spec: Two-step login (6-digit OTP via Email / Telegram) for PLATFORM_ADMIN
    if (user.role === 'PLATFORM_ADMIN') {
      const canEmail = isEmailConfigured()
      const canTelegram = Boolean(user.telegramLinked && user.telegramChatId)
      if (canEmail || canTelegram) {
        const otp = String(crypto.randomInt(100000, 1000000))
        const otpHash = await bcrypt.hash(otp, 10)
        const channels: string[] = []

        if (canTelegram && user.telegramChatId) {
          const tg = await sendTelegramNotificationWithRetry({
            chatId: user.telegramChatId,
            text: `<b>Admin Login Verification Code</b>\n\nYour 6-digit code is: <code>${otp}</code>\nExpires in 10 minutes.`,
          })
          if (tg.sent) channels.push('Telegram')
        }
        if (canEmail) {
          try {
            await sendEmail({
              to: user.email,
              subject: 'Your TAF Admin Login Verification Code',
              html: `<div style="font-family:sans-serif;max-width:460px;margin:0 auto;padding:24px;border:1px solid #e4ded5;border-radius:12px;"><h2 style="margin:0 0 12px 0;">Admin Two-Step Verification</h2><p style="font-size:14px;color:#4a3f38;">Enter this 6-digit code to complete your sign-in:</p><p style="font-size:32px;font-weight:800;letter-spacing:0.25em;color:#e65a0e;margin:18px 0;">${otp}</p><p style="font-size:12px;color:#7a6f66;">Expires in 10 minutes. Do not share this code.</p></div>`,
              text: `Your TAF Admin login verification code is ${otp} (expires in 10 minutes).`,
            })
            channels.push('Email')
          } catch (err) {
            console.error('Admin 2FA email failed:', err)
          }
        }

        if (channels.length > 0 && process.env.JWT_SECRET) {
          await prisma.user.update({
            where: { id: user.id },
            data: {
              adminOtpHash: otpHash,
              adminOtpExpires: new Date(Date.now() + 10 * 60 * 1000),
              adminOtpAttempts: 0,
            },
          })
          const challengeToken = jwt.sign(
            { userId: user.id, purpose: 'admin_2fa' },
            process.env.JWT_SECRET,
            { expiresIn: '10m' }
          )
          return NextResponse.json({
            requiresAdmin2fa: true,
            challengeToken,
            channel: channels.join(' & '),
            message: `Enter the 6-digit verification code sent via ${channels.join(' & ')}.`,
          })
        }
      }
    }

    const token = signToken({ userId: user.id, companyId: user.companyId })
    await setSessionCookie(token)

    await logActivity({
      companyId: user.companyId,
      userId: user.id,
      action: 'LOGIN_SUCCESS',
      entity: 'User',
      entityId: user.id,
      channel: 'WEBSITE',
      ipAddress,
    })

    const supplierProfileComplete =
      user.company.type === 'SUPPLIER'
        ? Boolean(user.company.supplierProfile?.id && user.company.supplierProfile?.categories?.trim())
        : true

    return NextResponse.json({
      message: 'Logged in successfully',
      supplierProfileComplete,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        permissions: user.permissions ? user.permissions.split(',').filter(Boolean) : [],
        telegramLinked: user.telegramLinked,
      },
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.flatten().fieldErrors },
        { status: 400 }
      )
    }
    console.error('Login error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}

export async function DELETE(): Promise<NextResponse> {
  await clearSessionCookie()
  return NextResponse.json({ message: 'Logged out' })
}
