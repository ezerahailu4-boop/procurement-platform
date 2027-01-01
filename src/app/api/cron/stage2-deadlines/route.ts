import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { isLicenceExpiringSoon } from '@/lib/stage2-rules'
import { notifyCompanyAdmins, notifyCompanyRole, notifyPlatformAdmins } from '@/lib/notifications'
import { closeOverdueRfqs } from '@/lib/stage2-storage'
import { runStage3Reminders } from '@/lib/stage3-storage'

// GET /api/cron/stage2-deadlines
// Fail closed: requires Vercel Cron Bearer CRON_SECRET OR an authenticated PLATFORM_ADMIN session.
// - Transitions overdue OPEN RFQs -> EVALUATING (has quotes) or NO_QUOTES
// - Notifies buyers/signers/selectors when deadline passed (never includes prices!)
// - Sends 24h reminders for unsigned RFQs and suppliers who haven't quoted
// - Warns companies & platform admins 30 days before trade licence expiry
export async function GET(req: NextRequest): Promise<NextResponse> {
  const secret = process.env.CRON_SECRET
  const auth = req.headers.get('authorization')

  let authorized = false
  if (secret && auth === `Bearer ${secret}`) {
    authorized = true
  } else {
    const user = await getSessionUser()
    if (user && isPlatformAdmin(user)) {
      authorized = true
    }
  }
  if (!authorized) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const now = new Date()
  const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000)

  let remindedSigners = 0
  let remindedSuppliers = 0
  let licenceWarnings = 0

  // 1. Transition overdue OPEN RFQs (authoritative background closer)
  const transitioned = await closeOverdueRfqs()

  // 2. 24-hour reminder for unsigned RFQs
  const unsignedSoon = await prisma.rfq.findMany({
    where: {
      status: 'WAITING_SIGNATURE',
      reminded24hSigners: false,
      deadline: { gt: now, lte: in24h },
    },
  })

  for (const rfq of unsignedSoon) {
    // Claim reminder flag atomically before sending so overlapping cron runs never duplicate
    const claimed = await prisma.rfq.updateMany({
      where: {
        id: rfq.id,
        status: 'WAITING_SIGNATURE',
        reminded24hSigners: false,
      },
      data: { reminded24hSigners: true },
    })
    if (claimed.count === 0) continue

    await notifyCompanyRole({
      companyId: rfq.companyId,
      role: 'SIGNER',
      type: 'SYSTEM',
      title: 'Reminder: Unsigned RFQ',
      message: `${rfq.number} (${rfq.title}) deadline is within 24 hours and still needs your signature.`,
    })
    remindedSigners++
  }

  // 3. 24-hour reminder for invited suppliers who haven't quoted yet
  const openSoon = await prisma.rfq.findMany({
    where: {
      status: 'OPEN',
      deadline: { gt: now, lte: in24h },
    },
    include: { recipients: { where: { reminded24h: false } } },
  })

  for (const rfq of openSoon) {
    for (const rec of rfq.recipients) {
      if (rec.round !== rfq.round) continue
      const claimed = await prisma.rfqRecipient.updateMany({
        where: { id: rec.id, reminded24h: false },
        data: { reminded24h: true },
      })
      if (claimed.count === 0) continue

      const existing = await prisma.quotation.findUnique({
        where: {
          rfqId_supplierId_round: {
            rfqId: rfq.id,
            supplierId: rec.supplierId,
            round: rfq.round,
          },
        },
        select: { status: true },
      })
      if (!existing || existing.status !== 'SUBMITTED') {
        await notifyCompanyAdmins({
          companyId: rec.supplierId,
          type: 'SYSTEM',
          title: 'Reminder: RFQ Closes in <24h',
          message: `You haven't submitted a quotation for ${rfq.number} (${rfq.title}) yet.`,
        })
        remindedSuppliers++
      }
    }
  }

  // 4. 30-day trade licence expiry warnings (deduplicated: max once per 7 days per company)
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
  const activeCompanies = await prisma.company.findMany({
    where: { status: 'ACTIVE', tradeLicenceExpiry: { not: null } },
    select: { id: true, name: true, tradeLicenceExpiry: true },
  })

  for (const c of activeCompanies) {
    if (isLicenceExpiringSoon(c.tradeLicenceExpiry, 30, now)) {
      const recentWarning = await prisma.notification.findFirst({
        where: {
          companyId: c.id,
          title: 'Trade Licence Expiring Soon',
          createdAt: { gte: sevenDaysAgo },
        },
        select: { id: true },
      })
      if (recentWarning) continue

      const daysLeft = Math.ceil((c.tradeLicenceExpiry!.getTime() - now.getTime()) / (24 * 60 * 60 * 1000))
      await notifyCompanyAdmins({
        companyId: c.id,
        type: 'SYSTEM',
        title: 'Trade Licence Expiring Soon',
        message: `${c.name}'s trade licence expires in ${daysLeft} day(s). Renew it to continue taking new business.`,
      })
      await notifyPlatformAdmins({
        companyId: c.id,
        type: 'SYSTEM',
        title: 'Company Licence Expiring Soon',
        message: `${c.name}'s trade licence expires in ${daysLeft} day(s).`,
      })
      licenceWarnings++
    }
  }

  const stage3 = await runStage3Reminders()

  return NextResponse.json({
    ok: true,
    transitioned,
    remindedSigners,
    remindedSuppliers,
    licenceWarnings,
    ...stage3,
  })
}
