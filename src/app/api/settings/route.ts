import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { getPlatformVatRate } from '@/lib/stage2-storage'
import { vatSettingSchema } from '@/lib/stage2-validations'
import { logActivity, getClientIP, withAuth } from '@/lib/security'

export async function GET(): Promise<NextResponse> {
  const user = await getSessionUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const vatRate = await getPlatformVatRate()
  return NextResponse.json({ vatRate })
}

export async function PATCH(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (user, req) => {
    if (!isPlatformAdmin(user)) {
      return NextResponse.json({ error: 'Forbidden — platform admin only' }, { status: 403 })
    }
    try {
      const body = await req.json()
      const { vatRate } = vatSettingSchema.parse(body)
      const previous = await getPlatformVatRate()

      await prisma.platformSetting.upsert({
        where: { key: 'vat_rate' },
        create: { key: 'vat_rate', value: String(vatRate) },
        update: { value: String(vatRate) },
      })

      await logActivity({
        companyId: user.companyId,
        userId: user.id,
        action: 'VAT_RATE_UPDATED',
        entity: 'PlatformSetting',
        entityId: 'vat_rate',
        oldValue: `${previous}%`,
        newValue: `${vatRate}%`,
        channel: 'WEBSITE',
        ipAddress: getClientIP(req),
      })

      return NextResponse.json({
        message: `Default VAT rate updated to ${vatRate}%. Applies to new quotations only.`,
        vatRate,
      })
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json({ error: error.issues[0]?.message || 'Validation error' }, { status: 400 })
      }
      console.error('Update VAT rate error:', error)
      return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
    }
  })
}
