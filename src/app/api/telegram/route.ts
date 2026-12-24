import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser } from '@/lib/auth'
import { logActivity, getClientIP, withAuth } from '@/lib/security'
import { telegramLinkSchema, telegramRegenerateSchema } from '@/lib/validations'

// POST /api/telegram/link - link Telegram account with code
export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const body = await req.json()
    const { code } = telegramLinkSchema.parse(body)

    const user = await prisma.user.findFirst({
      where: { telegramCode: code },
      include: { company: true },
    })

    if (!user) {
      return NextResponse.json({ error: 'Invalid code' }, { status: 400 })
    }

    // Code works only once - if already linked and this is a different user, reject
    if (user.telegramLinked && user.telegramChatId) {
      return NextResponse.json(
        { error: 'This code has already been used. Ask your admin for a new one.' },
        { status: 400 }
      )
    }

    // We need the chatId from the request body (sent by Telegram bot)
    const { chatId } = body

    if (!chatId) {
      return NextResponse.json({ error: 'Chat ID required' }, { status: 400 })
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        telegramLinked: true,
        telegramChatId: chatId.toString(),
        // Code is consumed - regenerate a new one so it can't be reused
        telegramCode: null,
      },
    })

    await logActivity({
      companyId: user.companyId,
      userId: user.id,
      action: 'TELEGRAM_LINKED',
      entity: 'User',
      entityId: user.id,
      channel: 'TELEGRAM',
      ipAddress: getClientIP(req),
    })

    return NextResponse.json({
      message: `Hi ${user.fullName}, you are connected to ${user.company.name}.`,
      user: {
        id: updated.id,
        fullName: updated.fullName,
        company: user.company.name,
        telegramLinked: updated.telegramLinked,
      },
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.flatten().fieldErrors },
        { status: 400 }
      )
    }
    console.error('Telegram link error:', error)
    return NextResponse.json(
      { error: 'Something went wrong. Try again.' },
      { status: 500 }
    )
  }
}

// POST /api/telegram/regenerate - regenerate Telegram code
export async function PUT(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (sessionUser, req) => {
    try {
      const body = await req.json()
      const { userId } = telegramRegenerateSchema.parse(body)

      const targetUser = await prisma.user.findUnique({ where: { id: userId } })
      if (!targetUser || targetUser.companyId !== sessionUser.companyId) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 })
      }

      const crypto = require('crypto')
      const newCode = crypto.randomBytes(24).toString('hex')

      const updated = await prisma.user.update({
        where: { id: userId },
        data: {
          telegramCode: newCode,
          telegramLinked: false,
          telegramChatId: null,
        },
      })

      await logActivity({
        companyId: sessionUser.companyId,
        userId: sessionUser.id,
        action: 'TELEGRAM_CODE_REGENERATED',
        entity: 'User',
        entityId: userId,
        channel: 'WEBSITE',
        ipAddress: getClientIP(req),
      })

      return NextResponse.json({
        message: 'New Telegram code generated. Old code is no longer valid.',
        telegramCode: updated.telegramCode,
      })
    } catch (error) {
      console.error('Regenerate telegram code error:', error)
      return NextResponse.json(
        { error: 'Something went wrong. Try again.' },
        { status: 500 }
      )
    }
  }, undefined)
}

// GET /api/telegram/status - check Telegram linking status
export async function GET(): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    return NextResponse.json({
      telegramLinked: user.telegramLinked,
    })
  } catch (error) {
    console.error('Telegram status error:', error)
    return NextResponse.json(
      { error: 'Something went wrong. Try again.' },
      { status: 500 }
    )
  }
}
