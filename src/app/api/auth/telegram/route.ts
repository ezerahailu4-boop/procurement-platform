import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { signToken, setSessionCookie } from '@/lib/auth'
import { logActivity, getClientIP } from '@/lib/security'

const MAX_INIT_DATA_AGE_SECONDS = 24 * 60 * 60 // 24 hours

/**
 * Telegram Mini App Authentication
 * Validates Telegram Web App initData and creates a session
 */
function validateTelegramInitData(initData: string, botToken: string): boolean {
  try {
    const urlParams = new URLSearchParams(initData)
    const hash = urlParams.get('hash')
    const authDateRaw = urlParams.get('auth_date')
    if (!hash || !authDateRaw) return false

    // Enforce initData freshness to mitigate replay attacks
    const authDate = parseInt(authDateRaw, 10)
    if (!Number.isFinite(authDate)) return false
    const nowSeconds = Math.floor(Date.now() / 1000)
    if (nowSeconds - authDate > MAX_INIT_DATA_AGE_SECONDS || authDate > nowSeconds + 60) {
      return false
    }

    urlParams.delete('hash')

    const dataCheckString = Array.from(urlParams.entries())
      .map(([key, value]) => `${key}=${value}`)
      .sort()
      .join('\n')

    const secretKey = crypto
      .createHmac('sha256', 'WebAppData')
      .update(botToken)
      .digest()

    const calculatedHash = crypto
      .createHmac('sha256', secretKey)
      .update(dataCheckString)
      .digest('hex')

    const hashBuf = Buffer.from(hash, 'hex')
    const calcBuf = Buffer.from(calculatedHash, 'hex')
    if (hashBuf.length !== calcBuf.length) return false

    return crypto.timingSafeEqual(hashBuf, calcBuf)
  } catch {
    return false
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const botToken = process.env.TELEGRAM_BOT_TOKEN
    if (!botToken) {
      return NextResponse.json({ error: 'Bot token not configured' }, { status: 500 })
    }

    const body = await req.json()
    const { initData, code } = body ?? {}

    if (!initData || typeof initData !== 'string') {
      return NextResponse.json({ error: 'No initData provided' }, { status: 400 })
    }

    if (!validateTelegramInitData(initData, botToken)) {
      return NextResponse.json({ error: 'Invalid or expired initData' }, { status: 401 })
    }

    const urlParams = new URLSearchParams(initData)
    const userJson = urlParams.get('user')
    if (!userJson) {
      return NextResponse.json({ error: 'No user in initData' }, { status: 400 })
    }

    const telegramUser = JSON.parse(userJson)
    if (!telegramUser?.id) {
      return NextResponse.json({ error: 'Invalid user in initData' }, { status: 400 })
    }
    const telegramId = String(telegramUser.id)

    let user = await prisma.user.findFirst({
      where: { telegramChatId: telegramId, telegramLinked: true },
      include: { company: true },
    })

    // Only allow linking an unlinked account when the caller provides a valid one-time code
    if (!user && typeof code === 'string' && code.trim().length > 0) {
      const candidate = await prisma.user.findFirst({
        where: { telegramCode: code.trim() },
        include: { company: true },
      })

      if (!candidate) {
        return NextResponse.json(
          { error: 'Invalid or already used linking code.' },
          { status: 400 }
        )
      }

      user = candidate
    }

    if (!user || !user.company) {
      return NextResponse.json(
        { error: 'No linked platform account found. Please link your Telegram first.' },
        { status: 404 }
      )
    }

    if (user.status !== 'ACTIVE') {
      return NextResponse.json(
        { error: `Account is ${user.status.toLowerCase()}` },
        { status: 403 }
      )
    }

    if (user.company.status !== 'ACTIVE') {
      return NextResponse.json(
        { error: `Company is ${user.company.status.toLowerCase()}` },
        { status: 403 }
      )
    }

    if (!user.telegramLinked || user.telegramChatId !== telegramId) {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          telegramLinked: true,
          telegramChatId: telegramId,
          telegramCode: null,
        },
      })
    }

    const token = signToken({ userId: user.id, companyId: user.companyId })
    await setSessionCookie(token)

    await logActivity({
      companyId: user.companyId,
      userId: user.id,
      action: 'TELEGRAM_MINI_APP_LOGIN',
      entity: 'User',
      entityId: user.id,
      channel: 'TELEGRAM',
      ipAddress: getClientIP(req),
    })

    return NextResponse.json({
      success: true,
      user: {
        id: user.id,
        companyId: user.companyId,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        permissions: user.permissions ? user.permissions.split(',').filter(Boolean) : [],
        telegramLinked: true,
      },
      company: {
        id: user.company.id,
        name: user.company.name,
        status: user.company.status,
        type: user.company.type,
      },
    })
  } catch (error) {
    console.error('Telegram auth error:', error)
    return NextResponse.json(
      { error: 'Authentication failed' },
      { status: 500 }
    )
  }
}
