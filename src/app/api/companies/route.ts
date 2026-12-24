import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { logActivity, getClientIP, withAuth } from '@/lib/security'
import { companyVerifySchema } from '@/lib/validations'
import { sendVerificationDecisionEmail } from '@/lib/email'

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

    return NextResponse.json(companies)
  } catch (error) {
    console.error('List companies error:', error)
    return NextResponse.json(
      { error: 'Something went wrong. Try again.' },
      { status: 500 }
    )
  }
}

// POST /api/companies - verify/reject a company (platform admin only)
export async function POST(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (user, req) => {
    if (!isPlatformAdmin(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    try {
      const body = await req.json()
      const data = companyVerifySchema.parse(body)

      const company = await prisma.company.findUnique({
        where: { id: data.companyId },
      })

      if (!company) {
        return NextResponse.json({ error: 'Company not found' }, { status: 404 })
      }

      const updated = await prisma.company.update({
        where: { id: data.companyId },
        data: {
          verificationDecision: data.decision,
          verificationReason: data.reason ?? null,
          tradeLicenceExpiry: data.tradeLicenceExpiry ? new Date(data.tradeLicenceExpiry) : null,
          verifiedAt: new Date(),
          verifiedBy: user.id,
          status: data.decision === 'APPROVED' ? 'ACTIVE' : 'REJECTED',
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
      return NextResponse.json(
        { error: 'Something went wrong. Try again.' },
        { status: 500 }
      )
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

      let reason = ''
      try {
        const body = await req.json()
        reason = typeof body?.reason === 'string' ? body.reason : ''
      } catch {
        reason = ''
      }

      const updated = await prisma.company.update({
        where: { id },
        data: {
          status: action === 'suspend' ? 'SUSPENDED' : 'ACTIVE',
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

      return NextResponse.json({
        message: `Company ${action}ed successfully`,
        company: updated,
      })
    } catch (error) {
      console.error('Company status change error:', error)
      return NextResponse.json(
        { error: 'Something went wrong. Try again.' },
        { status: 500 }
      )
    }
  })
}
