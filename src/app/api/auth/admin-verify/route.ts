import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { setSessionCookie, signToken, resetFailedLogin } from '@/lib/auth'
import { logActivity, getClientIP } from '@/lib/security'
import { adminOtpVerifySchema } from '@/lib/stage3-validations'

const MAX_ADMIN_OTP_ATTEMPTS = 5

// POST /api/auth/admin-verify — complete PLATFORM_ADMIN two-step login with 6-digit OTP
export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const body = await req.json()
    const { email, challengeToken, code } = adminOtpVerifySchema.parse(body)
    const secret = process.env.JWT_SECRET
    if (!secret) {
      return NextResponse.json({ error: 'Server auth misconfigured' }, { status: 500 })
    }

    let decoded: { userId?: string; purpose?: string }
    try {
      decoded = jwt.verify(challengeToken, secret) as { userId?: string; purpose?: string }
    } catch {
      return NextResponse.json(
        { error: 'Verification session expired. Please sign in again.' },
        { status: 401 }
      )
    }

    if (decoded.purpose !== 'admin_2fa' || !decoded.userId) {
      return NextResponse.json({ error: 'Invalid verification challenge.' }, { status: 401 })
    }

    const user = await prisma.user.findUnique({ where: { id: decoded.userId } })
    if (
      !user ||
      user.role !== 'PLATFORM_ADMIN' ||
      user.email.toLowerCase() !== email.trim().toLowerCase()
    ) {
      return NextResponse.json({ error: 'Invalid verification challenge.' }, { status: 401 })
    }

    if (!user.adminOtpHash || !user.adminOtpExpires || user.adminOtpExpires.getTime() < Date.now()) {
      return NextResponse.json(
        { error: 'Verification code expired. Please sign in again.' },
        { status: 400 }
      )
    }

    if (user.adminOtpAttempts >= MAX_ADMIN_OTP_ATTEMPTS) {
      await prisma.user.update({
        where: { id: user.id },
        data: { adminOtpHash: null, adminOtpExpires: null, adminOtpAttempts: 0 },
      })
      return NextResponse.json(
        { error: 'Too many wrong codes. Please sign in again.' },
        { status: 429 }
      )
    }

    const ok = await bcrypt.compare(code, user.adminOtpHash)
    if (!ok) {
      const next = user.adminOtpAttempts + 1
      await prisma.user.update({
        where: { id: user.id },
        data:
          next >= MAX_ADMIN_OTP_ATTEMPTS
            ? { adminOtpHash: null, adminOtpExpires: null, adminOtpAttempts: 0 }
            : { adminOtpAttempts: next },
      })
      return NextResponse.json(
        {
          error:
            next >= MAX_ADMIN_OTP_ATTEMPTS
              ? 'Too many wrong codes. Please sign in again.'
              : `Incorrect code. ${MAX_ADMIN_OTP_ATTEMPTS - next} attempt(s) remaining.`,
        },
        { status: 400 }
      )
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { adminOtpHash: null, adminOtpExpires: null, adminOtpAttempts: 0 },
    })
    await resetFailedLogin('user', user.id)

    const sessionToken = signToken({ userId: user.id, companyId: user.companyId })
    await setSessionCookie(sessionToken)

    await logActivity({
      companyId: user.companyId,
      userId: user.id,
      action: 'ADMIN_2FA_LOGIN_SUCCESS',
      entity: 'User',
      entityId: user.id,
      channel: 'WEBSITE',
      ipAddress: getClientIP(req),
    })

    return NextResponse.json({
      message: 'Verified and signed in.',
      supplierProfileComplete: true,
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
      return NextResponse.json({ error: error.issues[0]?.message || 'Validation error' }, { status: 400 })
    }
    console.error('Admin 2FA verify error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}
