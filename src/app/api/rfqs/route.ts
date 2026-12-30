import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { logActivity, getClientIP, withAuth } from '@/lib/security'
import { rfqCreateSchema } from '@/lib/stage2-validations'
import { nextRfqNumber, findEligibleSuppliers, diagnoseCategorySuppliers, closeOverdueRfqs } from '@/lib/stage2-storage'
import { isDeadlinePassed, isLicenceExpired } from '@/lib/stage2-rules'
import { notifyCompanyUsers } from '@/lib/notifications'

// GET /api/rfqs - list RFQs scoped by role/company
// Suppliers see RFQs they are invited to (OPEN / EVALUATING / NO_QUOTES / CANCELLED)
// Buyers see their company's RFQs; Platform Admin sees all
// STRICT RULE: never include quotation prices or count before the deadline!
export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { searchParams } = new URL(req.url)
    const status = searchParams.get('status')?.trim() || ''
    const mode = searchParams.get('mode')?.trim() || ''
    const eligibleCategoryId = searchParams.get('eligibleCountCategoryId')?.trim() || ''

    if (eligibleCategoryId) {
      const { eligible, expiredCount, suspendedCount, pendingOrRejectedCount } =
        await diagnoseCategorySuppliers(eligibleCategoryId)
      const skipReasons: string[] = []
      if (expiredCount > 0) skipReasons.push(`${expiredCount} with expired trade licence`)
      if (suspendedCount > 0) skipReasons.push(`${suspendedCount} suspended`)
      if (pendingOrRejectedCount > 0) skipReasons.push(`${pendingOrRejectedCount} pending/rejected`)
      const suffix = skipReasons.length > 0 ? ` (${skipReasons.join(', ')} skipped)` : ''
      return NextResponse.json({
        categoryId: eligibleCategoryId,
        count: eligible.length,
        expiredCount,
        suspendedCount,
        pendingOrRejectedCount,
        warning:
          eligible.length < 3
            ? `This category currently has ${eligible.length} eligible active supplier(s) with valid licences${suffix}.`
            : null,
      })
    }

    const company = await prisma.company.findUnique({
      where: { id: user.companyId },
      select: { id: true, type: true },
    })

    // Ensure any past-deadline OPEN RFQs transition immediately (no waiting for hourly cron)
    await closeOverdueRfqs().catch(() => {})

    const where: Record<string, unknown> = {}

    if (mode === 'sign') {
      where.companyId = user.companyId
      where.status = 'WAITING_SIGNATURE'
    } else if (isPlatformAdmin(user)) {
      if (status && status !== 'ALL') where.status = status
    } else if (company?.type === 'SUPPLIER') {
      const allowedSupplierStatuses = ['OPEN', 'EVALUATING', 'NO_QUOTES', 'CANCELLED']
      where.recipients = { some: { supplierId: user.companyId } }
      if (status && status !== 'ALL') {
        where.status = allowedSupplierStatuses.includes(status) ? status : { in: ['__NONE__'] }
      } else {
        where.status = { in: allowedSupplierStatuses }
      }
    } else {
      where.companyId = user.companyId
      if (status && status !== 'ALL') where.status = status
    }

    const rfqs = await prisma.rfq.findMany({
      where,
      include: {
        company: { select: { id: true, name: true, city: true } },
        category: { select: { id: true, name: true } },
        creator: { select: { id: true, fullName: true } },
        items: { include: { unit: { select: { id: true, name: true } } } },
        signatures: {
          select: { id: true, userId: true, decision: true, signedAt: true },
        },
        _count: { select: { recipients: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 150,
    })

    const now = new Date()
    const rfqIds = rfqs.map((r) => r.id)

    // Only fetch quote counts for RFQs whose deadline has PASSED (never leak count before deadline)
    const closedRfqIds = rfqs.filter((r) => isDeadlinePassed(r.deadline, now)).map((r) => r.id)
    const quoteCounts =
      closedRfqIds.length > 0
        ? await prisma.quotation.groupBy({
            by: ['rfqId'],
            where: {
              rfqId: { in: closedRfqIds },
              status: { in: ['SUBMITTED', 'SELECTED', 'ACCEPTED', 'DECLINED', 'NOT_SELECTED'] },
            },
            _count: { _all: true },
          })
        : []
    const countMap = new Map(quoteCounts.map((q) => [q.rfqId, q._count._all]))

    // If supplier, include ONLY their own quotation status (no other suppliers)
    const myQuotes =
      company?.type === 'SUPPLIER' && rfqIds.length > 0
        ? await prisma.quotation.findMany({
            where: { rfqId: { in: rfqIds }, supplierId: user.companyId },
            select: { rfqId: true, id: true, number: true, status: true, round: true },
          })
        : []
    const myQuoteMap = new Map(myQuotes.map((q) => [`${q.rfqId}:${q.round}`, q]))

    const mapped = rfqs.map((r) => {
      const closed = isDeadlinePassed(r.deadline, now)
      return {
        id: r.id,
        number: r.number,
        title: r.title,
        status: r.status,
        round: r.round,
        deadline: r.deadline.toISOString(),
        deadlinePassed: closed,
        deliveryNeeded: r.deliveryNeeded,
        deliveryLocation: r.deliveryLocation,
        signaturesNeeded: r.signaturesNeeded,
        signedCount: r.signatures.filter((s) => s.decision === 'SIGNED').length,
        alreadySignedByMe: r.signatures.some((s) => s.userId === user.id && s.decision === 'SIGNED'),
        rejectionReason: r.rejectionReason,
        cancelReason: r.cancelReason,
        updatedAt: r.updatedAt.toISOString(),
        createdAt: r.createdAt.toISOString(),
        company: r.company,
        category: r.category,
        creator: r.creator,
        itemsCount: r.items.length,
        items: r.items.map((it) => ({
          id: it.id,
          description: it.description,
          quantity: Number(it.quantity),
          unit: it.unit,
        })),
        invitedCount: r._count.recipients,
        quoteCount: closed ? (countMap.get(r.id) ?? 0) : null, // STRICTLY null before deadline
        myQuotation: myQuoteMap.get(`${r.id}:${r.round}`) ?? null,
      }
    })

    return NextResponse.json(mapped)
  } catch (error) {
    console.error('List RFQs error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}

// POST /api/rfqs - create draft or send directly for signature
export async function POST(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (user, req) => {
    try {
      const company = await prisma.company.findUnique({ where: { id: user.companyId } })
      if (!company || company.status !== 'ACTIVE') {
        return NextResponse.json({ error: 'Your company must be Active to create RFQs.' }, { status: 403 })
      }
      if (company.type !== 'BUYER' && !isPlatformAdmin(user)) {
        return NextResponse.json({ error: 'Only buying companies can create RFQs.' }, { status: 403 })
      }
      const canCreate =
        user.role === 'PURCHASER' ||
        user.role === 'COMPANY_ADMIN' ||
        isPlatformAdmin(user) ||
        user.permissions.includes('PURCHASER')
      if (!canCreate) {
        return NextResponse.json({ error: 'Only purchasers or company admins can create RFQs.' }, { status: 403 })
      }
      if (isLicenceExpired(company.tradeLicenceExpiry)) {
        return NextResponse.json(
          { error: 'Your trade licence has expired. Renew it before creating new RFQs.' },
          { status: 403 }
        )
      }

      const body = await req.json()
      const data = rfqCreateSchema.parse(body)
      const deadlineDate = new Date(data.deadline)
      if (Number.isNaN(deadlineDate.getTime()) || deadlineDate.getTime() <= Date.now()) {
        return NextResponse.json({ error: 'Deadline must be in the future.' }, { status: 400 })
      }

      // Check eligible supplier count (warn if < 3)
      const eligibleSuppliers = await findEligibleSuppliers(data.categoryId)
      const warning =
        eligibleSuppliers.length < 3
          ? `This category currently has only ${eligibleSuppliers.length} active supplier(s).`
          : null

      // Snapshot required signatures from company signingRule when sending for signature
      const number = await nextRfqNumber()
      const status = data.sendForSignature ? 'WAITING_SIGNATURE' : 'DRAFT'

      const created = await prisma.rfq.create({
        data: {
          number,
          companyId: user.companyId,
          createdBy: user.id,
          categoryId: data.categoryId,
          title: data.title,
          deliveryNeeded: data.deliveryNeeded,
          deliveryLocation: data.deliveryNeeded ? data.deliveryLocation?.trim() || null : null,
          attachmentFile: data.attachmentUrl || null,
          deadline: deadlineDate,
          signaturesNeeded: Math.max(1, company.signingRule || 1),
          status,
          items: {
            create: data.items.map((it) => ({
              description: it.description,
              quantity: it.quantity,
              unitId: it.unitId,
            })),
          },
        },
        include: {
          category: { select: { id: true, name: true } },
          items: { include: { unit: { select: { id: true, name: true } } } },
        },
      })

      await logActivity({
        companyId: user.companyId,
        userId: user.id,
        action: data.sendForSignature ? 'RFQ_SENT_FOR_SIGNATURE' : 'RFQ_DRAFT_CREATED',
        entity: 'Rfq',
        entityId: created.id,
        newValue: `${created.number} — ${created.title}`,
        channel: 'WEBSITE',
        ipAddress: getClientIP(req),
      })

      if (data.sendForSignature) {
        await notifyCompanyUsers({
          companyId: user.companyId,
          roles: ['SIGNER', 'COMPANY_ADMIN'],
          type: 'SYSTEM',
          title: 'RFQ Needs Signature',
          message: `${created.number} (${created.title}) is waiting for your PIN signature.`,
        })
      }

      return NextResponse.json(
        {
          ...created,
          items: created.items.map((i) => ({ ...i, quantity: Number(i.quantity) })),
          supplierCount: eligibleSuppliers.length,
          warning,
        },
        { status: 201 }
      )
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json(
          { error: error.issues[0]?.message || 'Validation error', details: error.flatten().fieldErrors },
          { status: 400 }
        )
      }
      console.error('Create RFQ error:', error)
      return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
    }
  })
}
