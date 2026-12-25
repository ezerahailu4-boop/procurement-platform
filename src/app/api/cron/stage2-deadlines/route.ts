import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { isLicenceExpiringSoon } from '@/lib/stage2-rules'
import { notifyCompanyAdmins, notifyCompanyRole, notifyCompanyUsers, notifyPlatformAdmins } from '@/lib/notifications'

// GET /api/cron/stage2-deadlines
// - Transitions overdue OPEN RFQs -> EVALUATING (has quotes) or NO_QUOTES
// - Notifies buyers/signers/selectors when deadline passed (never includes prices!)
// - Sends 24h reminders for unsigned RFQs and suppliers who haven't quoted
// - Warns companies & platform admins 30 days before trade licence expiry
export async function GET(req: NextRequest): Promise<NextResponse> {
  const secret = process.env.CRON_SECRET
  if (secret) {
    const auth = req.headers.get('authorization')
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
  }

  const now = new Date()
  const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000)

  let transitioned = 0
  let remindedSigners = 0
  let remindedSuppliers = 0
  let licenceWarnings = 0

  // 1. Transition overdue OPEN RFQs
  const overdue = await prisma.rfq.findMany({
    where: { status: 'OPEN', deadline: { lte: now } },
    select: {
      id: true,
      number: true,
      title: true,
      companyId: true,
      createdBy: true,
      round: true,
    },
  })

  for (const rfq of overdue) {
    const count = await prisma.quotation.count({
      where: { rfqId: rfq.id, round: rfq.round, status: 'SUBMITTED' },
    })
    const nextStatus = count > 0 ? 'EVALUATING' : 'NO_QUOTES'
    await prisma.rfq.update({ where: { id: rfq.id }, data: { status: nextStatus } })
    transitioned++

    // Per Stage 2 spec: Deadline passed notifies Purchaser, Selector, Signers (never includes prices!)
    await notifyCompanyUsers({
      companyId: rfq.companyId,
      roles: ['SELECTOR', 'SIGNER'],
      userIds: [rfq.createdBy],
      type: 'SYSTEM',
      title: 'RFQ Deadline Passed',
      message: `${rfq.number} (${rfq.title}) closed with ${count} submitted quotation(s).`,
    })
  }

  // 2. 24-hour reminder for unsigned RFQs
  const unsignedSoon = await prisma.rfq.findMany({
    where: {
      status: 'WAITING_SIGNATURE',
      reminded24hSigners: false,
      deadline: { gt: now, lte: in24h },
    },
  })

  for (const rfq of unsignedSoon) {
    await notifyCompanyRole({
      companyId: rfq.companyId,
      role: 'SIGNER',
      type: 'SYSTEM',
      title: 'Reminder: Unsigned RFQ',
      message: `${rfq.number} (${rfq.title}) deadline is within 24 hours and still needs your signature.`,
    })
    await prisma.rfq.update({ where: { id: rfq.id }, data: { reminded24hSigners: true } })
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
      await prisma.rfqRecipient.update({ where: { id: rec.id }, data: { reminded24h: true } })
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

  return NextResponse.json({ ok: true, transitioned, remindedSigners, remindedSuppliers, licenceWarnings })
}
