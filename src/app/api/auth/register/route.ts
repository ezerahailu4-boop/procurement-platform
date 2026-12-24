import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { hashPassword } from '@/lib/auth'
import { logActivity, getClientIP } from '@/lib/security'
import { companyRegisterSchema } from '@/lib/validations'

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const body = await req.json()
    const data = companyRegisterSchema.parse(body)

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

    const { company, adminUser } = await prisma.$transaction(async (tx) => {
      const createdCompany = await tx.company.create({
        data: {
          name: data.name,
          type: data.type,
          tin: data.tin,
          tradeLicenceUrl: data.tradeLicenceUrl ?? null,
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

      // Store passwordHash on the admin user so they can sign in once the company is approved
      const createdAdmin = await tx.user.create({
        data: {
          companyId: createdCompany.id,
          fullName: data.contactName,
          email: data.email,
          phone: data.phone,
          passwordHash,
          role: 'COMPANY_ADMIN',
          permissions: 'COMPANY_ADMIN',
          status: 'ACTIVE',
        },
      })

      return { company: createdCompany, adminUser: createdAdmin }
    })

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
