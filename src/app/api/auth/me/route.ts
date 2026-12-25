import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSessionUser, signToken, setSessionCookie } from '@/lib/auth'

// GET /api/auth/me - returns session user, company summary, supplier profile flag,
// and refreshes the session cookie (sliding 30-min inactivity timeout per Stage 1 spec).
export async function GET(): Promise<NextResponse> {
  const user = await getSessionUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const company = await prisma.company.findUnique({
    where: { id: user.companyId },
    select: {
      id: true,
      name: true,
      type: true,
      status: true,
      signingRule: true,
      stampImageUrl: true,
      supplierProfile: { select: { id: true, categories: true } },
    },
  })

  // Slide inactivity session window on authenticated requests
  const refreshedToken = signToken({ userId: user.id, companyId: user.companyId })
  await setSessionCookie(refreshedToken)

  const supplierProfileComplete =
    company?.type === 'SUPPLIER'
      ? Boolean(company.supplierProfile?.id && company.supplierProfile?.categories?.trim())
      : true

  return NextResponse.json({
    user,
    company: company
      ? {
          id: company.id,
          name: company.name,
          type: company.type,
          status: company.status,
          signingRule: company.signingRule,
          hasStamp: Boolean(company.stampImageUrl),
        }
      : null,
    supplierProfileComplete,
  })
}
