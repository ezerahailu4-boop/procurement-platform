import { prisma } from './prisma'
import { sendTelegramNotificationWithRetry } from './telegram'

type NotificationType =
  | 'REGISTRATION'
  | 'VERIFICATION'
  | 'SUSPENSION'
  | 'INVITE'
  | 'SECURITY'
  | 'SYSTEM'

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/**
 * Create an in-app notification and, if the target user has Telegram linked,
 * deliver it via Telegram with up to 3 retry attempts (marking SENT or FAILED).
 */
export async function createNotification({
  companyId,
  userId,
  type,
  title,
  message,
  telegramChatId,
}: {
  companyId?: string | null
  userId?: string | null
  type: NotificationType
  title: string
  message: string
  telegramChatId?: string | null
}) {
  let chatId = telegramChatId ?? null

  if (!chatId && userId) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { telegramLinked: true, telegramChatId: true, status: true },
    })
    if (user?.telegramLinked && user.telegramChatId && user.status === 'ACTIVE') {
      chatId = user.telegramChatId
    }
  }

  let telegramSent = false
  let telegramStatus: 'SKIPPED' | 'SENT' | 'FAILED' = 'SKIPPED'
  let telegramAttempts = 0

  if (chatId) {
    const text = `<b>${escapeHtml(title)}</b>\n${escapeHtml(message)}`
    const result = await sendTelegramNotificationWithRetry({ chatId, text, maxAttempts: 3 })
    telegramSent = result.sent
    telegramAttempts = result.attempts
    telegramStatus = result.sent ? 'SENT' : 'FAILED'
  }

  return prisma.notification.create({
    data: {
      companyId: companyId ?? null,
      userId: userId ?? null,
      type,
      title,
      message,
      telegramSent,
      telegramStatus,
      telegramAttempts,
    },
  })
}

/** Notify all active platform admins (in-app + Telegram if linked) */
export async function notifyPlatformAdmins({
  companyId,
  type,
  title,
  message,
}: {
  companyId?: string | null
  type: NotificationType
  title: string
  message: string
}) {
  const admins = await prisma.user.findMany({
    where: { role: 'PLATFORM_ADMIN', status: 'ACTIVE' },
    select: { id: true, companyId: true, telegramLinked: true, telegramChatId: true },
  })

  await Promise.all(
    admins.map((admin) =>
      createNotification({
        companyId: companyId ?? admin.companyId,
        userId: admin.id,
        type,
        title,
        message,
        telegramChatId: admin.telegramLinked ? admin.telegramChatId : null,
      }).catch((err) => console.error('Failed to notify platform admin:', err))
    )
  )
}

/** Notify all active company admins for a given company */
export async function notifyCompanyAdmins({
  companyId,
  type,
  title,
  message,
}: {
  companyId: string
  type: NotificationType
  title: string
  message: string
}) {
  const admins = await prisma.user.findMany({
    where: { companyId, role: 'COMPANY_ADMIN' },
    select: { id: true, telegramLinked: true, telegramChatId: true },
  })

  await Promise.all(
    admins.map((admin) =>
      createNotification({
        companyId,
        userId: admin.id,
        type,
        title,
        message,
        telegramChatId: admin.telegramLinked ? admin.telegramChatId : null,
      }).catch((err) => console.error('Failed to notify company admin:', err))
    )
  )
}

/** Notify all active users in a company holding a given role/permission (e.g. SIGNER, PURCHASER, SELECTOR) */
export async function notifyCompanyRole({
  companyId,
  role,
  type,
  title,
  message,
}: {
  companyId: string
  role: string
  type: NotificationType
  title: string
  message: string
}) {
  const users = await prisma.user.findMany({
    where: {
      companyId,
      status: 'ACTIVE',
      OR: [{ role }, { permissions: { contains: role } }],
    },
    select: { id: true, telegramLinked: true, telegramChatId: true },
  })

  await Promise.all(
    users.map((u) =>
      createNotification({
        companyId,
        userId: u.id,
        type,
        title,
        message,
        telegramChatId: u.telegramLinked ? u.telegramChatId : null,
      }).catch((err) => console.error(`Failed to notify ${role}:`, err))
    )
  )
}

/** Notify deduplicated active users matching any of the given roles/permissions and/or explicit userIds */
export async function notifyCompanyUsers({
  companyId,
  roles = [],
  userIds = [],
  type,
  title,
  message,
}: {
  companyId: string
  roles?: string[]
  userIds?: string[]
  type: NotificationType
  title: string
  message: string
}) {
  const orConditions: Record<string, unknown>[] = []
  for (const role of roles) {
    orConditions.push({ role })
    orConditions.push({ permissions: { contains: role } })
  }
  const cleanIds = userIds.filter(Boolean)
  if (cleanIds.length > 0) {
    orConditions.push({ id: { in: cleanIds } })
  }
  if (orConditions.length === 0) return

  const users = await prisma.user.findMany({
    where: { companyId, status: 'ACTIVE', OR: orConditions },
    select: { id: true, telegramLinked: true, telegramChatId: true },
  })

  await Promise.all(
    users.map((u) =>
      createNotification({
        companyId,
        userId: u.id,
        type,
        title,
        message,
        telegramChatId: u.telegramLinked ? u.telegramChatId : null,
      }).catch((err) => console.error('Failed to notify company user:', err))
    )
  )
}
