import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { logActivity, getClientIP, withAuth } from '@/lib/security'
import { rfqCreateSchema } from '@/lib/stage2-validations'
import { canTransitionRfqStatus, isDeadlinePassed } from '@/lib/stage2-rules'
import { getPlatformVatRate, findEligibleSuppliers, diagnoseCategorySuppliers, closeOverdueRfqs } from '@/lib/stage2-storage'
import { notifyCompanyAdmins, notifyCompanyUsers } from '@/lib/notifications'

// GET /api/rfqs/[id] — STRICT SEALED QUOTE RULE:
// Never return quotation prices, line items, or totals to buyers or platform admin before the deadline!
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { id } = await context.params
    // Close immediately if this RFQ's deadline has passed
    await closeOverdueRfqs(id).catch(() => {})

    const rfq = await prisma.rfq.findUnique({
      where: { id },
      include: {
        company: { select: { id: true, name: true, tin: true, city: true } },
        category: { select: { id: true, name: true } },
        creator: { select: { id: true, fullName: true, email: true } },
        items: { include: { unit: { select: { id: true, name: true } } } },
        signatures: {
          include: { user: { select: { id: true, fullName: true, role: true } } },
          orderBy: { signedAt: 'asc' },
        },
        recipients: {
          include: { supplier: { select: { id: true, name: true, city: true, status: true } } },
          orderBy: { notifiedAt: 'desc' },
        },
      },
    })

    if (!rfq) return NextResponse.json({ error: 'RFQ not found' }, { status: 404 })

    const isOwner = rfq.companyId === user.companyId
    const isInvitedSupplier = rfq.recipients.some((r) => r.supplierId === user.companyId)
    const admin = isPlatformAdmin(user)

    if (!isOwner && !isInvitedSupplier && !admin) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const now = new Date()
    const deadlinePassed = isDeadlinePassed(rfq.deadline, now)
    const vatRate = await getPlatformVatRate()

    // Supplier sees ONLY their own quotation (never others)
    let myQuotation = null
    if (isInvitedSupplier && !isOwner) {
      const q = await prisma.quotation.findFirst({
        where: { rfqId: rfq.id, supplierId: user.companyId, round: rfq.round },
        include: { items: true },
      })
      if (q) {
        myQuotation = {
          ...q,
          subtotal: Number(q.subtotal),
          vatTotal: Number(q.vatTotal),
          deliveryFee: Number(q.deliveryFee),
          total: Number(q.total),
          items: q.items.map((it) => ({
            ...it,
            unitPrice: Number(it.unitPrice),
            vatRate: Number(it.vatRate),
            lineTotal: Number(it.lineTotal),
          })),
        }
      }
    }

    // For buyer / platform admin: STRICTLY SEALED before deadline (null count, empty list)
    let quoteCount: number | null = null
    if ((isOwner || admin) && deadlinePassed) {
      quoteCount = await prisma.quotation.count({
        where: {
          rfqId: rfq.id,
          round: rfq.round,
          status: { in: ['SUBMITTED', 'SELECTED', 'ACCEPTED', 'DECLINED', 'NOT_SELECTED'] },
        },
      })
    }

    // Explain why 0 suppliers were invited (e.g., expired trade licences or suspended accounts)
    const supplierDiagnostics =
      (isOwner || admin) && rfq.recipients.length === 0
        ? await diagnoseCategorySuppliers(rfq.categoryId).then((d) => ({
            eligibleCount: d.eligible.length,
            expiredCount: d.expiredCount,
            suspendedCount: d.suspendedCount,
            pendingOrRejectedCount: d.pendingOrRejectedCount,
          }))
        : null

    return NextResponse.json({
      id: rfq.id,
      number: rfq.number,
      title: rfq.title,
      status: rfq.status,
      round: rfq.round,
      deliveryNeeded: rfq.deliveryNeeded,
      deliveryLocation: rfq.deliveryLocation,
      attachmentFile: rfq.attachmentFile,
      deadline: rfq.deadline.toISOString(),
      deadlinePassed,
      signaturesNeeded: rfq.signaturesNeeded,
      rejectionReason: rfq.rejectionReason,
      cancelReason: rfq.cancelReason,
      createdAt: rfq.createdAt.toISOString(),
      updatedAt: rfq.updatedAt.toISOString(),
      company: rfq.company,
      category: rfq.category,
      creator: rfq.creator,
      vatRate,
      items: rfq.items.map((it) => ({
        id: it.id,
        description: it.description,
        quantity: Number(it.quantity),
        unit: it.unit,
      })),
      signatures: rfq.signatures.map((s) => ({
        id: s.id,
        decision: s.decision,
        reason: s.reason,
        signedAt: s.signedAt.toISOString(),
        user: s.user,
      })),
      recipients: isOwner || admin
        ? rfq.recipients.map((r) => ({
            id: r.id,
            round: r.round,
            notifiedAt: r.notifiedAt?.toISOString() || null,
            supplier: r.supplier,
          }))
        : [],
      quotesSealed: !deadlinePassed,
      quoteCount,
      supplierDiagnostics,
      myQuotation,
      viewer: isOwner ? 'BUYER' : admin ? 'ADMIN' : 'SUPPLIER',
    })
  } catch (error) {
    console.error('Get RFQ error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}

// PATCH /api/rfqs/[id] — edit (strips signatures!), send_for_signature, set_deadline, cancel
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  return withAuth(req, async (user, req) => {
    try {
      const { id } = await context.params
      const rfq = await prisma.rfq.findUnique({
        where: { id },
        include: { recipients: true },
      })
      if (!rfq) return NextResponse.json({ error: 'RFQ not found' }, { status: 404 })
      if (rfq.companyId !== user.companyId && !isPlatformAdmin(user)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      }
      const canManageRfq =
        user.role === 'PURCHASER' ||
        user.role === 'COMPANY_ADMIN' ||
        isPlatformAdmin(user) ||
        user.permissions.includes('PURCHASER')
      if (!canManageRfq) {
        return NextResponse.json({ error: 'Only purchasers or company admins can modify RFQs.' }, { status: 403 })
      }

      const body = await req.json()
      const action = String(body.action || 'edit')

      if (action === 'cancel') {
        const reason = String(body.reason || '').trim()
        if (reason.length < 5) {
          return NextResponse.json({ error: 'Please provide a cancellation reason (5+ chars).' }, { status: 400 })
        }
        if (!canTransitionRfqStatus(rfq.status, 'CANCELLED')) {
          return NextResponse.json({ error: `Cannot cancel an RFQ in ${rfq.status} status.` }, { status: 400 })
        }
        await prisma.rfq.update({
          where: { id },
          data: { status: 'CANCELLED', cancelReason: reason },
        })
        await logActivity({
          companyId: rfq.companyId,
          userId: user.id,
          action: 'RFQ_CANCELLED',
          entity: 'Rfq',
          entityId: id,
          oldValue: rfq.status,
          newValue: `CANCELLED: ${reason}`,
          channel: 'WEBSITE',
          ipAddress: getClientIP(req),
        })
        // Notify invited suppliers if cancelled after opening
        if (['OPEN', 'EVALUATING', 'NO_QUOTES'].includes(rfq.status)) {
          for (const rec of rfq.recipients) {
            await notifyCompanyAdmins({
              companyId: rec.supplierId,
              type: 'SYSTEM',
              title: 'RFQ Cancelled',
              message: `${rfq.number} (${rfq.title}) has been cancelled. Reason: ${reason}`,
            })
          }
        }
        // Notify buyer team (purchaser, signers, selectors) if cancelled while active/waiting
        if (['WAITING_SIGNATURE', 'OPEN', 'EVALUATING', 'NO_QUOTES'].includes(rfq.status)) {
          await notifyCompanyUsers({
            companyId: rfq.companyId,
            roles: ['SIGNER', 'SELECTOR', 'COMPANY_ADMIN'],
            userIds: [rfq.createdBy],
            type: 'SYSTEM',
            title: 'RFQ Cancelled',
            message: `${rfq.number} (${rfq.title}) was cancelled. Reason: ${reason}`,
          })
        }
        return NextResponse.json({ message: 'RFQ cancelled.' })
      }

      if (action === 'set_deadline') {
        const newDeadline = new Date(String(body.deadline || ''))
        if (Number.isNaN(newDeadline.getTime()) || newDeadline.getTime() <= Date.now()) {
          return NextResponse.json({ error: 'New deadline must be in the future.' }, { status: 400 })
        }
        const nextStatus = rfq.status === 'NO_QUOTES' ? 'OPEN' : rfq.status
        if (rfq.status === 'CANCELLED' || rfq.status === 'EVALUATING') {
          return NextResponse.json({ error: `Cannot change deadline in ${rfq.status} status.` }, { status: 400 })
        }
        // Per spec: a new deadline alone does NOT remove signatures!
        await prisma.rfq.update({
          where: { id },
          data: {
            deadline: newDeadline,
            status: nextStatus,
            reminded24hSigners: false,
          },
        })
        await logActivity({
          companyId: rfq.companyId,
          userId: user.id,
          action: 'RFQ_DEADLINE_UPDATED',
          entity: 'Rfq',
          entityId: id,
          oldValue: rfq.deadline.toISOString(),
          newValue: newDeadline.toISOString(),
          channel: 'WEBSITE',
          ipAddress: getClientIP(req),
        })
        // Notify buyer team and (if OPEN/reopened) all invited suppliers of the new deadline
        const deadlineLabel = newDeadline.toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
        await notifyCompanyUsers({
          companyId: rfq.companyId,
          roles: ['SIGNER', 'SELECTOR', 'COMPANY_ADMIN'],
          userIds: [rfq.createdBy],
          type: 'SYSTEM',
          title: 'RFQ Deadline Updated',
          message: `${rfq.number} (${rfq.title}) deadline was updated to ${deadlineLabel}.`,
        })
        if (nextStatus === 'OPEN' && rfq.recipients.length > 0) {
          const uniqueSuppliers = Array.from(new Set(rfq.recipients.map((r) => r.supplierId)))
          for (const supplierId of uniqueSuppliers) {
            await notifyCompanyAdmins({
              companyId: supplierId,
              type: 'SYSTEM',
              title: 'RFQ Deadline Updated',
              message: `${rfq.number} (${rfq.title}) deadline is now ${deadlineLabel}.`,
            })
          }
        }
        return NextResponse.json({ message: 'Deadline updated.' })
      }

      if (action === 'send_for_signature') {
        if (!canTransitionRfqStatus(rfq.status, 'WAITING_SIGNATURE')) {
          return NextResponse.json({ error: `Cannot send for signature from ${rfq.status}.` }, { status: 400 })
        }
        if (isDeadlinePassed(rfq.deadline)) {
          return NextResponse.json({ error: 'Deadline must be in the future before sending for signature.' }, { status: 400 })
        }
        const company = await prisma.company.findUnique({ where: { id: rfq.companyId } })
        await prisma.rfq.update({
          where: { id },
          data: {
            status: 'WAITING_SIGNATURE',
            signaturesNeeded: Math.max(1, company?.signingRule || 1),
            rejectionReason: null,
          },
        })
        await logActivity({
          companyId: rfq.companyId,
          userId: user.id,
          action: 'RFQ_SENT_FOR_SIGNATURE',
          entity: 'Rfq',
          entityId: id,
          oldValue: rfq.status,
          newValue: 'WAITING_SIGNATURE',
          channel: 'WEBSITE',
          ipAddress: getClientIP(req),
        })
        await notifyCompanyUsers({
          companyId: rfq.companyId,
          roles: ['SIGNER', 'COMPANY_ADMIN'],
          type: 'SYSTEM',
          title: 'RFQ Needs Signature',
          message: `${rfq.number} (${rfq.title}) is waiting for your PIN signature.`,
        })
        return NextResponse.json({ message: 'RFQ sent for signature.' })
      }

      // Rule 3: NO_QUOTES, EVALUATING and CANCELLED RFQs cannot be edited
      if (['CANCELLED', 'EVALUATING', 'NO_QUOTES'].includes(rfq.status)) {
        return NextResponse.json({ error: `Cannot edit an RFQ in ${rfq.status} status.` }, { status: 400 })
      }
      if (rfq.status === 'OPEN' && isDeadlinePassed(rfq.deadline)) {
        return NextResponse.json({ error: 'Cannot edit an RFQ after its deadline has passed.' }, { status: 400 })
      }

      const data = rfqCreateSchema.parse(body)
      const deadlineDate = new Date(data.deadline)
      if (Number.isNaN(deadlineDate.getTime()) || deadlineDate.getTime() <= Date.now()) {
        return NextResponse.json({ error: 'Deadline must be in the future.' }, { status: 400 })
      }

      const eligibleSuppliers = await findEligibleSuppliers(data.categoryId)
      const wasOpen = rfq.status === 'OPEN'
      const previouslyInvited = wasOpen ? [...rfq.recipients] : []
      const stripSignatures = rfq.status === 'WAITING_SIGNATURE' || wasOpen || rfq.status === 'REJECTED'

      await prisma.$transaction(async (tx) => {
        if (stripSignatures) {
          await tx.rfqSignature.deleteMany({ where: { rfqId: id } })
        }
        // Rule 2: Editing an OPEN RFQ clears invitations and quotations as well
        if (wasOpen) {
          await tx.quotationItem.deleteMany({ where: { quotation: { rfqId: id } } })
          await tx.quotation.deleteMany({ where: { rfqId: id } })
          await tx.rfqRecipient.deleteMany({ where: { rfqId: id } })
        }
        await tx.rfqItem.deleteMany({ where: { rfqId: id } })
        await tx.rfq.update({
          where: { id },
          data: {
            title: data.title,
            categoryId: data.categoryId,
            deliveryNeeded: data.deliveryNeeded,
            deliveryLocation: data.deliveryNeeded ? data.deliveryLocation?.trim() || null : null,
            attachmentFile:
              data.attachmentUrl !== undefined
                ? data.attachmentUrl || null
                : rfq.attachmentFile,
            deadline: deadlineDate,
            status: data.sendForSignature ? 'WAITING_SIGNATURE' : 'DRAFT',
            rejectionReason: null,
            items: {
              create: data.items.map((it) => ({
                description: it.description,
                quantity: it.quantity,
                unitId: it.unitId,
              })),
            },
          },
        })
      })

      // Rule 2: Notify all previously invited suppliers when an OPEN RFQ is edited & pulled back
      if (wasOpen && previouslyInvited.length > 0) {
        const uniqueSuppliers = Array.from(new Set(previouslyInvited.map((r) => r.supplierId)))
        for (const supplierId of uniqueSuppliers) {
          await notifyCompanyAdmins({
            companyId: supplierId,
            type: 'SYSTEM',
            title: 'RFQ Edited & Withdrawn for Revision',
            message: `${rfq.number} (${rfq.title}) was edited by the buyer and returned to draft. Previous invitations and quotes were cleared.`,
          })
        }
      }

      // Notify buyer signers if editing cleared existing signatures or sent straight back for signature
      if (data.sendForSignature) {
        await notifyCompanyUsers({
          companyId: rfq.companyId,
          roles: ['SIGNER', 'COMPANY_ADMIN'],
          type: 'SYSTEM',
          title: 'RFQ Updated — Signature Needed',
          message: `${rfq.number} (${data.title}) was edited and is waiting for your PIN signature.`,
        })
      } else if (stripSignatures) {
        await notifyCompanyUsers({
          companyId: rfq.companyId,
          roles: ['SIGNER', 'COMPANY_ADMIN'],
          type: 'SYSTEM',
          title: 'RFQ Edited — Signatures Cleared',
          message: `${rfq.number} (${data.title}) was edited and returned to Draft. Previous signatures were cleared.`,
        })
      }

      await logActivity({
        companyId: rfq.companyId,
        userId: user.id,
        action: 'RFQ_EDITED',
        entity: 'Rfq',
        entityId: id,
        oldValue: rfq.status,
        newValue: data.sendForSignature ? 'WAITING_SIGNATURE' : 'DRAFT',
        channel: 'WEBSITE',
        ipAddress: getClientIP(req),
      })

      return NextResponse.json({
        message: stripSignatures
          ? 'RFQ updated. Previous signatures were cleared — send for signature again.'
          : 'RFQ updated.',
        supplierCount: eligibleSuppliers.length,
        warning:
          eligibleSuppliers.length < 3
            ? `This category currently has only ${eligibleSuppliers.length} active supplier(s).`
            : null,
      })
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json(
          { error: error.issues[0]?.message || 'Validation error', details: error.flatten().fieldErrors },
          { status: 400 }
        )
      }
      console.error('Update RFQ error:', error)
      return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
    }
  })
}
