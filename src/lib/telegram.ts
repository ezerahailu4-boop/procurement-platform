import crypto from 'crypto'
import { Telegraf, type Context } from 'telegraf'
import { prisma } from '@/lib/prisma'

/** Telegram Bot Service — handles linking (raw code & /link), rate limiting, exact spec messages, and 3x retry notifications */

let cachedBot: Telegraf<Context> | null = null

const MAX_WRONG_ATTEMPTS = parseInt(process.env.MAX_FAILED_LOGIN_ATTEMPTS || '5', 10)
const LOCKOUT_MINUTES = parseInt(process.env.LOCKOUT_DURATION_MINUTES || '15', 10)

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

async function checkAndRecordTelegramAttempt(chatId: string, success: boolean): Promise<{ locked: boolean }> {
  try {
    if (success) {
      await prisma.telegramAttempt.deleteMany({ where: { chatId } })
      return { locked: false }
    }

    const existing = await prisma.telegramAttempt.findUnique({ where: { chatId } })
    const now = new Date()

    if (existing?.lockedUntil && now < existing.lockedUntil) {
      return { locked: true }
    }

    const attempts = (existing?.lockedUntil && now >= existing.lockedUntil ? 0 : existing?.failedAttempts ?? 0) + 1
    const lockedUntil =
      attempts >= MAX_WRONG_ATTEMPTS
        ? new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000)
        : null

    await prisma.telegramAttempt.upsert({
      where: { chatId },
      create: { chatId, failedAttempts: attempts, lockedUntil },
      update: { failedAttempts: attempts, lockedUntil },
    })

    return { locked: attempts >= MAX_WRONG_ATTEMPTS }
  } catch (err) {
    console.error('Telegram attempt tracking error:', err)
    return { locked: false }
  }
}

async function linkAccountByCode(ctx: Context, rawCode: string, fromPlainText = false): Promise<void> {
  const chatId = ctx.chat?.id.toString()
  if (!chatId) {
    await ctx.reply('Unable to identify this chat. Please try again.')
    return
  }

  // Check rate limit first
  const existingAttempt = await prisma.telegramAttempt.findUnique({ where: { chatId } }).catch(() => null)
  if (existingAttempt?.lockedUntil && new Date() < existingAttempt.lockedUntil) {
    await ctx.reply(`Too many wrong attempts. Please wait ${LOCKOUT_MINUTES} minutes and try again.`)
    return
  }

  const code = rawCode.trim()
  if (!code) {
    await ctx.reply('This bot is for invited users. Send your code, or ask your company admin.')
    return
  }

  try {
    const user = await prisma.user.findFirst({
      where: { telegramCode: code },
      include: { company: true },
    })

    if (!user) {
      const { locked } = await checkAndRecordTelegramAttempt(chatId, false)
      if (locked) {
        await ctx.reply(`Too many wrong attempts. Please wait ${LOCKOUT_MINUTES} minutes and try again.`)
        return
      }

      // If this user is already linked and deactivated, show the deactivated message
      const existingLinked = await prisma.user.findFirst({
        where: { telegramChatId: chatId },
        include: { company: true },
      })
      if (existingLinked?.status === 'DEACTIVATED') {
        await ctx.reply(`Your access to ${existingLinked.company.name} has ended.`)
        return
      }

      // Match exact spec wording
      if (fromPlainText && code.length < 16) {
        await ctx.reply('This bot is for invited users. Send your code, or ask your company admin.')
      } else {
        await ctx.reply('This code is no longer valid. Ask your admin for a new one.')
      }
      return
    }

    if (user.status === 'DEACTIVATED') {
      await ctx.reply(`Your access to ${user.company.name} has ended.`)
      return
    }

    if (user.company.status !== 'ACTIVE') {
      await ctx.reply(`Your company account is not active yet. Please wait for admin approval.`)
      return
    }

    await checkAndRecordTelegramAttempt(chatId, true)

    await prisma.user.update({
      where: { id: user.id },
      data: {
        telegramLinked: true,
        telegramChatId: chatId,
        telegramCode: null, // works once, never expires until used
      },
    })

    await prisma.activityLog.create({
      data: {
        companyId: user.companyId,
        userId: user.id,
        action: 'TELEGRAM_LINKED',
        entity: 'User',
        entityId: user.id,
        channel: 'TELEGRAM',
      },
    })

    await refreshChatMenuButton(ctx)
    const miniAppUrl = getMiniAppUrl()
    await ctx.reply(
      `Hi ${user.fullName}, you are connected to ${user.company.name}.`,
      miniAppUrl
        ? {
            reply_markup: {
              inline_keyboard: [[{ text: 'Open Procurement App', web_app: { url: miniAppUrl } }]],
            },
          }
        : undefined
    )
  } catch (error) {
    console.error('Telegram link error:', error)
    await ctx.reply('Something went wrong. Try again later.')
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
    // Avoid logging raw linking codes in full
    const safeText = typeof text === 'string' && text.length > 20 && !text.startsWith('/') ? '[code]' : text
    console.log(`[Telegram] ${userName} (${userId}): ${safeText}`)
    await next()
  })

  /** /start with optional linking code payload */
  instance.command('start', async (ctx) => {
    await refreshChatMenuButton(ctx)
    const payload = (ctx.payload || '').trim()
    const miniAppUrl = getMiniAppUrl()

    if (!payload) {
      const chatId = ctx.chat.id.toString()
      const linked = await prisma.user.findFirst({
        where: { telegramChatId: chatId },
        include: { company: true },
      })

      if (linked?.status === 'DEACTIVATED') {
        await ctx.reply(`Your access to ${linked.company.name} has ended.`)
        return
      }

      if (linked && linked.telegramLinked) {
        await ctx.reply(
          `Hi ${linked.fullName}, you are connected to ${linked.company.name}.\n\n` +
            `Use /app to open the Procurement Mini App, /status to check your account, or /help for commands.`,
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

      await ctx.reply(
        `This bot is for invited users. Send your code, or ask your company admin.`,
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
        `Send your personal code directly (or /link <code>) to link your account.\n` +
        `/app — Open Procurement Mini App\n` +
        `/status — Check your linking status\n` +
        `/unlink — Disconnect your Telegram account\n` +
        `/help — Show this help message`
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
        await ctx.reply('This bot is for invited users. Send your code, or ask your company admin.')
        return
      }

      if (user.status === 'DEACTIVATED') {
        await ctx.reply(`Your access to ${user.company.name} has ended.`)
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
        await ctx.reply('This bot is for invited users. Send your code, or ask your company admin.')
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

      await prisma.activityLog.create({
        data: {
          companyId: user.companyId,
          userId: user.id,
          action: 'TELEGRAM_UNLINKED',
          entity: 'User',
          entityId: user.id,
          channel: 'TELEGRAM',
        },
      })

      await ctx.reply(
        `Your Telegram account has been disconnected from ${user.company.name}.\n\n` +
          `To re-link, generate a new code in Settings and send it here.`
      )
    } catch (error) {
      console.error('Telegram unlink error:', error)
      await ctx.reply('Something went wrong. Try again later.')
    }
  })

  /** Plain text handler — allows users to send their linking code directly as required by Stage 1 spec */
  instance.on('text', async (ctx) => {
    const text = ctx.message.text.trim()
    if (text.startsWith('/')) return
    await linkAccountByCode(ctx, text, true)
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

/** Send a Telegram notification with up to 3 attempts (spec requirement) */
export async function sendTelegramNotificationWithRetry({
  chatId,
  text,
  maxAttempts = 3,
}: {
  chatId: string
  text: string
  maxAttempts?: number
}): Promise<{ sent: boolean; attempts: number }> {
  let attempts = 0
  while (attempts < maxAttempts) {
    attempts += 1
    const ok = await sendTelegramNotification({ chatId, text })
    if (ok) return { sent: true, attempts }
    if (attempts < maxAttempts) {
      await new Promise((r) => setTimeout(r, 300 * attempts))
    }
  }
  return { sent: false, attempts }
}

/** Get all linked users for a company */
export async function getLinkedUsers(companyId: string) {
  return prisma.user.findMany({
    where: {
      companyId,
      telegramLinked: true,
      telegramChatId: { not: null },
      status: 'ACTIVE',
    },
    select: { id: true, fullName: true, telegramChatId: true, role: true },
  })
}
