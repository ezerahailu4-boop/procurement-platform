import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { logActivity, getClientIP, withAuth } from '@/lib/security'
import { userCreateSchema } from '@/lib/validations'
import { sendInviteEmail, sendTelegramCodeEmail } from '@/lib/email'

// GET /api/users - list users in company
export async function GET(): Promise<NextResponse> {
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
    if (sessionUser.role !== 'COMPANY_ADMIN' && !isPlatformAdmin(sessionUser)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    try {
      const body = await req.json()
      const data = userCreateSchema.parse(body)

      const existing = await prisma.user.findFirst({
        where: { companyId: sessionUser.companyId, email: data.email },
      })
      if (existing) {
        return NextResponse.json({ error: 'Email already exists in this company' }, { status: 409 })
      }

      const company = await prisma.company.findUnique({
        where: { id: sessionUser.companyId },
        select: { name: true },
      })
      const companyName = company?.name || 'Procurement Platform'

      const inviteToken = crypto.randomBytes(32).toString('hex')
      const inviteExpires = new Date(Date.now() + 72 * 60 * 60 * 1000)
      const telegramCode = crypto.randomBytes(24).toString('hex')

      const user = await prisma.user.create({
        data: {
          companyId: sessionUser.companyId,
          fullName: data.fullName,
          email: data.email,
          phone: data.phone ?? '',
          role: data.role,
          permissions: data.permissions.join(','),
          signaturesNeeded: data.signaturesNeeded ?? 1,
          signatureImageUrl: data.signatureImageUrl ?? null,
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

      const appUrl = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin
      const inviteUrl = `${appUrl}/auth/accept-invite?token=${inviteToken}`

      let emailSent = true
      try {
        await sendInviteEmail({
          to: user.email,
          fullName: user.fullName,
          companyName,
          inviteUrl,
        })

        await sendTelegramCodeEmail({
          to: user.email,
          fullName: user.fullName,
          companyName,
          telegramCode,
        })
      } catch (emailErr) {
        emailSent = false
        console.error('Failed to send invite/telegram emails:', emailErr)
      }

      return NextResponse.json({
        message: emailSent
          ? 'User created. Invite and Telegram code sent.'
          : 'User created, but email delivery failed. Check SMTP settings.',
        userId: user.id,
        inviteExpires,
        emailSent,
      }, { status: 201 })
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
  })
}

// PATCH /api/users - update user or deactivate/reactivate
export async function PATCH(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (sessionUser, req) => {
    if (sessionUser.role !== 'COMPANY_ADMIN' && !isPlatformAdmin(sessionUser)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    try {
      const { searchParams } = new URL(req.url)
      const id = searchParams.get('id')
      const action = searchParams.get('action')

      if (!id) {
        return NextResponse.json({ error: 'Missing user id' }, { status: 400 })
      }

      const targetUser = await prisma.user.findUnique({ where: { id } })
      if (!targetUser || targetUser.companyId !== sessionUser.companyId) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 })
      }

      if (action === 'deactivate') {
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
          data: { status: 'DEACTIVATED', telegramLinked: false, telegramChatId: null },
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

      const body = await req.json()
      const updateData: { permissions?: string; role?: string; signaturesNeeded?: number } = {}
      if (Array.isArray(body.permissions)) {
        updateData.permissions = body.permissions.filter((p: unknown) => typeof p === 'string').join(',')
      }
      if (typeof body.role === 'string' && body.role.length > 0 && body.role !== 'PLATFORM_ADMIN') {
        updateData.role = body.role
      }
      if (typeof body.signaturesNeeded === 'number' && body.signaturesNeeded >= 1) {
        updateData.signaturesNeeded = Math.floor(body.signaturesNeeded)
      }

      if (Object.keys(updateData).length > 0) {
        await prisma.user.update({ where: { id }, data: updateData })
      }

      return NextResponse.json({ message: 'User updated' })
    } catch (error) {
      console.error('Update user error:', error)
      return NextResponse.json(
        { error: 'Something went wrong. Try again.' },
        { status: 500 }
      )
    }
  })
}

// DELETE /api/users - soft delete (deactivate)
export async function DELETE(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (sessionUser, req) => {
    if (sessionUser.role !== 'COMPANY_ADMIN' && !isPlatformAdmin(sessionUser)) {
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
        data: { status: 'DEACTIVATED', telegramLinked: false, telegramChatId: null },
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
  })
}
