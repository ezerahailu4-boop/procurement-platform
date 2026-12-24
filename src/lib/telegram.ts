import crypto from 'crypto'
import { Telegraf, type Context } from 'telegraf'
import { prisma } from '@/lib/prisma'

/** Telegram Bot Service — handles linking, notifications, and commands */

let cachedBot: Telegraf<Context> | null = null

async function linkAccountByCode(ctx: Context, rawCode: string): Promise<void> {
  const chatId = ctx.chat?.id.toString()
  if (!chatId) {
    await ctx.reply('Unable to identify this chat. Please try again.')
    return
  }

  const code = rawCode.trim()
  if (!code) {
    await ctx.reply(
      `Please provide your linking code:\n/link <your-code>\n\nYou can generate a code from the platform (Telegram Linking page).`
    )
    return
  }

  try {
    const user = await prisma.user.findFirst({
      where: { telegramCode: code },
      include: { company: true },
    })

    if (!user) {
      await ctx.reply(
        `This code is no longer valid. Ask your company admin for a new one.`
      )
      return
    }

    if (user.company.status !== 'ACTIVE') {
      await ctx.reply(
        `Your company account is not active yet. Please wait for admin approval.`
      )
      return
    }

    if (user.status === 'DEACTIVATED') {
      await ctx.reply(`Your access to ${user.company.name} has ended.`)
      return
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        telegramLinked: true,
        telegramChatId: chatId,
        telegramCode: null, // consume the code — works once
      },
    })

    await ctx.reply(
      `Hi ${user.fullName}, you are connected to ${user.company.name}.\n\n` +
        `You'll now receive notifications through this bot.`
    )
  } catch (error) {
    console.error('Telegram link error:', error)
    await ctx.reply('Something went wrong. Try again later.')
  }
}

function getMiniAppUrl(): string | null {
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/+$/, '')
  return appUrl ? `${appUrl}/tma` : null
}

async function refreshChatMenuButton(ctx: Context): Promise<void> {
  const miniAppUrl = getMiniAppUrl()
  if (!miniAppUrl || !ctx.chat?.id) return
  try {
    await ctx.telegram.setChatMenuButton({
      chatId: ctx.chat.id,
      menuButton: {
        type: 'web_app',
        text: 'Procurement App',
        web_app: { url: miniAppUrl },
      },
    })
  } catch (err) {
    console.error('Failed to refresh chat menu button:', err)
  }
}

function registerHandlers(instance: Telegraf<Context>) {
  instance.use(async (ctx, next) => {
    const userId = ctx.from?.id
    const userName = ctx.from?.first_name || 'User'
    const text =
      'text' in (ctx.message || {})
        ? (ctx.message as { text?: string }).text
        : (ctx.callbackQuery as { data?: string } | undefined)?.data || 'update'
    console.log(`[Telegram] ${userName} (${userId}): ${text}`)
    await next()
  })

  /** /start with optional linking code payload */
  instance.command('start', async (ctx) => {
    await refreshChatMenuButton(ctx)
    const payload = (ctx.payload || '').trim()
    const userName = ctx.from?.first_name || 'there'
    const miniAppUrl = getMiniAppUrl()

    if (!payload) {
      await ctx.reply(
        `Hi ${userName}!\n\n` +
          `Welcome to the Procurement Platform bot.\n\n` +
          `Available commands:\n` +
          `- /app — Open Procurement Mini App\n` +
          `- /link <code> — Link your Telegram to your account\n` +
          `- /status — Check your linking status\n` +
          `- /unlink — Disconnect your Telegram account\n` +
          `- /help — Show this help message`,
        miniAppUrl
          ? {
              reply_markup: {
                inline_keyboard: [[{ text: 'Open Procurement App', web_app: { url: miniAppUrl } }]],
              },
            }
          : undefined
      )
      return
    }

    await linkAccountByCode(ctx, payload)
  })

  /** /link <code> — link Telegram account using one-time code */
  instance.command('link', async (ctx) => {
    await refreshChatMenuButton(ctx)
    const payload = (ctx.payload || '').trim()
    await linkAccountByCode(ctx, payload)
  })

  /** /app — open Mini App and force-refresh the chat menu button */
  instance.command('app', async (ctx) => {
    await refreshChatMenuButton(ctx)
    const miniAppUrl = getMiniAppUrl()
    if (!miniAppUrl) {
      await ctx.reply('Mini App URL is not configured yet.')
      return
    }
    await ctx.reply('Open the Procurement Mini App:', {
      reply_markup: {
        inline_keyboard: [[{ text: 'Open Procurement App', web_app: { url: miniAppUrl } }]],
      },
    })
  })

  /** /help */
  instance.command('help', async (ctx) => {
    await ctx.reply(
      `Procurement Platform Bot Commands\n\n` +
        `/link <code> — Link your Telegram to your account\n` +
        `/status — Check your linking status\n` +
        `/unlink — Disconnect your Telegram account\n` +
        `/help — Show this help message\n\n` +
        `Get your personal code from the platform (Telegram Linking).`
    )
  })

  /** /status — check linking status */
  instance.command('status', async (ctx) => {
    const chatId = ctx.chat.id.toString()

    try {
      const user = await prisma.user.findFirst({
        where: { telegramChatId: chatId },
        include: { company: true },
      })

      if (!user) {
        await ctx.reply(
          `Your Telegram account is not linked to any platform account.\n\n` +
            `Use /link <code> to connect. Get your code from the platform (Telegram Linking).`
        )
        return
      }

      await ctx.reply(
        `Linking Status\n\n` +
          `- Account: ${user.fullName}\n` +
          `- Company: ${user.company.name}\n` +
          `- Role: ${user.role}\n` +
          `- Status: ${user.status}\n` +
          `- Linked: Yes`
      )
    } catch (error) {
      console.error('Telegram status error:', error)
      await ctx.reply('Something went wrong. Try again later.')
    }
  })

  /** /unlink — disconnect Telegram */
  instance.command('unlink', async (ctx) => {
    const chatId = ctx.chat.id.toString()

    try {
      const user = await prisma.user.findFirst({
        where: { telegramChatId: chatId },
        include: { company: true },
      })

      if (!user) {
        await ctx.reply(`Your Telegram account is not linked to any platform account.`)
        return
      }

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
        `Your Telegram account has been disconnected from ${user.company.name}.\n\n` +
          `To re-link, generate a new code in the platform (Telegram Linking) and send it here.`
      )
    } catch (error) {
      console.error('Telegram unlink error:', error)
      await ctx.reply('Something went wrong. Try again later.')
    }
  })
}

/** Lazily create and return the bot instance so builds don't fail without TELEGRAM_BOT_TOKEN */
export function getBot(): Telegraf<Context> {
  if (cachedBot) return cachedBot

  const token = process.env.TELEGRAM_BOT_TOKEN
  if (!token) {
    throw new Error('TELEGRAM_BOT_TOKEN is not set in environment variables')
  }

  const instance = new Telegraf<Context>(token, {
    handlerTimeout: 10_000,
  })
  registerHandlers(instance)
  cachedBot = instance
  return instance
}

/** Send a notification to a user's Telegram */
export async function sendTelegramNotification({
  chatId,
  text,
}: {
  chatId: string
  text: string
}): Promise<boolean> {
  try {
    await getBot().telegram.sendMessage(chatId, text, {
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
    })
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
