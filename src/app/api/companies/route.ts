import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { logActivity, getClientIP, withAuth } from '@/lib/security'
import { companyVerifySchema, companyProfileUpdateSchema } from '@/lib/validations'
import { sendVerificationDecisionEmail } from '@/lib/email'
import { canTransitionCompanyStatus } from '@/lib/status-rules'
import { notifyCompanyAdmins, notifyPlatformAdmins } from '@/lib/notifications'
import { enrollSupplierInOpenRfqs } from '@/lib/stage2-storage'

const companyPublicSelect = {
  id: true,
  name: true,
  type: true,
  tin: true,
  tradeLicenceUrl: true,
  tradeLicenceExpiry: true,
  otherDocumentsUrl: true,
  city: true,
  address: true,
  contactName: true,
  phone: true,
  email: true,
  status: true,
  verificationDecision: true,
  verificationReason: true,
  verifiedAt: true,
  verifiedBy: true,
  stampImageUrl: true,
  signingRule: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { users: true } },
}

const isSqlite = () => (process.env.DATABASE_URL || '').startsWith('file:')

interface ReviewDiffSnapshot {
  name?: string
  tin?: string
  tradeLicenceUrl?: string | null
  otherDocumentsUrl?: string | null
  status?: string
  changedFields?: string[]
}

export interface CompanyReviewDiff {
  action: 'COMPANY_REVERIFICATION_TRIGGERED' | 'COMPANY_RESUBMITTED'
  createdAt: string
  changedBy: string | null
  changedFields: string[]
  old: Omit<ReviewDiffSnapshot, 'changedFields'>
  new: Omit<ReviewDiffSnapshot, 'changedFields'>
}

function safeParseSnapshot(raw: string | null): ReviewDiffSnapshot | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as ReviewDiffSnapshot) : null
  } catch {
    return null
  }
}

function deriveChangedFields(
  oldSnap: ReviewDiffSnapshot,
  newSnap: ReviewDiffSnapshot
): string[] {
  if (Array.isArray(newSnap.changedFields) && newSnap.changedFields.length > 0) {
    return newSnap.changedFields.filter((f): f is string => typeof f === 'string')
  }
  const fields: string[] = []
  if (oldSnap.name !== undefined && newSnap.name !== undefined && oldSnap.name !== newSnap.name) {
    fields.push('company name')
  }
  if (oldSnap.tin !== undefined && newSnap.tin !== undefined && oldSnap.tin !== newSnap.tin) {
    fields.push('TIN')
  }
  if (
    oldSnap.tradeLicenceUrl !== undefined &&
    newSnap.tradeLicenceUrl !== undefined &&
    oldSnap.tradeLicenceUrl !== newSnap.tradeLicenceUrl
  ) {
    fields.push('trade licence')
  }
  if (
    oldSnap.otherDocumentsUrl !== undefined &&
    newSnap.otherDocumentsUrl !== undefined &&
    oldSnap.otherDocumentsUrl !== newSnap.otherDocumentsUrl
  ) {
    fields.push('certification / other documents')
  }
  return fields
}

// GET /api/companies - platform admins see all; company users see only their own company
export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const search = searchParams.get('search')?.trim() || ''
    const type = searchParams.get('type') || ''
    const status = searchParams.get('status') || ''

    const where: Record<string, unknown> = {}

    if (!isPlatformAdmin(user)) {
      where.id = user.companyId
    }

    if (search) {
      const containsFilter = isSqlite()
        ? { contains: search }
        : { contains: search, mode: 'insensitive' as const }
      where.OR = [
        { name: containsFilter },
        { tin: { contains: search } },
        { email: containsFilter },
      ]
    }
    if (type) where.type = type
    if (status) where.status = status

    const companies = await prisma.company.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      select: companyPublicSelect,
    })

    // For platform admins, attach latest re-verification / resubmission diff to PENDING companies
    if (isPlatformAdmin(user)) {
      const pendingIds = companies.filter((c) => c.status === 'PENDING').map((c) => c.id)
      if (pendingIds.length > 0) {
        const logs = await prisma.activityLog.findMany({
          where: {
            companyId: { in: pendingIds },
            entity: 'Company',
            action: { in: ['COMPANY_REVERIFICATION_TRIGGERED', 'COMPANY_RESUBMITTED'] },
          },
          orderBy: { createdAt: 'desc' },
          select: {
            companyId: true,
            action: true,
            oldValue: true,
            newValue: true,
            createdAt: true,
            user: { select: { fullName: true, email: true } },
          },
        })

        const latestByCompany = new Map<string, CompanyReviewDiff>()
        for (const log of logs) {
          if (!log.companyId || latestByCompany.has(log.companyId)) continue
          const oldSnap = safeParseSnapshot(log.oldValue)
          const newSnap = safeParseSnapshot(log.newValue)
          if (!oldSnap || !newSnap) continue
          latestByCompany.set(log.companyId, {
            action: log.action as 'COMPANY_REVERIFICATION_TRIGGERED' | 'COMPANY_RESUBMITTED',
            createdAt: log.createdAt.toISOString(),
            changedBy: log.user?.fullName || log.user?.email || null,
            changedFields: deriveChangedFields(oldSnap, newSnap),
            old: {
              name: oldSnap.name,
              tin: oldSnap.tin,
              tradeLicenceUrl: oldSnap.tradeLicenceUrl,
              otherDocumentsUrl: oldSnap.otherDocumentsUrl,
              status: oldSnap.status,
            },
            new: {
              name: newSnap.name,
              tin: newSnap.tin,
              tradeLicenceUrl: newSnap.tradeLicenceUrl,
              otherDocumentsUrl: newSnap.otherDocumentsUrl,
              status: newSnap.status,
            },
          })
        }

        return NextResponse.json(
          companies.map((c) => ({
            ...c,
            latestReviewDiff: c.status === 'PENDING' ? latestByCompany.get(c.id) ?? null : null,
          }))
        )
      }
    }

    return NextResponse.json(companies)
  } catch (error) {
    console.error('List companies error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}

// POST /api/companies - verify/reject a PENDING company (platform admin only)
export async function POST(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (user, req) => {
    if (!isPlatformAdmin(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    try {
      const body = await req.json()
      const data = companyVerifySchema.parse(body)

      const company = await prisma.company.findUnique({ where: { id: data.companyId } })
      if (!company) {
        return NextResponse.json({ error: 'Company not found' }, { status: 404 })
      }

      const nextStatus = data.decision === 'APPROVED' ? 'ACTIVE' : 'REJECTED'
      if (!canTransitionCompanyStatus(company.status, nextStatus)) {
        return NextResponse.json(
          { error: `Invalid status change: ${company.status} cannot move to ${nextStatus}.` },
          { status: 400 }
        )
      }

      if (data.decision === 'APPROVED' && data.tradeLicenceExpiry) {
        const expiryDate = new Date(data.tradeLicenceExpiry)
        if (Number.isNaN(expiryDate.getTime()) || expiryDate.getTime() <= Date.now()) {
          return NextResponse.json(
            { error: 'Trade licence expiry date must be in the future before approving.' },
            { status: 400 }
          )
        }
      }

      const updated = await prisma.company.update({
        where: { id: data.companyId },
        data: {
          verificationDecision: data.decision,
          verificationReason: data.reason ?? null,
          tradeLicenceExpiry: data.tradeLicenceExpiry ? new Date(data.tradeLicenceExpiry) : null,
          verifiedAt: new Date(),
          verifiedBy: user.id,
          status: nextStatus,
        },
        select: companyPublicSelect,
      })

      await logActivity({
        companyId: data.companyId,
        userId: user.id,
        action: `COMPANY_${data.decision}`,
        entity: 'Company',
        entityId: data.companyId,
        oldValue: company.status,
        newValue: updated.status,
        channel: 'WEBSITE',
        ipAddress: getClientIP(req),
      })

      await notifyCompanyAdmins({
        companyId: company.id,
        type: 'VERIFICATION',
        title: data.decision === 'APPROVED' ? 'Company Approved' : 'Company Rejected',
        message:
          data.decision === 'APPROVED'
            ? `${company.name} has been approved and is now active.`
            : `${company.name} was rejected.${data.reason ? ` Reason: ${data.reason}` : ''}`,
      })

      try {
        await sendVerificationDecisionEmail({
          to: company.email,
          companyName: company.name,
          decision: data.decision,
          reason: data.reason,
        })
      } catch (emailErr) {
        console.error('Verification email failed:', emailErr)
      }

      // If a supplier is approved, immediately invite them to matching open RFQs (even with 0 products)
      if (data.decision === 'APPROVED' && company.type === 'SUPPLIER') {
        const sp = await prisma.supplierProfile.findUnique({
          where: { companyId: company.id },
          select: { categories: true },
        })
        if (sp?.categories) {
          await enrollSupplierInOpenRfqs(
            company.id,
            sp.categories.split(',').map((s) => s.trim()).filter(Boolean)
          ).catch(() => 0)
        }
      }

      return NextResponse.json({
        message: `Company ${data.decision.toLowerCase()} successfully`,
        company: updated,
      })
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json(
          { error: 'Validation error', details: error.flatten().fieldErrors },
          { status: 400 }
        )
      }
      console.error('Verify company error:', error)
      return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
    }
  })
}

// PATCH /api/companies - suspend or restore a company (platform admin only)
export async function PATCH(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (user, req) => {
    if (!isPlatformAdmin(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    try {
      const { searchParams } = new URL(req.url)
      const id = searchParams.get('id')
      const action = searchParams.get('action')

      if (!id || (action !== 'suspend' && action !== 'restore')) {
        return NextResponse.json({ error: 'Missing or invalid id/action' }, { status: 400 })
      }

      const company = await prisma.company.findUnique({ where: { id } })
      if (!company) {
        return NextResponse.json({ error: 'Company not found' }, { status: 404 })
      }

      const nextStatus = action === 'suspend' ? 'SUSPENDED' : 'ACTIVE'
      if (!canTransitionCompanyStatus(company.status, nextStatus)) {
        return NextResponse.json(
          { error: `Invalid status change: ${company.status} cannot move to ${nextStatus}.` },
          { status: 400 }
        )
      }

      let reason = ''
      try {
        const body = await req.json()
        reason = typeof body?.reason === 'string' ? body.reason.trim() : ''
      } catch {
        reason = ''
      }

      if (action === 'suspend' && !reason) {
        return NextResponse.json({ error: 'A reason is required to suspend a company' }, { status: 400 })
      }

      const updated = await prisma.company.update({
        where: { id },
        data: {
          status: nextStatus,
          verificationReason: reason || undefined,
        },
        select: companyPublicSelect,
      })

      await logActivity({
        companyId: id,
        userId: user.id,
        action: `COMPANY_${action.toUpperCase()}`,
        entity: 'Company',
        entityId: id,
        oldValue: company.status,
        newValue: updated.status,
        channel: 'WEBSITE',
        ipAddress: getClientIP(req),
      })

      await notifyCompanyAdmins({
        companyId: id,
        type: 'SUSPENSION',
        title: action === 'suspend' ? 'Company Suspended' : 'Company Restored',
        message:
          action === 'suspend'
            ? `${company.name} has been suspended. Reason: ${reason}`
            : `${company.name} has been restored to active status.`,
      })

      return NextResponse.json({
        message: `Company ${action}ed successfully`,
        company: updated,
      })
    } catch (error) {
      console.error('Company status change error:', error)
      return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
    }
  })
}

// PUT /api/companies - update own company profile, stamp, signing rule, or resubmit a rejected company.
// Changing company name, TIN, trade licence, or certification/other documents resets ACTIVE status back to PENDING for re-verification.
export async function PUT(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (user, req) => {
    if (user.role !== 'COMPANY_ADMIN' && !isPlatformAdmin(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    try {
      const body = await req.json()
      const data = companyProfileUpdateSchema.parse(body)
      const targetCompanyId =
        isPlatformAdmin(user) && typeof body.companyId === 'string' ? body.companyId : user.companyId

      const company = await prisma.company.findUnique({ where: { id: targetCompanyId } })
      if (!company) {
        return NextResponse.json({ error: 'Company not found' }, { status: 404 })
      }

      // Validate signingRule is between 1 and number of active signers (at least 1)
      if (data.signingRule !== undefined) {
        const signerCount = await prisma.user.count({
          where: {
            companyId: targetCompanyId,
            status: 'ACTIVE',
            OR: [{ role: 'SIGNER' }, { permissions: { contains: 'SIGNER' } }],
          },
        })
        const maxAllowed = Math.max(1, signerCount)
        if (data.signingRule > maxAllowed) {
          return NextResponse.json(
            {
              error: `Signing rule cannot exceed your number of active signers (${maxAllowed}).`,
            },
            { status: 400 }
          )
        }
      }

      const normalizeDocUrl = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null)
      const incomingLicenceUrl =
        data.tradeLicenceUrl !== undefined ? normalizeDocUrl(data.tradeLicenceUrl) : undefined
      const incomingDocsUrl =
        data.otherDocumentsUrl !== undefined ? normalizeDocUrl(data.otherDocumentsUrl) : undefined

      const nameChanged = data.name !== undefined && data.name !== company.name
      const tinChanged = data.tin !== undefined && data.tin !== company.tin
      const licenceChanged =
        incomingLicenceUrl !== undefined &&
        incomingLicenceUrl !== null &&
        incomingLicenceUrl !== normalizeDocUrl(company.tradeLicenceUrl)
      const docsChanged =
        incomingDocsUrl !== undefined &&
        incomingDocsUrl !== normalizeDocUrl(company.otherDocumentsUrl)

      const changedSensitiveFields: string[] = []
      if (nameChanged) changedSensitiveFields.push('company name')
      if (tinChanged) changedSensitiveFields.push('TIN')
      if (licenceChanged) changedSensitiveFields.push('trade licence')
      if (docsChanged) changedSensitiveFields.push('certification / other documents')

      if (nameChanged || tinChanged) {
        const conflict = await prisma.company.findFirst({
          where: {
            id: { not: targetCompanyId },
            OR: [
              ...(nameChanged ? [{ name: data.name }] : []),
              ...(tinChanged ? [{ tin: data.tin }] : []),
            ],
          },
          select: { tin: true },
        })
        if (conflict) {
          const field = conflict.tin === data.tin ? 'TIN' : 'company name'
          return NextResponse.json({ error: `This ${field} is already used by another company.` }, { status: 409 })
        }
      }

      const needsReverification = changedSensitiveFields.length > 0 && company.status === 'ACTIVE'
      const wantsResubmit = data.resubmit && company.status === 'REJECTED'
      const changedSummary = changedSensitiveFields.join(', ')

      let nextStatus = company.status
      if (needsReverification || wantsResubmit) {
        nextStatus = 'PENDING'
      }

      const updated = await prisma.company.update({
        where: { id: targetCompanyId },
        data: {
          name: data.name ?? company.name,
          tin: data.tin ?? company.tin,
          city: data.city ?? company.city,
          address: data.address ?? company.address,
          contactName: data.contactName ?? company.contactName,
          phone: data.phone ?? company.phone,
          tradeLicenceUrl: incomingLicenceUrl ?? company.tradeLicenceUrl,
          otherDocumentsUrl:
            incomingDocsUrl !== undefined ? incomingDocsUrl : company.otherDocumentsUrl,
          tradeLicenceExpiry: licenceChanged ? null : company.tradeLicenceExpiry,
          stampImageUrl: data.stampImageUrl ?? company.stampImageUrl,
          signingRule: data.signingRule ?? company.signingRule,
          status: nextStatus,
          verificationDecision: needsReverification || wantsResubmit ? 'PENDING' : company.verificationDecision,
          verificationReason: wantsResubmit || needsReverification ? null : company.verificationReason,
        },
        select: companyPublicSelect,
      })

      await logActivity({
        companyId: targetCompanyId,
        userId: user.id,
        action: needsReverification
          ? 'COMPANY_REVERIFICATION_TRIGGERED'
          : wantsResubmit
            ? 'COMPANY_RESUBMITTED'
            : 'COMPANY_UPDATED',
        entity: 'Company',
        entityId: targetCompanyId,
        oldValue: JSON.stringify({
          name: company.name,
          tin: company.tin,
          tradeLicenceUrl: company.tradeLicenceUrl,
          otherDocumentsUrl: company.otherDocumentsUrl,
          status: company.status,
        }),
        newValue: JSON.stringify({
          name: updated.name,
          tin: updated.tin,
          tradeLicenceUrl: updated.tradeLicenceUrl,
          otherDocumentsUrl: updated.otherDocumentsUrl,
          status: updated.status,
          changedFields: changedSensitiveFields,
        }),
        channel: 'WEBSITE',
        ipAddress: getClientIP(req),
      })

      if (needsReverification || wantsResubmit) {
        await notifyPlatformAdmins({
          companyId: targetCompanyId,
          type: 'REGISTRATION',
          title: wantsResubmit ? 'Company Resubmitted for Review' : 'Company Needs Re-verification',
          message: wantsResubmit
            ? `${updated.name} resubmitted its application for verification.`
            : `${updated.name} updated its ${changedSummary} and requires admin re-verification.`,
        })
      } else if ((licenceChanged || docsChanged) && company.status === 'PENDING') {
        await notifyPlatformAdmins({
          companyId: targetCompanyId,
          type: 'REGISTRATION',
          title: 'Pending Company Updated Documents',
          message: `${updated.name} uploaded updated ${changedSummary} while pending review.`,
        })
      }

      return NextResponse.json({
        message: needsReverification
          ? `Company updated. Because ${changedSummary} changed, status moved to Pending for admin re-verification.`
          : wantsResubmit
            ? 'Company resubmitted for verification.'
            : 'Company settings saved.',
        company: updated,
      })
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json(
          { error: 'Validation error', details: error.flatten().fieldErrors },
          { status: 400 }
        )
      }
      console.error('Update company error:', error)
      return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
    }
  })
}
