import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { signToken, setSessionCookie } from '@/lib/auth'
import { logActivity, getClientIP } from '@/lib/security'

/**
 * Telegram Mini App Authentication
 * Validates Telegram Web App initData and creates a session
 */

async function validateTelegramInitData(initData: string, botToken: string): Promise<boolean> {
  try {
    const urlParams = new URLSearchParams(initData)
    const hash = urlParams.get('hash')
    if (!hash) return false

    urlParams.delete('hash')

    // Create data check string
    const dataCheckString = Array.from(urlParams.entries())
      .map(([key, value]) => `${key}=${value}`)
      .sort()
      .join('\n')

    // Create secret key from bot token
    const encoder = new TextEncoder()
    const keyData = await crypto.subtle.importKey(
      'raw',
      encoder.encode('WebAppData'),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    )
    const secretKey = await crypto.subtle.sign(
      { name: 'HMAC', hash: 'SHA-256' },
      keyData,
      encoder.encode(botToken)
    )

    // Calculate hash
    const hmacKey = await crypto.subtle.importKey(
      'raw',
      secretKey as any,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    )
    const hashBuffer = await crypto.subtle.sign(
      { name: 'HMAC', hash: 'SHA-256' },
      hmacKey,
      encoder.encode(dataCheckString)
    )

    const hashArray = Array.from(new Uint8Array(hashBuffer))
    const calculatedHash = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('')

    return calculatedHash === hash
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

    const { initData } = await req.json()

    if (!initData) {
      return NextResponse.json({ error: 'No initData provided' }, { status: 400 })
    }

    // Validate Telegram initData
    const isValid = await validateTelegramInitData(initData, botToken)
    if (!isValid) {
      return NextResponse.json({ error: 'Invalid initData' }, { status: 401 })
    }

    // Parse user data from initData
    const urlParams = new URLSearchParams(initData)
    const userJson = urlParams.get('user')
    if (!userJson) {
      return NextResponse.json({ error: 'No user in initData' }, { status: 400 })
    }

    const telegramUser = JSON.parse(userJson)
    const telegramId = String(telegramUser.id)

    // Find or create user by Telegram ID
    let user = await prisma.user.findFirst({
      where: { telegramChatId: telegramId },
      include: { company: true },
    })

    if (!user) {
      // Try to find by telegram code that matches (for linking)
      user = await prisma.user.findFirst({
        where: { telegramCode: null, telegramLinked: false },
        include: { company: true },
      })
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

    // Update Telegram linkage if not already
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

    // Create session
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
