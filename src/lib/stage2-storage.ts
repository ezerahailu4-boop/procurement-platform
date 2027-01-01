import crypto from 'crypto'
import { prisma } from '@/lib/prisma'
import { readFile } from 'fs/promises'
import { existsSync } from 'fs'
import { resolve, sep } from 'path'
import { isLicenceExpired } from '@/lib/stage2-rules'
import { notifyCompanyAdmins, notifyCompanyUsers } from '@/lib/notifications'

const UPLOAD_DIR = resolve(process.cwd(), 'public', 'uploads')

/**
 * Load raw bytes of an uploaded file from PostgreSQL (or legacy local disk fallback).
 * Works for /api/files/{folder}/{filename} and /uploads/{folder}/{filename}.
 */
export async function loadStoredFileBytes(
  fileUrl: string | null | undefined
): Promise<{ data: Buffer; mimeType: string; filename: string } | null> {
  if (!fileUrl) return null
  const clean = fileUrl.split('?')[0]
  const match = clean.match(/^\/(?:api\/files|uploads)\/([a-z0-9_-]+)\/([^/]+)$/i)
  if (!match) return null
  const [, folder, filename] = match

  const row = await prisma.uploadedFile.findUnique({
    where: { filename },
    select: { folder: true, mimeType: true, data: true },
  })
  if (row && row.folder === folder) {
    return { data: Buffer.from(row.data), mimeType: row.mimeType, filename }
  }

  const diskPath = resolve(UPLOAD_DIR, folder, filename)
  if (diskPath.startsWith(UPLOAD_DIR + sep) && existsSync(diskPath)) {
    const data = await readFile(diskPath)
    const mimeType = filename.toLowerCase().endsWith('.png')
      ? 'image/png'
      : filename.toLowerCase().endsWith('.pdf')
        ? 'application/pdf'
        : 'image/jpeg'
    return { data, mimeType, filename }
  }

  return null
}

/**
 * Copy a stored signature/stamp image into a snapshot file so future profile updates
 * never alter previously signed RFQs or quotations.
 */
export async function snapshotStoredImage(
  sourceUrl: string | null | undefined,
  folder: 'signatures' | 'stamps'
): Promise<string | null> {
  if (!sourceUrl) return null
  const loaded = await loadStoredFileBytes(sourceUrl)
  if (!loaded) return sourceUrl

  const ext = loaded.mimeType === 'image/png' ? '.png' : '.jpg'
  const filename = `snap_${Date.now()}_${crypto.randomBytes(10).toString('hex')}${ext}`

  await prisma.uploadedFile.create({
    data: {
      folder,
      filename,
      originalName: filename,
      mimeType: loaded.mimeType,
      size: loaded.data.length,
      data: loaded.data,
    },
  })

  return `/api/files/${folder}/${filename}`
}

/** Read current platform VAT rate (defaults to 15%). */
export async function getPlatformVatRate(): Promise<number> {
  const row = await prisma.platformSetting.findUnique({ where: { key: 'vat_rate' } })
  const parsed = row ? parseFloat(row.value) : 15
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 15
}

/** Generate next unique RFQ number (e.g., RFQ-2026-0001). */
export async function nextRfqNumber(): Promise<string> {
  const year = new Date().getFullYear()
  const count = await prisma.rfq.count()
  for (let offset = 1; offset <= 20; offset++) {
    const candidate = `RFQ-${year}-${String(count + offset).padStart(4, '0')}`
    const exists = await prisma.rfq.findUnique({ where: { number: candidate }, select: { id: true } })
    if (!exists) return candidate
  }
  return `RFQ-${year}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`
}

/** Atomically allocate the next quotation number per supplier + prefix (e.g., PI-0001). */
export async function nextQuotationNumber(companyId: string, prefix: string): Promise<string> {
  const row = await prisma.supplierSequence.upsert({
    where: { companyId_prefix: { companyId, prefix } },
    create: { companyId, prefix, lastNumber: 1 },
    update: { lastNumber: { increment: 1 } },
  })
  return `${prefix}-${String(row.lastNumber).padStart(4, '0')}`
}

/**
 * Find eligible active suppliers in a category (excluding expired trade licences).
 * Note: Posted products are NOT required — any active supplier whose storefront
 * profile includes the category can participate in RFQs.
 */
export async function findEligibleSuppliers(categoryId: string) {
  const { eligible } = await diagnoseCategorySuppliers(categoryId)
  return eligible
}

/**
 * Return eligible active suppliers in a category PLUS counts explaining why
 * any other suppliers tagged with that category were skipped.
 */
export async function diagnoseCategorySuppliers(categoryId: string) {
  const all = await prisma.company.findMany({
    where: {
      type: 'SUPPLIER',
      supplierProfile: { isNot: null },
    },
    include: { supplierProfile: { select: { categories: true } } },
  })
  const now = new Date()
  const matched = all.filter((c) => {
    const cats = (c.supplierProfile?.categories || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    return cats.includes(categoryId)
  })

  const eligible = []
  let expiredCount = 0
  let suspendedCount = 0
  let pendingOrRejectedCount = 0

  for (const c of matched) {
    if (c.status === 'SUSPENDED') {
      suspendedCount++
      continue
    }
    if (c.status !== 'ACTIVE') {
      pendingOrRejectedCount++
      continue
    }
    if (isLicenceExpired(c.tradeLicenceExpiry, now)) {
      expiredCount++
      continue
    }
    eligible.push(c)
  }

  return { eligible, expiredCount, suspendedCount, pendingOrRejectedCount }
}

/**
 * Enroll an active supplier (with valid licence, with OR without posted products)
 * into all currently OPEN, non-expired RFQs matching their storefront categories.
 * Notifies the supplier's admins for newly matched RFQs only.
 */
export async function enrollSupplierInOpenRfqs(
  supplierCompanyId: string,
  categoryIds: string[]
): Promise<number> {
  const cleanCats = Array.from(new Set(categoryIds.map((c) => c.trim()).filter(Boolean)))
  if (cleanCats.length === 0) return 0

  const company = await prisma.company.findUnique({
    where: { id: supplierCompanyId },
    select: { id: true, type: true, status: true, tradeLicenceExpiry: true },
  })
  if (!company || company.type !== 'SUPPLIER' || company.status !== 'ACTIVE') return 0
  const now = new Date()
  if (isLicenceExpired(company.tradeLicenceExpiry, now)) return 0

  const openRfqs = await prisma.rfq.findMany({
    where: {
      status: 'OPEN',
      deadline: { gt: now },
      categoryId: { in: cleanCats },
    },
    select: { id: true, number: true, title: true, round: true, deadline: true },
  })

  let enrolled = 0
  for (const rfq of openRfqs) {
    const existing = await prisma.rfqRecipient.findUnique({
      where: {
        rfqId_supplierId_round: {
          rfqId: rfq.id,
          supplierId: supplierCompanyId,
          round: rfq.round,
        },
      },
      select: { id: true },
    })
    if (existing) continue

    await prisma.rfqRecipient.create({
      data: {
        rfqId: rfq.id,
        supplierId: supplierCompanyId,
        round: rfq.round,
        notifiedAt: now,
      },
    })
    enrolled++

    await notifyCompanyAdmins({
      companyId: supplierCompanyId,
      type: 'SYSTEM',
      title: 'New Open RFQ Available',
      message: `${rfq.number} (${rfq.title}) is open for sealed quotation until ${rfq.deadline.toISOString().slice(0, 16).replace('T', ' ')} UTC.`,
    }).catch((err) => console.error('Failed to notify newly enrolled supplier:', err))
  }

  return enrolled
}

/**
 * Background RFQ closer (run by scheduled cron): transitions any OPEN RFQ whose
 * deadline has passed to EVALUATING (has submitted quotes) or NO_QUOTES, and
 * notifies Purchaser (createdBy), Selectors, and Signers — atomically guarded
 * so concurrent cron runs never send duplicate notifications.
 */
export async function closeOverdueRfqs(rfqId?: string): Promise<number> {
  const now = new Date()
  const overdue = await prisma.rfq.findMany({
    where: {
      status: 'OPEN',
      deadline: { lte: now },
      ...(rfqId ? { id: rfqId } : {}),
    },
    select: {
      id: true,
      number: true,
      title: true,
      companyId: true,
      createdBy: true,
      round: true,
    },
    orderBy: { deadline: 'asc' },
    take: 50,
  })

  let transitioned = 0
  for (const rfq of overdue) {
    const count = await prisma.quotation.count({
      where: { rfqId: rfq.id, round: rfq.round, status: 'SUBMITTED' },
    })
    const nextStatus = count > 0 ? 'EVALUATING' : 'NO_QUOTES'
    // Atomic compare-and-swap on status === 'OPEN' and deadline <= now prevents duplicate
    // notifications and avoids closing an RFQ whose deadline was just extended.
    const res = await prisma.rfq.updateMany({
      where: { id: rfq.id, status: 'OPEN', deadline: { lte: now } },
      data: { status: nextStatus },
    })
    if (res.count === 0) continue

    transitioned++
    await notifyCompanyUsers({
      companyId: rfq.companyId,
      roles: ['SELECTOR', 'SIGNER'],
      userIds: [rfq.createdBy],
      type: 'SYSTEM',
      title: 'RFQ Deadline Passed',
      message: `${rfq.number} (${rfq.title}) closed with ${count} submitted quotation(s).`,
    }).catch((err) => console.error('Failed to notify overdue RFQ:', err))
  }
  return transitioned
}
