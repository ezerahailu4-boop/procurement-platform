import crypto from 'crypto'
import { prisma } from '@/lib/prisma'
import { readFile } from 'fs/promises'
import { existsSync } from 'fs'
import { resolve, sep } from 'path'
import { isLicenceExpired } from '@/lib/stage2-rules'
import { notifyCompanyUsers } from '@/lib/notifications'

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

/** Find eligible active suppliers in a category (excluding expired trade licences). */
export async function findEligibleSuppliers(categoryId: string) {
  const all = await prisma.company.findMany({
    where: {
      type: 'SUPPLIER',
      status: 'ACTIVE',
      supplierProfile: { isNot: null },
    },
    include: { supplierProfile: { select: { categories: true } } },
  })
  const now = new Date()
  return all.filter((c) => {
    if (isLicenceExpired(c.tradeLicenceExpiry, now)) return false
    const cats = (c.supplierProfile?.categories || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    return cats.includes(categoryId)
  })
}

/**
 * Exact-time lazy RFQ closer: immediately transitions any OPEN RFQ whose deadline
 * has passed to EVALUATING (has submitted quotes) or NO_QUOTES, and notifies
 * Purchaser (createdBy), Selectors, and Signers — atomically guarded so concurrent
 * requests never send duplicate notifications.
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
    take: 50,
  })

  let transitioned = 0
  for (const rfq of overdue) {
    const count = await prisma.quotation.count({
      where: { rfqId: rfq.id, round: rfq.round, status: 'SUBMITTED' },
    })
    const nextStatus = count > 0 ? 'EVALUATING' : 'NO_QUOTES'
    // Atomic compare-and-swap on status === 'OPEN' prevents duplicate notifications
    const res = await prisma.rfq.updateMany({
      where: { id: rfq.id, status: 'OPEN' },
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
