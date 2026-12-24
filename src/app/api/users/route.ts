import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser } from '@/lib/auth'
import { logActivity, getClientIP, withAuth } from '@/lib/security'
import { userCreateSchema, acceptInviteSchema } from '@/lib/validations'
import { hashPassword } from '@/lib/auth'
import * as crypto from 'crypto'
import { sendInviteEmail, sendTelegramCodeEmail } from '@/lib/email'

// GET /api/users - list users in company
export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const users = await prisma.user.findMany({
      where: { companyId: user.companyId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        permissions: true,
        signaturesNeeded: true,
        signatureImageUrl: true,
        telegramLinked: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    })

    // Map permissions string to array
    const mappedUsers = users.map((u) => ({
      ...u,
      permissions: u.permissions ? u.permissions.split(',').filter(Boolean) : [],
    }))

    return NextResponse.json(mappedUsers)
  } catch (error) {
    console.error('List users error:', error)
    return NextResponse.json(
      { error: 'Something went wrong. Try again.' },
      { status: 500 }
    )
  }
}

// POST /api/users - create a user (company admin)
export async function POST(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (sessionUser, req) => {
    if (sessionUser.role !== 'COMPANY_ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    try {
      const body = await req.json()
      const data = userCreateSchema.parse(body)

      // Check if email already exists in this company
      const existing = await prisma.user.findFirst({
        where: { companyId: sessionUser.companyId, email: data.email },
      })
      if (existing) {
        return NextResponse.json({ error: 'Email already exists in this company' }, { status: 409 })
      }

      // Generate invite token (valid 72 hours)
      const inviteToken = crypto.randomBytes(32).toString('hex')
      const inviteExpires = new Date(Date.now() + 72 * 60 * 60 * 1000)

      // Generate Telegram code (long, random, works once)
      const telegramCode = crypto.randomBytes(24).toString('hex')

      const user = await prisma.user.create({
        data: {
          companyId: sessionUser.companyId,
          fullName: data.fullName,
          email: data.email,
          phone: '',
          role: data.role,
          permissions: data.permissions.join(','),
          signaturesNeeded: data.signaturesNeeded ?? 1,
          status: 'INVITED',
          inviteToken,
          inviteExpires,
          telegramCode,
          telegramLinked: false,
        },
      })

      await logActivity({
        companyId: sessionUser.companyId,
        userId: sessionUser.id,
        action: 'USER_CREATED',
        entity: 'User',
        entityId: user.id,
        newValue: JSON.stringify({ email: user.email, role: user.role }),
        channel: 'WEBSITE',
        ipAddress: getClientIP(req),
      })

      const inviteUrl = `${process.env.NEXT_PUBLIC_APP_URL}/auth/accept-invite?token=${inviteToken}`

      await sendInviteEmail({
        to: user.email,
        fullName: user.fullName,
        companyName: '', // will be filled by email service or frontend
        inviteUrl,
      })

      await sendTelegramCodeEmail({
        to: user.email,
        fullName: user.fullName,
        companyName: '',
        telegramCode,
      })

      return NextResponse.json({
        message: 'User created. Invite and Telegram code sent.',
        userId: user.id,
        inviteExpires,
      })
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json(
          { error: 'Validation error', details: error.flatten().fieldErrors },
          { status: 400 }
        )
      }
      console.error('Create user error:', error)
      return NextResponse.json(
        { error: 'Something went wrong. Try again.' },
        { status: 500 }
      )
    }
  }, undefined)
}

// PATCH /api/users/:id - update user or deactivate
export async function PATCH(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (sessionUser, req) => {
    if (sessionUser.role !== 'COMPANY_ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    try {
      const { searchParams } = new URL(req.url)
      const id = searchParams.get('id')
      const action = searchParams.get('action') // deactivate | reactivate | update

      if (!id) {
        return NextResponse.json({ error: 'Missing user id' }, { status: 400 })
      }

      const targetUser = await prisma.user.findUnique({ where: { id } })
      if (!targetUser || targetUser.companyId !== sessionUser.companyId) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 })
      }

      if (action === 'deactivate') {
        // Last admin cannot be deactivated
        if (targetUser.role === 'COMPANY_ADMIN') {
          const adminCount = await prisma.user.count({
            where: { companyId: sessionUser.companyId, role: 'COMPANY_ADMIN', status: 'ACTIVE' },
          })
          if (adminCount <= 1) {
            return NextResponse.json(
              { error: 'Cannot deactivate the last company admin' },
              { status: 400 }
            )
          }
        }

        await prisma.user.update({
          where: { id },
          data: { status: 'DEACTIVATED', telegramLinked: false },
        })

        await logActivity({
          companyId: sessionUser.companyId,
          userId: sessionUser.id,
          action: 'USER_DEACTIVATED',
          entity: 'User',
          entityId: id,
          channel: 'WEBSITE',
          ipAddress: getClientIP(req),
        })

        return NextResponse.json({ message: 'User deactivated' })
      }

      if (action === 'reactivate') {
        await prisma.user.update({
          where: { id },
          data: { status: 'ACTIVE' },
        })

        await logActivity({
          companyId: sessionUser.companyId,
          userId: sessionUser.id,
          action: 'USER_REACTIVATED',
          entity: 'User',
          entityId: id,
          channel: 'WEBSITE',
          ipAddress: getClientIP(req),
        })

        return NextResponse.json({ message: 'User reactivated' })
      }

      // update permissions
      const body = await req.json()
      if (body.permissions) {
        await prisma.user.update({
          where: { id },
          data: { permissions: body.permissions.join(',') },
        })
      }

      return NextResponse.json({ message: 'User updated' })
    } catch (error) {
      console.error('Update user error:', error)
      return NextResponse.json(
        { error: 'Something went wrong. Try again.' },
        { status: 500 }
      )
    }
  }, undefined)
}

// DELETE /api/users/:id - delete user (soft via deactivate)
export async function DELETE(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (sessionUser, req) => {
    if (sessionUser.role !== 'COMPANY_ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    try {
      const { searchParams } = new URL(req.url)
      const id = searchParams.get('id')

      if (!id) {
        return NextResponse.json({ error: 'Missing user id' }, { status: 400 })
      }

      const targetUser = await prisma.user.findUnique({ where: { id } })
      if (!targetUser || targetUser.companyId !== sessionUser.companyId) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 })
      }

      if (targetUser.role === 'COMPANY_ADMIN') {
        const adminCount = await prisma.user.count({
          where: { companyId: sessionUser.companyId, role: 'COMPANY_ADMIN', status: 'ACTIVE' },
        })
        if (adminCount <= 1) {
          return NextResponse.json(
            { error: 'Cannot deactivate the last company admin' },
            { status: 400 }
          )
        }
      }

      await prisma.user.update({
        where: { id },
        data: { status: 'DEACTIVATED', telegramLinked: false },
      })

      await logActivity({
        companyId: sessionUser.companyId,
        userId: sessionUser.id,
        action: 'USER_DELETED',
        entity: 'User',
        entityId: id,
        channel: 'WEBSITE',
        ipAddress: getClientIP(req),
      })

      return NextResponse.json({ message: 'User deactivated' })
    } catch (error) {
      console.error('Delete user error:', error)
      return NextResponse.json(
        { error: 'Something went wrong. Try again.' },
        { status: 500 }
      )
    }
  }, undefined)
}
