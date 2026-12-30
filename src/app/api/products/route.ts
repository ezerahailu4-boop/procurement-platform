import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { logActivity, getClientIP, withAuth } from '@/lib/security'
import { productSchema } from '@/lib/stage2-validations'
import { isLicenceExpired } from '@/lib/stage2-rules'
import { getSupplierMetricsMap } from '@/lib/stage3-storage'

const isSqlite = () => (process.env.DATABASE_URL || '').startsWith('file:')

function serializeProduct(p: {
  id: string
  companyId: string
  categoryId: string
  unitId: string
  name: string
  itemCode: string | null
  description: string
  specification: string | null
  currency: string
  vatType: string
  minOrderQty: { toString(): string } | number
  stock: string
  leadTimeDays: number
  validUntil: Date
  visible: boolean
  isLocal: boolean
  createdAt: Date
  updatedAt: Date
  company: { id: string; name: string; city: string; status: string; tradeLicenceExpiry: Date | null; supplierProfile: { logoUrl: string | null } | null }
  category: { id: string; name: string }
  unit: { id: string; name: string }
  priceTiers: { id: string; minQty: { toString(): string } | number; unitPrice: { toString(): string } | number; deliveryType: string; deliveryFee: { toString(): string } | number | null }[]
  images: { id: string; file: string; position: number }[]
}) {
  const now = new Date()
  return {
    id: p.id,
    companyId: p.companyId,
    categoryId: p.categoryId,
    unitId: p.unitId,
    name: p.name,
    itemCode: p.itemCode,
    description: p.description,
    specification: p.specification,
    currency: p.currency,
    vatType: p.vatType,
    minOrderQty: Number(p.minOrderQty),
    stock: p.stock,
    leadTimeDays: p.leadTimeDays,
    validUntil: p.validUntil.toISOString(),
    priceExpired: p.validUntil.getTime() < now.getTime(),
    visible: p.visible,
    isLocal: p.isLocal,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    company: {
      id: p.company.id,
      name: p.company.name,
      city: p.company.city,
      status: p.company.status,
      logoUrl: p.company.supplierProfile?.logoUrl || null,
    },
    category: p.category,
    unit: p.unit,
    priceTiers: [...p.priceTiers]
      .sort((a, b) => Number(a.minQty) - Number(b.minQty))
      .map((t) => ({
        id: t.id,
        minQty: Number(t.minQty),
        unitPrice: Number(t.unitPrice),
        deliveryType: t.deliveryType,
        deliveryFee: t.deliveryFee != null ? Number(t.deliveryFee) : null,
      })),
    images: [...p.images].sort((a, b) => a.position - b.position),
  }
}

// GET /api/products?search=&categoryId=&supplierId=&mine=true
export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const mine = searchParams.get('mine') === 'true'
    const search = searchParams.get('search')?.trim() || ''
    const categoryId = searchParams.get('categoryId')?.trim() || ''
    const supplierId = searchParams.get('supplierId')?.trim() || ''

    const where: Record<string, unknown> = {}

    if (mine) {
      // Suppliers manage their own listings (including hidden ones)
      where.companyId = user.companyId
    } else if (!isPlatformAdmin(user)) {
      // Buyers see only visible listings from ACTIVE suppliers
      where.visible = true
      where.company = { status: 'ACTIVE', type: 'SUPPLIER' }
    } else if (searchParams.get('includeHidden') !== 'true') {
      where.visible = true
    }

    if (categoryId && categoryId !== 'ALL') where.categoryId = categoryId
    if (supplierId && supplierId !== 'ALL') where.companyId = supplierId

    if (search.length >= 2) {
      const contains = isSqlite()
        ? { contains: search }
        : { contains: search, mode: 'insensitive' as const }
      where.OR = [
        { name: contains },
        { description: contains },
        { specification: contains },
        { itemCode: contains },
      ]
    }

    const products = await prisma.product.findMany({
      where,
      include: {
        company: {
          select: {
            id: true,
            name: true,
            city: true,
            status: true,
            tradeLicenceExpiry: true,
            supplierProfile: { select: { logoUrl: true } },
          },
        },
        category: { select: { id: true, name: true } },
        unit: { select: { id: true, name: true } },
        priceTiers: true,
        images: true,
      },
      orderBy: { updatedAt: 'desc' },
      take: 200,
    })

    const metricsMap = await getSupplierMetricsMap(products.map((p) => p.companyId))

    // Per Stage 3 spec: 3+ flagged cancellations in 90 days lower supplier search ranking
    const serialized = products.map((p) => {
      const m = metricsMap.get(p.companyId)
      return {
        ...serializeProduct(p),
        supplierRating: m?.avgRating ?? null,
        supplierReviewCount: m?.reviewCount ?? 0,
        supplierPenalized: m?.penalized ?? false,
      }
    })

    if (!mine) {
      serialized.sort((a, b) => Number(a.supplierPenalized) - Number(b.supplierPenalized))
    }

    return NextResponse.json(serialized)
  } catch (error) {
    console.error('List products error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}

// POST /api/products - supplier creates & publishes a product listing
export async function POST(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (user, req) => {
    try {
      const company = await prisma.company.findUnique({ where: { id: user.companyId } })
      if (!company || company.type !== 'SUPPLIER') {
        return NextResponse.json({ error: 'Only supplier companies can list products.' }, { status: 403 })
      }
      if (company.status !== 'ACTIVE') {
        return NextResponse.json({ error: 'Your company must be Active to list products.' }, { status: 403 })
      }
      if (isLicenceExpired(company.tradeLicenceExpiry)) {
        return NextResponse.json(
          { error: 'Your trade licence has expired. Upload a renewed licence before listing new products.' },
          { status: 403 }
        )
      }

      const body = await req.json()
      const data = productSchema.parse(body)

      const validUntilDate = new Date(data.validUntil)
      const todayStart = new Date()
      todayStart.setHours(0, 0, 0, 0)
      if (Number.isNaN(validUntilDate.getTime()) || validUntilDate < todayStart) {
        return NextResponse.json({ error: 'Price valid until must be today or later.' }, { status: 400 })
      }

      if (data.itemCode) {
        const dup = await prisma.product.findFirst({
          where: { companyId: user.companyId, itemCode: data.itemCode },
          select: { id: true },
        })
        if (dup) {
          return NextResponse.json({ error: 'Item code already exists in your catalog.' }, { status: 409 })
        }
      }

      const created = await prisma.product.create({
        data: {
          companyId: user.companyId,
          categoryId: data.categoryId,
          unitId: data.unitId,
          name: data.name,
          itemCode: data.itemCode || null,
          description: data.description,
          specification: data.specification || null,
          currency: data.currency,
          vatType: data.vatType,
          minOrderQty: data.minOrderQty,
          stock: data.stock,
          leadTimeDays: data.leadTimeDays,
          validUntil: validUntilDate,
          visible: data.visible,
          isLocal: data.isLocal,
          priceTiers: {
            create: data.priceTiers.map((t) => ({
              minQty: t.minQty,
              unitPrice: t.unitPrice,
              deliveryType: t.deliveryType,
              deliveryFee: t.deliveryType === 'PAID' ? (t.deliveryFee ?? 0) : null,
            })),
          },
          images: {
            create: data.images.slice(0, 5).map((file, idx) => ({ file, position: idx })),
          },
        },
        include: {
          company: {
            select: {
              id: true,
              name: true,
              city: true,
              status: true,
              tradeLicenceExpiry: true,
              supplierProfile: { select: { logoUrl: true } },
            },
          },
          category: { select: { id: true, name: true } },
          unit: { select: { id: true, name: true } },
          priceTiers: true,
          images: true,
        },
      })

      await logActivity({
        companyId: user.companyId,
        userId: user.id,
        action: 'PRODUCT_CREATED',
        entity: 'Product',
        entityId: created.id,
        newValue: `${created.name} (${data.priceTiers.length} price tier(s))`,
        channel: 'WEBSITE',
        ipAddress: getClientIP(req),
      })

      return NextResponse.json(serializeProduct(created), { status: 201 })
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json(
          { error: error.issues[0]?.message || 'Validation error', details: error.flatten().fieldErrors },
          { status: 400 }
        )
      }
      console.error('Create product error:', error)
      return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
    }
  })
}
