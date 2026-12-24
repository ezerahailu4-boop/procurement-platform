import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { logActivity, getClientIP, withAuth } from '@/lib/security'
import { telegramLinkSchema, telegramRegenerateSchema } from '@/lib/validations'

function verifyBotSecret(req: NextRequest): boolean {
  const expected = process.env.TELEGRAM_BOT_SECRET
  const provided = req.headers.get('x-telegram-bot-api-secret-token')
  if (!expected || !provided) return false
  const a = Buffer.from(provided)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

// POST /api/telegram - link Telegram account with one-time code (bot-secret protected)
export async function POST(req: NextRequest): Promise<NextResponse> {
  if (!verifyBotSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await req.json()
    const { code } = telegramLinkSchema.parse(body)
    const { chatId } = body

    if (!chatId) {
      return NextResponse.json({ error: 'Chat ID required' }, { status: 400 })
    }

    const user = await prisma.user.findFirst({
      where: { telegramCode: code },
      include: { company: true },
    })

    if (!user) {
      return NextResponse.json({ error: 'Invalid code' }, { status: 400 })
    }

    if (user.telegramLinked && user.telegramChatId) {
      return NextResponse.json(
        { error: 'This code has already been used. Ask your admin for a new one.' },
        { status: 400 }
      )
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        telegramLinked: true,
        telegramChatId: String(chatId),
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

// PUT /api/telegram - regenerate Telegram code (self or company/platform admin)
export async function PUT(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (sessionUser, req) => {
    try {
      const body = await req.json()
      const { userId } = telegramRegenerateSchema.parse(body)

      const isSelf = userId === sessionUser.id
      const canManageOthers =
        sessionUser.role === 'COMPANY_ADMIN' || isPlatformAdmin(sessionUser)

      if (!isSelf && !canManageOthers) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      }

      const targetUser = await prisma.user.findUnique({ where: { id: userId } })
      if (!targetUser || (!isPlatformAdmin(sessionUser) && targetUser.companyId !== sessionUser.companyId)) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 })
      }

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
        companyId: targetUser.companyId,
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
      if (error instanceof z.ZodError) {
        return NextResponse.json(
          { error: 'Validation error', details: error.flatten().fieldErrors },
          { status: 400 }
        )
      }
      console.error('Regenerate telegram code error:', error)
      return NextResponse.json(
        { error: 'Something went wrong. Try again.' },
        { status: 500 }
      )
    }
  })
}

// GET /api/telegram - check Telegram linking status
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
