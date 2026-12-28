import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import {
  verifyPassword,
  recordFailedLogin,
  resetFailedLogin,
  isLocked,
} from '@/lib/auth'
import { logActivity, getClientIP } from '@/lib/security'
import { isSafeUrl } from '@/lib/validations'
import { notifyPlatformAdmins } from '@/lib/notifications'

const resubmitRequestSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
  mode: z.enum(['fetch', 'submit']).default('fetch'),
  name: z.string().min(2, 'Company name must be at least 2 characters').max(150).optional(),
  tin: z.string().regex(/^\d+$/, 'TIN must contain only digits').optional(),
  city: z.string().min(1, 'City is required').optional(),
  address: z.string().min(1, 'Address is required').max(250).optional(),
  contactName: z.string().min(2, 'Contact name must be at least 2 characters').max(100).optional(),
  phone: z.string().min(1, 'Phone number is required').optional(),
  tradeLicenceUrl: z.string().refine(isSafeUrl, 'Invalid trade licence URL').optional(),
  otherDocumentsUrl: z.string().refine(isSafeUrl, 'Invalid document URL').optional(),
})

/**
 * Self-service resubmission endpoint for REJECTED companies.
 * Requires valid COMPANY_ADMIN email + password (no session cookie is issued).
 * Transitions company strictly REJECTED -> PENDING and clears the old rejection reason.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const body = await req.json()
    const data = resubmitRequestSchema.parse(body)
    const ipAddress = getClientIP(req)

    const user = await prisma.user.findFirst({
      where: { email: data.email.trim().toLowerCase() },
      include: { company: true },
    })

    if (!user) {
      await new Promise((r) => setTimeout(r, 300))
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 })
    }

    if (isLocked(user.lockedUntil)) {
      return NextResponse.json({ error: 'Account locked. Try again later.' }, { status: 423 })
    }

    if (!user.passwordHash || !(await verifyPassword(data.password, user.passwordHash))) {
      await recordFailedLogin('user', user.id)
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 })
    }

    await resetFailedLogin('user', user.id)

    if (user.role !== 'COMPANY_ADMIN' && user.role !== 'PLATFORM_ADMIN') {
      return NextResponse.json(
        { error: 'Only the company administrator can resubmit a rejected application.' },
        { status: 403 }
      )
    }

    const company = user.company
    if (company.status !== 'REJECTED') {
      return NextResponse.json(
        { error: `Only rejected companies can be resubmitted (current status: ${company.status}).` },
        { status: 400 }
      )
    }

    if (data.mode === 'fetch') {
      return NextResponse.json({
        company: {
          name: company.name,
          type: company.type,
          tin: company.tin,
          city: company.city,
          address: company.address,
          contactName: company.contactName,
          phone: company.phone,
          tradeLicenceUrl: company.tradeLicenceUrl,
          otherDocumentsUrl: company.otherDocumentsUrl,
          verificationReason: company.verificationReason,
        },
      })
    }

    // Check uniqueness if name or TIN changed
    const nextName = data.name?.trim() || company.name
    const nextTin = data.tin?.trim() || company.tin

    if (nextName !== company.name || nextTin !== company.tin) {
      const conflict = await prisma.company.findFirst({
        where: {
          id: { not: company.id },
          OR: [
            ...(nextName !== company.name ? [{ name: nextName }] : []),
            ...(nextTin !== company.tin ? [{ tin: nextTin }] : []),
          ],
        },
        select: { name: true, tin: true },
      })
      if (conflict) {
        const field = conflict.tin === nextTin ? 'TIN' : 'company name'
        return NextResponse.json({ error: `This ${field} is already registered by another company.` }, { status: 409 })
      }
    }

    const updated = await prisma.company.update({
      where: { id: company.id },
      data: {
        name: nextName,
        tin: nextTin,
        city: data.city?.trim() || company.city,
        address: data.address?.trim() || company.address,
        contactName: data.contactName?.trim() || company.contactName,
        phone: data.phone?.trim() || company.phone,
        tradeLicenceUrl: data.tradeLicenceUrl || company.tradeLicenceUrl,
        otherDocumentsUrl:
          data.otherDocumentsUrl !== undefined
            ? data.otherDocumentsUrl || company.otherDocumentsUrl
            : company.otherDocumentsUrl,
        status: 'PENDING',
        verificationDecision: 'PENDING',
        verificationReason: null,
      },
      select: { id: true, name: true, status: true, type: true },
    })

    const changedFields: string[] = []
    if (updated.name !== company.name) changedFields.push('company name')
    if (nextTin !== company.tin) changedFields.push('TIN')
    if ((data.tradeLicenceUrl || company.tradeLicenceUrl) !== company.tradeLicenceUrl) {
      changedFields.push('trade licence')
    }
    const nextOtherDocs =
      data.otherDocumentsUrl !== undefined
        ? data.otherDocumentsUrl || company.otherDocumentsUrl
        : company.otherDocumentsUrl
    if (nextOtherDocs !== company.otherDocumentsUrl) {
      changedFields.push('certification / other documents')
    }

    await logActivity({
      companyId: company.id,
      userId: user.id,
      action: 'COMPANY_RESUBMITTED',
      entity: 'Company',
      entityId: company.id,
      oldValue: JSON.stringify({
        name: company.name,
        tin: company.tin,
        tradeLicenceUrl: company.tradeLicenceUrl,
        otherDocumentsUrl: company.otherDocumentsUrl,
        status: 'REJECTED',
      }),
      newValue: JSON.stringify({
        name: updated.name,
        tin: nextTin,
        tradeLicenceUrl: data.tradeLicenceUrl || company.tradeLicenceUrl,
        otherDocumentsUrl: nextOtherDocs,
        status: 'PENDING',
        changedFields,
      }),
      channel: 'WEBSITE',
      ipAddress,
    })

    await notifyPlatformAdmins({
      companyId: company.id,
      type: 'REGISTRATION',
      title: 'Rejected Company Resubmitted',
      message: `${updated.name} (${updated.type}) updated its application and resubmitted for verification.`,
    })

    return NextResponse.json({
      message: 'Your application has been resubmitted and is now pending admin verification.',
      company: updated,
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message || 'Validation error', details: error.flatten().fieldErrors },
        { status: 400 }
      )
    }
    console.error('Company resubmit error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}
