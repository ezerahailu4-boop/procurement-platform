import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { logActivity, getClientIP, withAuth } from '@/lib/security'
import { baselinePriceSchema } from '@/lib/stage3-validations'

// GET /api/baselines
export async function GET(): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const items = await prisma.baselinePrice.findMany({
      where: isPlatformAdmin(user) ? {} : { companyId: user.companyId },
      include: { unit: { select: { id: true, name: true } } },
      orderBy: { priceDate: 'desc' },
      take: 300,
    })

    return NextResponse.json(
      items.map((b) => ({
        ...b,
        unitPrice: Number(b.unitPrice),
        priceDate: b.priceDate.toISOString(),
        createdAt: b.createdAt.toISOString(),
      }))
    )
  } catch (error) {
    console.error('List baselines error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}

// POST /api/baselines — add single baseline price or CSV batch import (company admin)
export async function POST(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (user, req) => {
    if (user.role !== 'COMPANY_ADMIN' && !isPlatformAdmin(user)) {
      return NextResponse.json({ error: 'Only company admins can manage baseline prices.' }, { status: 403 })
    }

    try {
      const body = await req.json()

      // Batch import mode
      if (Array.isArray(body?.items)) {
        const units = await prisma.unit.findMany({ select: { id: true, name: true } })
        const unitByName = new Map(units.map((u) => [u.name.trim().toLowerCase(), u.id]))
        const unitById = new Set(units.map((u) => u.id))
        const todayEnd = new Date()
        todayEnd.setHours(23, 59, 59, 999)

        let imported = 0
        const errors: string[] = []
        for (let i = 0; i < body.items.length && i < 200; i++) {
          const row = body.items[i] as Record<string, unknown>
          const rawUnit = String(row.unitId || row.unit || '').trim()
          const unitId = unitById.has(rawUnit)
            ? rawUnit
            : unitByName.get(rawUnit.toLowerCase()) || ''
          const parsed = baselinePriceSchema.safeParse({
            item: String(row.item || '').trim(),
            unitId,
            unitPrice: row.unitPrice,
            vatType: String(row.vatType || 'EXCLUDED').toUpperCase(),
            priceDate: String(row.priceDate || '').trim(),
            usualDays: row.usualDays ?? 0,
          })
          if (!parsed.success) {
            errors.push(`Row ${i + 1}: ${parsed.error.issues[0]?.message || 'Invalid row'}`)
            continue
          }
          const d = new Date(parsed.data.priceDate)
          if (Number.isNaN(d.getTime()) || d.getTime() > todayEnd.getTime()) {
            errors.push(`Row ${i + 1}: Price date cannot be in the future`)
            continue
          }
          await prisma.baselinePrice.create({
            data: {
              companyId: user.companyId,
              item: parsed.data.item,
              unitId: parsed.data.unitId,
              unitPrice: parsed.data.unitPrice,
              vatType: parsed.data.vatType,
              priceDate: d,
              usualDays: parsed.data.usualDays,
              createdBy: user.id,
            },
          })
          imported++
        }

        await logActivity({
          companyId: user.companyId,
          userId: user.id,
          action: 'BASELINES_IMPORTED',
          entity: 'BaselinePrice',
          newValue: `Imported ${imported} baseline item(s)`,
          channel: 'WEBSITE',
          ipAddress: getClientIP(req),
        })

        return NextResponse.json({
          message: `Imported ${imported} baseline item(s)${errors.length > 0 ? ` (${errors.length} skipped)` : ''}.`,
          imported,
          errors,
        })
      }

      const data = baselinePriceSchema.parse(body)
      const priceDate = new Date(data.priceDate)
      const todayEnd = new Date()
      todayEnd.setHours(23, 59, 59, 999)
      if (Number.isNaN(priceDate.getTime()) || priceDate.getTime() > todayEnd.getTime()) {
        return NextResponse.json({ error: 'Price date cannot be in the future.' }, { status: 400 })
      }

      const created = await prisma.baselinePrice.create({
        data: {
          companyId: user.companyId,
          item: data.item,
          unitId: data.unitId,
          unitPrice: data.unitPrice,
          vatType: data.vatType,
          priceDate,
          usualDays: data.usualDays,
          createdBy: user.id,
        },
        include: { unit: { select: { id: true, name: true } } },
      })

      return NextResponse.json(
        {
          message: 'Baseline price added.',
          item: { ...created, unitPrice: Number(created.unitPrice), priceDate: created.priceDate.toISOString() },
        },
        { status: 201 }
      )
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json({ error: error.issues[0]?.message || 'Validation error' }, { status: 400 })
      }
      console.error('Create baseline error:', error)
      return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
    }
  })
}

// DELETE /api/baselines?id=...
export async function DELETE(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (user) => {
    if (user.role !== 'COMPANY_ADMIN' && !isPlatformAdmin(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    const id = new URL(req.url).searchParams.get('id')
    if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

    const existing = await prisma.baselinePrice.findUnique({ where: { id } })
    if (!existing) return NextResponse.json({ error: 'Baseline item not found' }, { status: 404 })
    if (existing.companyId !== user.companyId && !isPlatformAdmin(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    await prisma.baselinePrice.delete({ where: { id } })
    return NextResponse.json({ message: 'Baseline price deleted.' })
  })
}
