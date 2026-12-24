import { Telegraf, type Context } from 'telegraf'
import { prisma } from '@/lib/prisma'

/** Telegram Bot Service — handles linking, notifications, and commands */

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN!

if (!BOT_TOKEN) {
  throw new Error('TELEGRAM_BOT_TOKEN is not set in environment variables')
}

/** Create the bot instance */
export const bot = new Telegraf<Context>(BOT_TOKEN, {
  handlerTimeout: 10_000,
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// MIDDLEWARE
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

bot.use(async (ctx, next) => {
  const userId = ctx.from?.id
  const userName = ctx.from?.first_name || 'User'
  const text =
    'text' in (ctx.message || {})
      ? (ctx.message as any).text
      : (ctx.callbackQuery as any)?.data || 'update'
  console.log(`[Telegram] ${userName} (${userId}): ${text}`)
  await next()
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// COMMANDS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/** /start with optional payload (linking code) */
bot.command('start', async (ctx) => {
  const payload = ctx.match
  const chatId = ctx.chat.id.toString()
  const userName = ctx.from?.first_name || 'there'

  if (!payload || payload[0] === '/start') {
    await ctx.reply(
      `Hi ${userName}! 👋\n\n` +
        `Welcome to the Procurement Platform bot.\n\n` +
        `Available commands:\n` +
        `• /link <code> — Link your Telegram to your account\n` +
        `• /status — Check your linking status\n` +
        `• /unlink — Disconnect your Telegram account\n` +
        `• /help — Show this help message\n\n` +
        `To link your account, get your personal code from the platform (Settings → Telegram) and send it here:\n` +
        `/link <your-code>`
    )
    return
  }

  const code = payload[0].trim()

  try {
    const user = await prisma.user.findFirst({
      where: { telegramCode: code },
      include: { company: true },
    })

    if (!user) {
      await ctx.reply(
        `❌ This code is no longer valid. Ask your company admin for a new one.`
      )
      return
    }

    if (user.company.status !== 'ACTIVE') {
      await ctx.reply(
        `⚠️ Your company account is not active yet. Please wait for admin approval.`
      )
      return
    }

    if (user.status === 'DEACTIVATED') {
      await ctx.reply(
        `⛔ Your access to ${user.company.name} has ended.`
      )
      return
    }

    // Link the account
    await prisma.user.update({
      where: { id: user.id },
      data: {
        telegramLinked: true,
        telegramChatId: chatId,
        telegramCode: null, // consume the code — works once
      },
    })

    await ctx.reply(
      `✅ Hi ${user.fullName}, you are connected to ${user.company.name}.\n\n` +
        `You'll now receive notifications through this bot.`
    )
  } catch (error) {
    console.error('Telegram link error:', error)
    await ctx.reply('Something went wrong. Try again later.')
  }
})

/** /help */
bot.command('help', async (ctx) => {
  await ctx.reply(
    `📋 Procurement Platform Bot Commands\n\n` +
    `/link <code> — Link your Telegram to your account\n` +
    `/status — Check your linking status\n` +
    `/unlink — Disconnect your Telegram account\n` +
    `/help — Show this help message\n\n` +
    `Get your personal code from the platform (Settings → Telegram).`
  )
})

/** /status — check linking status */
bot.command('status', async (ctx) => {
  const chatId = ctx.chat.id.toString()

  try {
    const user = await prisma.user.findFirst({
      where: { telegramChatId: chatId },
      include: { company: true },
    })

    if (!user) {
      await ctx.reply(
        `❌ Your Telegram account is not linked to any platform account.\n\n` +
        `Use /link <code> to connect. Get your code from the platform (Settings → Telegram).`
      )
      return
    }

    await ctx.reply(
      `📊 Linking Status\n\n` +
        `• Account: ${user.fullName}\n` +
        `• Company: ${user.company.name}\n` +
        `• Role: ${user.role}\n` +
        `• Status: ${user.status}\n` +
        `• Linked: ✅ Yes`
    )
  } catch (error) {
    console.error('Telegram status error:', error)
    await ctx.reply('Something went wrong. Try again later.')
  }
})

/** /unlink — disconnect Telegram */
bot.command('unlink', async (ctx) => {
  const chatId = ctx.chat.id.toString()

  try {
    const user = await prisma.user.findFirst({
      where: { telegramChatId: chatId },
      include: { company: true },
    })

    if (!user) {
      await ctx.reply(
        `❌ Your Telegram account is not linked to any platform account.`
      )
      return
    }

    // Generate a new code so the old link is fully broken
    const crypto = require('crypto')
    const newCode = crypto.randomBytes(24).toString('hex')

    await prisma.user.update({
      where: { id: user.id },
      data: {
        telegramLinked: false,
        telegramChatId: null,
        telegramCode: newCode,
      },
    })

    await ctx.reply(
      `✅ Your Telegram account has been disconnected from ${user.company.name}.\n\n` +
        `To re-link, generate a new code in the platform (Settings → Telegram) and send it here.`
    )
  } catch (error) {
    console.error('Telegram unlink error:', error)
    await ctx.reply('Something went wrong. Try again later.')
  }
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// HELPERS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/** Send a notification to a user's Telegram */
export async function sendTelegramNotification({
  chatId,
  text,
}: {
  chatId: string
  text: string
}): Promise<boolean> {
  try {
    await bot.telegram.sendMessage(chatId, text, {
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    } as any)
    return true
  } catch (error) {
    console.error(`Failed to send Telegram message to ${chatId}:`, error)
    return false
  }
}

/** Get all linked users for a company */
export async function getLinkedUsers(companyId: string) {
  return prisma.user.findMany({
    where: {
      companyId,
      telegramLinked: true,
      telegramChatId: { not: null },
    },
    select: { id: true, fullName: true, telegramChatId: true, role: true },
  })
}
