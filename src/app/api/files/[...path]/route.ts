import { NextRequest, NextResponse } from 'next/server'
import { readFile } from 'fs/promises'
import { existsSync } from 'fs'
import { resolve, sep, extname } from 'path'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { logActivity, getClientIP } from '@/lib/security'
import { prisma } from '@/lib/prisma'

const UPLOAD_DIR = resolve(process.cwd(), 'public', 'uploads')
const NON_DOWNLOADABLE_FOLDERS = new Set(['signatures', 'stamps'])

const CONTENT_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
}

/**
 * Private authenticated file viewer for company documents & assets.
 * - Requires active session (company member or platform admin).
 * - Signature & stamp images are NEVER directly downloadable on their own.
 * - Reads from PostgreSQL (`uploaded_files`), with local disk fallback for legacy dev files.
 * - Logs every document view/download in activity_logs.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { path: segments } = await context.params
    if (!segments || segments.length < 2) {
      return NextResponse.json({ error: 'Invalid file path' }, { status: 400 })
    }

    const [folder, filename] = segments
    if (!folder || !filename || filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
      return NextResponse.json({ error: 'Invalid file path' }, { status: 400 })
    }

    if (NON_DOWNLOADABLE_FOLDERS.has(folder)) {
      return NextResponse.json(
        { error: 'Signature and stamp images cannot be downloaded directly.' },
        { status: 403 }
      )
    }

    // Rule 1: Strict tenant authorization on private company docs & RFQ attachments
    const apiUrl = `/api/files/${folder}/${filename}`
    const legacyUrl = `/uploads/${folder}/${filename}`
    const candidateUrls = [apiUrl, legacyUrl]

    if (!isPlatformAdmin(user)) {
      if (folder === 'licences' || folder === 'documents') {
        const owner = await prisma.company.findFirst({
          where: {
            OR: [
              { tradeLicenceUrl: { in: candidateUrls } },
              { otherDocumentsUrl: { in: candidateUrls } },
            ],
          },
          select: { id: true },
        })
        if (!owner || owner.id !== user.companyId) {
          return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        }
      } else if (folder === 'rfqs') {
        const rfq = await prisma.rfq.findFirst({
          where: { attachmentFile: { in: candidateUrls } },
          select: {
            companyId: true,
            recipients: { select: { supplierId: true } },
          },
        })
        const isBuyerOwner = rfq?.companyId === user.companyId
        const isInvitedSupplier = rfq?.recipients.some((r) => r.supplierId === user.companyId)
        if (!rfq || (!isBuyerOwner && !isInvitedSupplier)) {
          return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        }
      } else if (folder === 'payments') {
        const ord = await prisma.order.findFirst({
          where: { paymentAttachmentUrl: { in: candidateUrls } },
          select: { buyerId: true, supplierId: true },
        })
        if (!ord || (ord.buyerId !== user.companyId && ord.supplierId !== user.companyId)) {
          return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        }
      } else if (folder === 'disputes') {
        const dispute = await prisma.dispute.findFirst({
          where: {
            OR: [
              { attachmentUrl: { in: candidateUrls } },
              { messages: { some: { attachmentUrl: { in: candidateUrls } } } },
            ],
          },
          select: { order: { select: { buyerId: true, supplierId: true } } },
        })
        if (
          !dispute ||
          (dispute.order.buyerId !== user.companyId && dispute.order.supplierId !== user.companyId)
        ) {
          return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        }
      }
    }

    // 1. Primary: load persistent file from PostgreSQL
    let body: Buffer | null = null
    let contentType = 'application/octet-stream'

    const record = await prisma.uploadedFile.findUnique({
      where: { filename },
      select: { folder: true, mimeType: true, data: true },
    })

    if (record && record.folder === folder) {
      body = Buffer.from(record.data)
      contentType = record.mimeType
    } else {
      // 2. Fallback: legacy local disk file (dev only)
      const target = resolve(UPLOAD_DIR, ...segments)
      if (target.startsWith(UPLOAD_DIR + sep) && existsSync(target)) {
        body = await readFile(target)
        contentType = CONTENT_TYPES[extname(target).toLowerCase()] || 'application/octet-stream'
      }
    }

    if (!body) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 })
    }

    // Log every company document download/view
    if (isPlatformAdmin(user) || folder === 'licences' || folder === 'documents') {
      await logActivity({
        companyId: user.companyId,
        userId: user.id,
        action: 'DOCUMENT_DOWNLOADED',
        entity: 'Document',
        entityId: `${folder}/${filename}`,
        channel: 'WEBSITE',
        ipAddress: getClientIP(req),
      })
    }

    return new NextResponse(new Uint8Array(body), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `inline; filename="${filename}"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    console.error('Private file read error:', error)
    return NextResponse.json({ error: 'Unable to load file' }, { status: 500 })
  }
}
