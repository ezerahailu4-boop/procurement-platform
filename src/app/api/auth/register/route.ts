import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { hashPassword } from '@/lib/auth'
import { logActivity, getClientIP } from '@/lib/security'
import { companyRegisterSchema } from '@/lib/validations'
import { notifyPlatformAdmins } from '@/lib/notifications'

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const body = await req.json()
    const data = companyRegisterSchema.parse(body)

    const normalizedEmail = data.email.trim().toLowerCase()

    const [existingCompany, existingUser] = await Promise.all([
      prisma.company.findFirst({
        where: {
          OR: [
            { email: { equals: normalizedEmail, mode: 'insensitive' } },
            { tin: data.tin },
            { name: data.name },
          ],
        },
      }),
      prisma.user.findFirst({
        where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
        select: { id: true },
      }),
    ])

    if (existingCompany) {
      let field = ''
      if (existingCompany.email.toLowerCase() === normalizedEmail) field = 'email'
      else if (existingCompany.tin === data.tin) field = 'TIN'
      else if (existingCompany.name === data.name) field = 'company name'
      const hint =
        existingCompany.status === 'REJECTED'
          ? ' This belongs to a rejected application — sign in on the Login page to fix and resubmit it.'
          : ''
      return NextResponse.json(
        { error: `${field} already registered.${hint}`, existingStatus: existingCompany.status },
        { status: 409 }
      )
    }

    if (existingUser) {
      return NextResponse.json(
        { error: 'This email is already registered to an existing user account.' },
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
          tradeLicenceUrl: data.tradeLicenceUrl,
          otherDocumentsUrl: data.otherDocumentsUrl ?? null,
          city: data.city,
          address: data.address,
          contactName: data.contactName,
          phone: data.phone,
          email: normalizedEmail,
          passwordHash,
          status: 'PENDING',
          verificationDecision: 'PENDING',
          signingRule: 1,
        },
      })

      const createdAdmin = await tx.user.create({
        data: {
          companyId: createdCompany.id,
          fullName: data.contactName,
          email: normalizedEmail,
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
      newValue: `${company.name} (${company.type}, TIN ${company.tin})`,
      channel: 'WEBSITE',
      ipAddress: getClientIP(req),
    })

    // Notify platform admins in-app + Telegram (3x retry)
    await notifyPlatformAdmins({
      companyId: company.id,
      type: 'REGISTRATION',
      title: 'New Company Registration',
      message: `${company.name} (${company.type}) registered with TIN ${company.tin}. Call ${company.contactName} at ${company.phone} to verify.`,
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
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}
