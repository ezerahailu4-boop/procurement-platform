import { NextRequest, NextResponse } from 'next/server'
import { bot } from '@/lib/telegram'

export const config = {
  api: {
    bodyParser: false, // Telegraf handles raw body
  },
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const secret = req.headers.get('x-telegram-bot-api-secret-token')
    if (secret !== process.env.TELEGRAM_BOT_SECRET) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const update = await req.json()

    // Let Telegraf process the update
    await bot.handleUpdate(update)

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Telegram webhook error:', error)
    return NextResponse.json({ error: 'Webhook error' }, { status: 500 })
  }
}
