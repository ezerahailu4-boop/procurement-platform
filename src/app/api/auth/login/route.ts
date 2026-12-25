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
