import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const secret = req.headers.get('x-telegram-bot-api-secret-token')
    if (secret !== process.env.TELEGRAM_BOT_SECRET) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json()
    const message = body.message
    if (!message) return NextResponse.json({ ok: true })

    const chatId = message.chat.id.toString()
    const text = message.text || ''

    // Handle /start with a code
    const codeMatch = text.match(/^\/start\s+(\S+)$/)
    if (codeMatch) {
      const code = codeMatch[1]

      const user = await prisma.user.findFirst({
        where: { telegramCode: code },
        include: { company: true },
      })

      if (!user) {
        await sendTelegramMessage(chatId, 'This bot is for invited users. Send your code, or ask your company admin.')
        return NextResponse.json({ ok: true })
      }

      if (!user.company || user.company.status !== 'ACTIVE') {
        await sendTelegramMessage(chatId, 'Your company account is not active yet.')
        return NextResponse.json({ ok: true })
      }

      if (user.status === 'DEACTIVATED') {
        await sendTelegramMessage(chatId, `Your access to ${user.company.name} has ended.`)
        return NextResponse.json({ ok: true })
      }

      // Link the account
      await prisma.user.update({
        where: { id: user.id },
        data: {
          telegramLinked: true,
          telegramChatId: chatId,
          telegramCode: null, // consume the code
        },
      })

      await sendTelegramMessage(
        chatId,
        `Hi ${user.fullName}, you are connected to ${user.company.name}.`
      )
      return NextResponse.json({ ok: true })
    }

    // Unknown user - no code provided
    await sendTelegramMessage(
      chatId,
      'This bot is for invited users. Send your code, or ask your company admin.'
    )

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Telegram webhook error:', error)
    return NextResponse.json({ error: 'Webhook error' }, { status: 500 })
  }
}

async function sendTelegramMessage(chatId: string, text: string): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN
  if (!token) return

  try {
    const res = await fetch(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text }),
      }
    )
    if (!res.ok) {
      console.error('Failed to send Telegram message:', await res.text())
    }
  } catch (e) {
    console.error('Telegram send error:', e)
  }
}
