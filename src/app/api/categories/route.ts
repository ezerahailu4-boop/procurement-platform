import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { logActivity, getClientIP, withAuth } from '@/lib/security'
import { categorySchema } from '@/lib/validations'

// GET /api/categories - list categories (public read of active; platform admin can include inactive)
export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const { searchParams } = new URL(req.url)
    const includeInactive = searchParams.get('includeInactive') === 'true'

    let showAll = false
    if (includeInactive) {
      const user = await getSessionUser()
      showAll = !!user && isPlatformAdmin(user)
    }

    const categories = await prisma.category.findMany({
      where: showAll ? undefined : { active: true },
      orderBy: { name: 'asc' },
    })
    return NextResponse.json(categories)
  } catch (error) {
    console.error('List categories error:', error)
    return NextResponse.json(
      { error: 'Something went wrong. Try again.' },
      { status: 500 }
    )
  }
}

// POST /api/categories - create category (platform admin only)
export async function POST(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (sessionUser, req) => {
    if (!isPlatformAdmin(sessionUser)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    try {
      const body = await req.json()
      const data = categorySchema.parse(body)

      const existing = await prisma.category.findUnique({
        where: { name: data.name },
      })
      if (existing) {
        return NextResponse.json({ error: 'Category already exists' }, { status: 409 })
      }

      const category = await prisma.category.create({
        data: {
          name: data.name,
          active: data.active,
        },
      })

      await logActivity({
        companyId: sessionUser.companyId,
        userId: sessionUser.id,
        action: 'CATEGORY_CREATED',
        entity: 'Category',
        entityId: category.id,
        newValue: data.name,
        channel: 'WEBSITE',
        ipAddress: getClientIP(req),
      })

      return NextResponse.json(category, { status: 201 })
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json(
          { error: 'Validation error', details: error.flatten().fieldErrors },
          { status: 400 }
        )
      }
      console.error('Create category error:', error)
      return NextResponse.json(
        { error: 'Something went wrong. Try again.' },
        { status: 500 }
      )
    }
  })
}

// PATCH /api/categories - update/deactivate/reactivate category (platform admin only)
export async function PATCH(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (sessionUser, req) => {
    if (!isPlatformAdmin(sessionUser)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    try {
      const { searchParams } = new URL(req.url)
      const id = searchParams.get('id')
      const action = searchParams.get('action')

      if (!id) {
        return NextResponse.json({ error: 'Missing category id' }, { status: 400 })
      }

      const category = await prisma.category.findUnique({ where: { id } })
      if (!category) {
        return NextResponse.json({ error: 'Category not found' }, { status: 404 })
      }

      if (action === 'deactivate') {
        await prisma.category.update({ where: { id }, data: { active: false } })
        await logActivity({
          companyId: sessionUser.companyId,
          userId: sessionUser.id,
          action: 'CATEGORY_DEACTIVATED',
          entity: 'Category',
          entityId: id,
          channel: 'WEBSITE',
          ipAddress: getClientIP(req),
        })
        return NextResponse.json({ message: 'Category deactivated' })
      }

      if (action === 'reactivate') {
        await prisma.category.update({ where: { id }, data: { active: true } })
        await logActivity({
          companyId: sessionUser.companyId,
          userId: sessionUser.id,
          action: 'CATEGORY_REACTIVATED',
          entity: 'Category',
          entityId: id,
          channel: 'WEBSITE',
          ipAddress: getClientIP(req),
        })
        return NextResponse.json({ message: 'Category reactivated' })
      }

      const body = await req.json()
      const parsed = categorySchema.partial().parse(body)
      const updated = await prisma.category.update({
        where: { id },
        data: {
          name: parsed.name ?? category.name,
          active: parsed.active ?? category.active,
        },
      })

      await logActivity({
        companyId: sessionUser.companyId,
        userId: sessionUser.id,
        action: 'CATEGORY_UPDATED',
        entity: 'Category',
        entityId: id,
        channel: 'WEBSITE',
        ipAddress: getClientIP(req),
      })

      return NextResponse.json(updated)
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json(
          { error: 'Validation error', details: error.flatten().fieldErrors },
          { status: 400 }
        )
      }
      console.error('Update category error:', error)
      return NextResponse.json(
        { error: 'Something went wrong. Try again.' },
        { status: 500 }
      )
    }
  })
}

// DELETE /api/categories - never hard delete (soft delete only)
export async function DELETE(): Promise<NextResponse> {
  return NextResponse.json(
    { error: 'Categories cannot be deleted. Use deactivate instead.' },
    { status: 405 }
  )
}
