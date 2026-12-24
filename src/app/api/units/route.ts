import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { logActivity, getClientIP, withAuth } from '@/lib/security'
import { unitSchema } from '@/lib/validations'

// GET /api/units - list units (public read of active; platform admin can include inactive)
export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const { searchParams } = new URL(req.url)
    const includeInactive = searchParams.get('includeInactive') === 'true'

    let showAll = false
    if (includeInactive) {
      const user = await getSessionUser()
      showAll = !!user && isPlatformAdmin(user)
    }

    const units = await prisma.unit.findMany({
      where: showAll ? undefined : { active: true },
      orderBy: { name: 'asc' },
    })
    return NextResponse.json(units)
  } catch (error) {
    console.error('List units error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}

// POST /api/units - create unit (platform admin only)
export async function POST(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (sessionUser, req) => {
    if (!isPlatformAdmin(sessionUser)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    try {
      const body = await req.json()
      const data = unitSchema.parse(body)

      const existing = await prisma.unit.findUnique({ where: { name: data.name } })
      if (existing) {
        return NextResponse.json({ error: 'Unit already exists' }, { status: 409 })
      }

      const unit = await prisma.unit.create({
        data: { name: data.name, active: data.active },
      })

      await logActivity({
        companyId: sessionUser.companyId,
        userId: sessionUser.id,
        action: 'UNIT_CREATED',
        entity: 'Unit',
        entityId: unit.id,
        newValue: data.name,
        channel: 'WEBSITE',
        ipAddress: getClientIP(req),
      })

      return NextResponse.json(unit, { status: 201 })
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json(
          { error: 'Validation error', details: error.flatten().fieldErrors },
          { status: 400 }
        )
      }
      console.error('Create unit error:', error)
      return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
    }
  })
}

// PATCH /api/units - update / deactivate / reactivate unit (platform admin only)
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
        return NextResponse.json({ error: 'Missing unit id' }, { status: 400 })
      }

      const unit = await prisma.unit.findUnique({ where: { id } })
      if (!unit) {
        return NextResponse.json({ error: 'Unit not found' }, { status: 404 })
      }

      if (action === 'deactivate') {
        await prisma.unit.update({ where: { id }, data: { active: false } })
        await logActivity({
          companyId: sessionUser.companyId,
          userId: sessionUser.id,
          action: 'UNIT_DEACTIVATED',
          entity: 'Unit',
          entityId: id,
          oldValue: 'active',
          newValue: 'inactive',
          channel: 'WEBSITE',
          ipAddress: getClientIP(req),
        })
        return NextResponse.json({ message: 'Unit deactivated' })
      }

      if (action === 'reactivate') {
        await prisma.unit.update({ where: { id }, data: { active: true } })
        await logActivity({
          companyId: sessionUser.companyId,
          userId: sessionUser.id,
          action: 'UNIT_REACTIVATED',
          entity: 'Unit',
          entityId: id,
          oldValue: 'inactive',
          newValue: 'active',
          channel: 'WEBSITE',
          ipAddress: getClientIP(req),
        })
        return NextResponse.json({ message: 'Unit reactivated' })
      }

      const body = await req.json()
      const parsed = unitSchema.partial().parse(body)
      const updated = await prisma.unit.update({
        where: { id },
        data: {
          name: parsed.name ?? unit.name,
          active: parsed.active ?? unit.active,
        },
      })

      await logActivity({
        companyId: sessionUser.companyId,
        userId: sessionUser.id,
        action: 'UNIT_UPDATED',
        entity: 'Unit',
        entityId: id,
        oldValue: unit.name,
        newValue: updated.name,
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
      console.error('Update unit error:', error)
      return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
    }
  })
}

// DELETE /api/units - never hard delete (soft delete only)
export async function DELETE(): Promise<NextResponse> {
  return NextResponse.json(
    { error: 'Units cannot be deleted. Use deactivate instead.' },
    { status: 405 }
  )
}
