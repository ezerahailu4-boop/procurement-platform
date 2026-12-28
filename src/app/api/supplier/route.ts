import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser } from '@/lib/auth'
import { logActivity, getClientIP, withAuth } from '@/lib/security'
import { supplierProfileSchema } from '@/lib/validations'
import { enrollSupplierInOpenRfqs } from '@/lib/stage2-storage'

// GET /api/supplier - get supplier profile
export async function GET(): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const company = await prisma.company.findUnique({
      where: { id: user.companyId },
      include: { supplierProfile: true },
    })

    if (!company) {
      return NextResponse.json({ error: 'Company not found' }, { status: 404 })
    }

    if (company.type !== 'SUPPLIER') {
      return NextResponse.json({ error: 'Not a supplier company' }, { status: 403 })
    }

    return NextResponse.json(company.supplierProfile)
  } catch (error) {
    console.error('Get supplier profile error:', error)
    return NextResponse.json(
      { error: 'Something went wrong. Try again.' },
      { status: 500 }
    )
  }
}

// POST /api/supplier - create or update supplier profile
export async function POST(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (sessionUser, req) => {
    try {
      const body = await req.json()
      const data = supplierProfileSchema.parse(body)

      const company = await prisma.company.findUnique({
        where: { id: sessionUser.companyId },
      })

      if (!company) {
        return NextResponse.json({ error: 'Company not found' }, { status: 404 })
      }

      if (company.type !== 'SUPPLIER') {
        return NextResponse.json({ error: 'Not a supplier company' }, { status: 403 })
      }

      const existing = await prisma.supplierProfile.findUnique({
        where: { companyId: sessionUser.companyId },
      })

      const freeDeliveryAbove = data.freeDeliveryAbove
        ? parseFloat(data.freeDeliveryAbove)
        : null
      const deliveryFee = data.deliveryFee ? parseFloat(data.deliveryFee) : null

      let profile
      if (existing) {
        profile = await prisma.supplierProfile.update({
          where: { companyId: sessionUser.companyId },
          data: {
            categories: data.categoryIds.join(','),
            logoUrl: data.logoUrl ?? existing.logoUrl,
            proformaPrefix: data.proformaPrefix,
            deliveryOffered: data.deliveryOffered,
            freeDeliveryAbove,
            deliveryFee,
            paymentTerm: data.paymentTerm,
          },
        })
      } else {
        profile = await prisma.supplierProfile.create({
          data: {
            companyId: sessionUser.companyId,
            categories: data.categoryIds.join(','),
            logoUrl: data.logoUrl ?? null,
            proformaPrefix: data.proformaPrefix,
            deliveryOffered: data.deliveryOffered,
            freeDeliveryAbove,
            deliveryFee,
            paymentTerm: data.paymentTerm,
          },
        })
      }

      await logActivity({
        companyId: sessionUser.companyId,
        userId: sessionUser.id,
        action: 'SUPPLIER_PROFILE_SAVED',
        entity: 'SupplierProfile',
        entityId: profile.id,
        channel: 'WEBSITE',
        ipAddress: getClientIP(req),
      })

      // Enroll supplier (even with 0 posted products) into open matching RFQs
      const matchedOpenRfqs = await enrollSupplierInOpenRfqs(
        sessionUser.companyId,
        data.categoryIds
      ).catch(() => 0)

      return NextResponse.json({
        message:
          matchedOpenRfqs > 0
            ? `Supplier profile saved. You were invited to ${matchedOpenRfqs} open RFQ(s) in your categories.`
            : 'Supplier profile saved',
        profile,
        matchedOpenRfqs,
      })
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json(
          { error: 'Validation error', details: error.flatten().fieldErrors },
          { status: 400 }
        )
      }
      console.error('Supplier profile error:', error)
      return NextResponse.json(
        { error: 'Something went wrong. Try again.' },
        { status: 500 }
      )
    }
  }, undefined)
}

// PUT /api/supplier/logo - upload logo (placeholder - actual upload handled separately)
export async function PUT(): Promise<NextResponse> {
  return NextResponse.json(
    { error: 'File upload endpoint - use multipart form' },
    { status: 501 }
  )
}
