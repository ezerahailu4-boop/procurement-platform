import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser } from '@/lib/auth'
import { logActivity, getClientIP, withAuth } from '@/lib/security'
import { companyVerifySchema } from '@/lib/validations'

// GET /api/companies - list companies (platform admin only)
export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (user.role !== 'COMPANY_ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const search = searchParams.get('search') || ''
    const type = searchParams.get('type') || ''
    const status = searchParams.get('status') || ''

    const where: any = {}

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { tin: { contains: search } },
        { email: { contains: search, mode: 'insensitive' } },
      ]
    }
    if (type) where.type = type
    if (status) where.status = status

    const companies = await prisma.company.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { users: true } },
      },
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

// POST /api/companies/verify - verify/reject a company (platform admin)
export async function POST(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (user, req) => {
    if (user.role !== 'COMPANY_ADMIN') {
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
          status:
            data.decision === 'APPROVED' ? 'ACTIVE' : company.status === 'REJECTED' ? 'PENDING' : 'REJECTED',
        },
        include: { users: true },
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
  }, undefined)
}

// PATCH /api/companies/:id/suspend - suspend a company
export async function PATCH(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (user, req) => {
    if (user.role !== 'COMPANY_ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    try {
      const { searchParams } = new URL(req.url)
      const id = searchParams.get('id')
      const action = searchParams.get('action') // suspend | restore

      if (!id || !action) {
        return NextResponse.json({ error: 'Missing id or action' }, { status: 400 })
      }

      const company = await prisma.company.findUnique({ where: { id } })
      if (!company) {
        return NextResponse.json({ error: 'Company not found' }, { status: 404 })
      }

      const reason = (await req.json())?.reason || ''

      const updated = await prisma.company.update({
        where: { id },
        data: {
          status: action === 'suspend' ? 'SUSPENDED' : 'ACTIVE',
          verificationReason: reason || undefined,
        },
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
  }, undefined)
}
