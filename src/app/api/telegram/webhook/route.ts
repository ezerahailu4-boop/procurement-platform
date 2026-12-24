import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getBot } from '@/lib/telegram'

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const expected = process.env.TELEGRAM_BOT_SECRET
    if (!expected) {
      return NextResponse.json({ error: 'Webhook secret not configured' }, { status: 500 })
    }

    const provided = req.headers.get('x-telegram-bot-api-secret-token')
    if (!provided) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const a = Buffer.from(provided)
    const b = Buffer.from(expected)
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const update = await req.json()
    await getBot().handleUpdate(update)

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Telegram webhook error:', error)
    return NextResponse.json({ error: 'Webhook error' }, { status: 500 })
  }
}
