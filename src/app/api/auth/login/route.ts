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
  getSessionUser,
} from '@/lib/auth'
import { logActivity, getClientIP } from '@/lib/security'
import { loginSchema } from '@/lib/validations'

const loginSchemaWithIp = loginSchema

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const body = await req.json()
    const { email, password } = loginSchemaWithIp.parse(body)

    const ipAddress = getClientIP(req)

    const user = await prisma.user.findFirst({
      where: { email },
      include: { company: true },
    })

    if (!user) {
      // Don't reveal whether email exists
      await new Promise((r) => setTimeout(r, 300))
      return NextResponse.json(
        { error: 'Invalid email or password' },
        { status: 401 }
      )
    }

    // Check if locked
    if (isLocked(user.lockedUntil)) {
      return NextResponse.json(
        { error: 'Account locked. Try again later.' },
        { status: 423 }
      )
    }

    // Check company status
    if (user.company.status !== 'ACTIVE') {
      return NextResponse.json(
        { error: `Company is ${user.company.status.toLowerCase()}` },
        { status: 403 }
      )
    }

    // Check user status
    if (user.status !== 'ACTIVE') {
      return NextResponse.json(
        { error: `Your account is ${user.status.toLowerCase()}` },
        { status: 403 }
      )
    }

    // Verify password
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
      return NextResponse.json(
        { error: 'Invalid email or password' },
        { status: 401 }
      )
    }

    // Successful login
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

    return NextResponse.json({
      message: 'Logged in successfully',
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
    return NextResponse.json(
      { error: 'Something went wrong. Try again.' },
      { status: 500 }
    )
  }
}

export async function DELETE(): Promise<NextResponse> {
  await clearSessionCookie()
  return NextResponse.json({ message: 'Logged out' })
}
