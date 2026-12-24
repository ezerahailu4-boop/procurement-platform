import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import {
  hashPassword,
  signToken,
  setSessionCookie,
  recordFailedLogin,
  resetFailedLogin,
  isLocked,
} from '@/lib/auth'
import { logActivity, getClientIP } from '@/lib/security'
import { companyRegisterSchema } from '@/lib/validations'

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const body = await req.json()
    const data = companyRegisterSchema.parse(body)

    // Check if company already exists
    const existingCompany = await prisma.company.findFirst({
      where: {
        OR: [{ email: data.email }, { tin: data.tin }, { name: data.name }],
      },
    })

    if (existingCompany) {
      let field = ''
      if (existingCompany.email === data.email) field = 'email'
      else if (existingCompany.tin === data.tin) field = 'TIN'
      else if (existingCompany.name === data.name) field = 'company name'
      return NextResponse.json(
        { error: `${field} already registered` },
        { status: 409 }
      )
    }

    const passwordHash = await hashPassword(data.password)

    const company = await prisma.company.create({
      data: {
        name: data.name,
        type: data.type,
        tin: data.tin,
        city: data.city,
        address: data.address,
        contactName: data.contactName,
        phone: data.phone,
        email: data.email,
        passwordHash,
        status: 'PENDING',
        signingRule: 1,
      },
    })

    // Create the representative as company_admin
    const adminUser = await prisma.user.create({
      data: {
        companyId: company.id,
        fullName: data.contactName,
        email: data.email,
        phone: data.phone,
        role: 'COMPANY_ADMIN',
        permissions: 'COMPANY_ADMIN',
        status: 'ACTIVE',
      },
    })

    // Log activity
    await logActivity({
      companyId: company.id,
      userId: adminUser.id,
      action: 'COMPANY_REGISTERED',
      entity: 'Company',
      entityId: company.id,
      channel: 'WEBSITE',
      ipAddress: getClientIP(req),
    })

    return NextResponse.json(
      {
        message: 'Company registered successfully. Pending verification.',
        companyId: company.id,
        status: company.status,
      },
      { status: 201 }
    )
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.flatten().fieldErrors },
        { status: 400 }
      )
    }
    console.error('Registration error:', error)
    return NextResponse.json(
      { error: 'Something went wrong. Try again.' },
      { status: 500 }
    )
  }
}
