import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin, PURCHASER_DEFAULT_PERMISSIONS } from '@/lib/auth'
import { logActivity, getClientIP, withAuth } from '@/lib/security'
import { userCreateSchema } from '@/lib/validations'
import { sendInviteEmail, sendTelegramCodeEmail } from '@/lib/email'
import { canTransitionUserStatus } from '@/lib/status-rules'
import { createNotification } from '@/lib/notifications'

// GET /api/users - list users in company
export async function GET(): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const users = await prisma.user.findMany({
      where: isPlatformAdmin(user) ? {} : { companyId: user.companyId },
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
        inviteExpires: true,
        createdAt: true,
        updatedAt: true,
        company: { select: { id: true, name: true, type: true } },
      },
    })

    const mappedUsers = users.map((u) => ({
      ...u,
      hasSignature: Boolean(u.signatureImageUrl),
      signatureImageUrl: undefined, // Never expose raw signature URL in bulk listing
      permissions: u.permissions ? u.permissions.split(',').filter(Boolean) : [],
    }))

    return NextResponse.json(mappedUsers)
  } catch (error) {
    console.error('List users error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}

// POST /api/users - create a user (company admin) and return their one-time Telegram code
export async function POST(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (sessionUser, req) => {
    if (sessionUser.role !== 'COMPANY_ADMIN' && !isPlatformAdmin(sessionUser)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    try {
      const body = await req.json()
      const data = userCreateSchema.parse(body)

      const normalizedEmail = data.email.trim().toLowerCase()

      // Globally block duplicate emails across ALL users and ALL companies (case-insensitive),
      // so a subuser can never share an email with any company admin or company record.
      const [existingUser, existingCompany] = await Promise.all([
        prisma.user.findFirst({
          where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
          select: { id: true, companyId: true },
        }),
        prisma.company.findFirst({
          where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
          select: { id: true },
        }),
      ])
      if (existingUser) {
        return NextResponse.json(
          {
            error:
              existingUser.companyId === sessionUser.companyId
                ? 'This email already exists in your company.'
                : 'This email is already registered to another user or company admin.',
          },
          { status: 409 }
        )
      }
      if (existingCompany) {
        return NextResponse.json(
          { error: 'This email is already registered as a company email.' },
          { status: 409 }
        )
      }

      // Per Stage 1 spec: purchaser automatically holds the 4 default permissions
      const mergedPerms = new Set(data.permissions)
      if (data.role === 'PURCHASER' || mergedPerms.has('PURCHASER')) {
        for (const p of PURCHASER_DEFAULT_PERMISSIONS) mergedPerms.add(p)
      }
      // Never allow creating PLATFORM_ADMIN via company user endpoint
      mergedPerms.delete('PLATFORM_ADMIN')

      const company = await prisma.company.findUnique({
        where: { id: sessionUser.companyId },
        select: { name: true },
      })
      const companyName = company?.name || 'TAF Procurement'

      const inviteToken = crypto.randomBytes(32).toString('hex')
      const inviteExpires = new Date(Date.now() + 72 * 60 * 60 * 1000)
      const telegramCode = crypto.randomBytes(24).toString('hex')

      const user = await prisma.user.create({
        data: {
          companyId: sessionUser.companyId,
          fullName: data.fullName,
          email: normalizedEmail,
          phone: data.phone ?? '',
          role: data.role,
          permissions: Array.from(mergedPerms).join(','),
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
        newValue: JSON.stringify({ email: user.email, role: user.role, permissions: Array.from(mergedPerms) }),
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

      return NextResponse.json(
        {
          message: emailSent
            ? 'User created. Invite and Telegram code sent.'
            : 'User created. Share the invite link and Telegram code below (SMTP not configured).',
          userId: user.id,
          inviteUrl,
          inviteExpires,
          telegramCode,
          emailSent,
        },
        { status: 201 }
      )
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json(
          { error: 'Validation error', details: error.flatten().fieldErrors },
          { status: 400 }
        )
      }
      console.error('Create user error:', error)
      return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
    }
  })
}

// PATCH /api/users - edit user, resend invite, deactivate, or reactivate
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

      const targetUser = await prisma.user.findUnique({
        where: { id },
        include: { company: { select: { name: true } } },
      })
      if (!targetUser || targetUser.companyId !== sessionUser.companyId) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 })
      }

      if (action === 'resend-invite') {
        if (targetUser.status !== 'INVITED') {
          return NextResponse.json({ error: 'Only invited users can receive a resent invite' }, { status: 400 })
        }

        const inviteToken = crypto.randomBytes(32).toString('hex')
        const inviteExpires = new Date(Date.now() + 72 * 60 * 60 * 1000)

        await prisma.user.update({
          where: { id },
          data: { inviteToken, inviteExpires },
        })

        const appUrl = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin
        const inviteUrl = `${appUrl}/auth/accept-invite?token=${inviteToken}`

        let emailSent = true
        try {
          await sendInviteEmail({
            to: targetUser.email,
            fullName: targetUser.fullName,
            companyName: targetUser.company.name,
            inviteUrl,
          })
        } catch (err) {
          emailSent = false
          console.error('Resend invite email failed:', err)
        }

        await logActivity({
          companyId: sessionUser.companyId,
          userId: sessionUser.id,
          action: 'USER_INVITE_RESENT',
          entity: 'User',
          entityId: id,
          channel: 'WEBSITE',
          ipAddress: getClientIP(req),
        })

        return NextResponse.json({
          message: emailSent ? 'Invite resent successfully.' : 'New invite link generated (SMTP not configured).',
          inviteUrl,
          inviteExpires,
          emailSent,
        })
      }

      if (action === 'deactivate') {
        if (!canTransitionUserStatus(targetUser.status, 'DEACTIVATED')) {
          return NextResponse.json(
            { error: `Invalid status change: ${targetUser.status} cannot move to DEACTIVATED.` },
            { status: 400 }
          )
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
          action: 'USER_DEACTIVATED',
          entity: 'User',
          entityId: id,
          oldValue: targetUser.status,
          newValue: 'DEACTIVATED',
          channel: 'WEBSITE',
          ipAddress: getClientIP(req),
        })

        return NextResponse.json({ message: 'User deactivated' })
      }

      if (action === 'reactivate') {
        if (!canTransitionUserStatus(targetUser.status, 'ACTIVE')) {
          return NextResponse.json(
            { error: `Invalid status change: ${targetUser.status} cannot move to ACTIVE.` },
            { status: 400 }
          )
        }

        await prisma.user.update({ where: { id }, data: { status: 'ACTIVE' } })

        await logActivity({
          companyId: sessionUser.companyId,
          userId: sessionUser.id,
          action: 'USER_REACTIVATED',
          entity: 'User',
          entityId: id,
          oldValue: targetUser.status,
          newValue: 'ACTIVE',
          channel: 'WEBSITE',
          ipAddress: getClientIP(req),
        })

        await createNotification({
          companyId: sessionUser.companyId,
          userId: id,
          type: 'SYSTEM',
          title: 'Account Reactivated',
          message: `Your account at ${targetUser.company.name} has been reactivated.`,
        }).catch(() => {})

        return NextResponse.json({ message: 'User reactivated' })
      }

      const body = await req.json()
      const updateData: {
        fullName?: string
        permissions?: string
        role?: string
        signaturesNeeded?: number
      } = {}

      if (typeof body.fullName === 'string' && body.fullName.trim().length > 0) {
        updateData.fullName = body.fullName.trim()
      }
      if (Array.isArray(body.permissions)) {
        const cleaned = new Set(
          body.permissions.filter((p: unknown): p is string => typeof p === 'string' && p !== 'PLATFORM_ADMIN')
        )
        if (cleaned.has('PURCHASER')) {
          for (const p of PURCHASER_DEFAULT_PERMISSIONS) cleaned.add(p)
        }
        updateData.permissions = Array.from(cleaned).join(',')
      }
      if (typeof body.role === 'string' && body.role.length > 0 && body.role !== 'PLATFORM_ADMIN') {
        updateData.role = body.role
      }
      if (typeof body.signaturesNeeded === 'number' && body.signaturesNeeded >= 1) {
        updateData.signaturesNeeded = Math.floor(body.signaturesNeeded)
      }

      if (Object.keys(updateData).length > 0) {
        await prisma.user.update({ where: { id }, data: updateData })
        await logActivity({
          companyId: sessionUser.companyId,
          userId: sessionUser.id,
          action: 'USER_UPDATED',
          entity: 'User',
          entityId: id,
          oldValue: JSON.stringify({ role: targetUser.role, permissions: targetUser.permissions }),
          newValue: JSON.stringify(updateData),
          channel: 'WEBSITE',
          ipAddress: getClientIP(req),
        })
      }

      return NextResponse.json({ message: 'User updated' })
    } catch (error) {
      console.error('Update user error:', error)
      return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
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
        action: 'USER_DEACTIVATED',
        entity: 'User',
        entityId: id,
        oldValue: targetUser.status,
        newValue: 'DEACTIVATED',
        channel: 'WEBSITE',
        ipAddress: getClientIP(req),
      })

      return NextResponse.json({ message: 'User deactivated' })
    } catch (error) {
      console.error('Delete user error:', error)
      return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
    }
  })
}
