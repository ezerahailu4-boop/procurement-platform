import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { logActivity, getClientIP, withAuth } from '@/lib/security'
import { productSchema } from '@/lib/stage2-validations'

const includeShape = {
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
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await context.params
  const product = await prisma.product.findUnique({ where: { id }, include: includeShape })
  if (!product) return NextResponse.json({ error: 'Product not found' }, { status: 404 })

  if (!product.visible && product.companyId !== user.companyId && !isPlatformAdmin(user)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  return NextResponse.json({
    ...product,
    minOrderQty: Number(product.minOrderQty),
    priceExpired: product.validUntil.getTime() < Date.now(),
    priceTiers: [...product.priceTiers]
      .sort((a, b) => Number(a.minQty) - Number(b.minQty))
      .map((t) => ({
        ...t,
        minQty: Number(t.minQty),
        unitPrice: Number(t.unitPrice),
        deliveryFee: t.deliveryFee != null ? Number(t.deliveryFee) : null,
      })),
  })
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  return withAuth(req, async (user, req) => {
    try {
      const { id } = await context.params
      const existing = await prisma.product.findUnique({ where: { id }, include: { priceTiers: true } })
      if (!existing) return NextResponse.json({ error: 'Product not found' }, { status: 404 })
      if (existing.companyId !== user.companyId && !isPlatformAdmin(user)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      }

      const body = await req.json()

      // Quick visibility toggle (Hide / Show)
      if (typeof body.visible === 'boolean' && Object.keys(body).length === 1) {
        const updated = await prisma.product.update({
          where: { id },
          data: { visible: body.visible },
          include: includeShape,
        })
        await logActivity({
          companyId: existing.companyId,
          userId: user.id,
          action: body.visible ? 'PRODUCT_SHOWN' : 'PRODUCT_HIDDEN',
          entity: 'Product',
          entityId: id,
          oldValue: String(existing.visible),
          newValue: String(body.visible),
          channel: 'WEBSITE',
          ipAddress: getClientIP(req),
        })
        return NextResponse.json(updated)
      }

      const data = productSchema.parse(body)
      const validUntilDate = new Date(data.validUntil)
      if (Number.isNaN(validUntilDate.getTime())) {
        return NextResponse.json({ error: 'Invalid price validity date' }, { status: 400 })
      }

      if (data.itemCode && data.itemCode !== existing.itemCode) {
        const dup = await prisma.product.findFirst({
          where: { companyId: existing.companyId, itemCode: data.itemCode, id: { not: id } },
          select: { id: true },
        })
        if (dup) {
          return NextResponse.json({ error: 'Item code already exists in your catalog.' }, { status: 409 })
        }
      }

      const oldTiersSummary = existing.priceTiers
        .map((t) => `${Number(t.minQty)}+:${Number(t.unitPrice)}`)
        .join(', ')

      const updated = await prisma.$transaction(async (tx) => {
        await tx.productPriceTier.deleteMany({ where: { productId: id } })
        await tx.productImage.deleteMany({ where: { productId: id } })
        return tx.product.update({
          where: { id },
          data: {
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
          include: includeShape,
        })
      })

      const newTiersSummary = data.priceTiers.map((t) => `${t.minQty}+:${t.unitPrice}`).join(', ')

      await logActivity({
        companyId: existing.companyId,
        userId: user.id,
        action: oldTiersSummary !== newTiersSummary ? 'PRODUCT_PRICE_CHANGED' : 'PRODUCT_UPDATED',
        entity: 'Product',
        entityId: id,
        oldValue: oldTiersSummary,
        newValue: newTiersSummary,
        channel: 'WEBSITE',
        ipAddress: getClientIP(req),
      })

      return NextResponse.json(updated)
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json(
          { error: error.issues[0]?.message || 'Validation error', details: error.flatten().fieldErrors },
          { status: 400 }
        )
      }
      console.error('Update product error:', error)
      return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
    }
  })
}

// POST /api/products/[id] - copy listing as a new hidden draft
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  return withAuth(req, async (user, req) => {
    const { id } = await context.params
    const src = await prisma.product.findUnique({ where: { id }, include: includeShape })
    if (!src) return NextResponse.json({ error: 'Product not found' }, { status: 404 })
    if (src.companyId !== user.companyId && !isPlatformAdmin(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const copied = await prisma.product.create({
      data: {
        companyId: src.companyId,
        categoryId: src.categoryId,
        unitId: src.unitId,
        name: `${src.name} (Copy)`.slice(0, 150),
        itemCode: null,
        description: src.description,
        specification: src.specification,
        currency: src.currency,
        vatType: src.vatType,
        minOrderQty: src.minOrderQty,
        stock: src.stock,
        leadTimeDays: src.leadTimeDays,
        validUntil: src.validUntil,
        visible: false,
        priceTiers: {
          create: src.priceTiers.map((t) => ({
            minQty: t.minQty,
            unitPrice: t.unitPrice,
            deliveryType: t.deliveryType,
            deliveryFee: t.deliveryFee,
          })),
        },
        images: {
          create: src.images.map((img) => ({ file: img.file, position: img.position })),
        },
      },
      include: includeShape,
    })

    await logActivity({
      companyId: src.companyId,
      userId: user.id,
      action: 'PRODUCT_COPIED',
      entity: 'Product',
      entityId: copied.id,
      oldValue: src.id,
      newValue: copied.name,
      channel: 'WEBSITE',
      ipAddress: getClientIP(req),
    })

    return NextResponse.json(copied, { status: 201 })
  })
}
