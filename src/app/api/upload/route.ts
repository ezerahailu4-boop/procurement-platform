import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/auth'
import { getClientIP } from '@/lib/security'
import { prisma } from '@/lib/prisma'

const MAX_FILE_SIZE = 5 * 1024 * 1024 // 5 MB (Vercel request cap is ~4.5 MB)
const MAX_IMAGE_SIZE = 2 * 1024 * 1024 // 2 MB
const UNAUTH_RATE_LIMIT = 15
const UNAUTH_RATE_WINDOW_MS = 15 * 60 * 1000 // 15 minutes
const unauthUploadHits = new Map<string, number[]>()

function checkUnauthUploadRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now()
  const recent = (unauthUploadHits.get(ip) || []).filter((ts) => now - ts < UNAUTH_RATE_WINDOW_MS)
  if (recent.length >= UNAUTH_RATE_LIMIT) {
    const oldest = recent[0]
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((UNAUTH_RATE_WINDOW_MS - (now - oldest)) / 1000)) }
  }
  recent.push(now)
  unauthUploadHits.set(ip, recent)
  return { allowed: true, retryAfterSec: 0 }
}

const ALLOWED_FOLDERS = new Set([
  'documents',
  'images',
  'general',
  'licences',
  'logos',
  'signatures',
  'stamps',
  'products',
  'rfqs',
  'payments',
  'disputes',
])

const PRIVATE_DOC_FOLDERS = new Set(['licences', 'documents'])
const ALLOWED_DOCUMENT_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png'])
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png'])

const EXT_BY_MIME: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
}

function detectMimeFromBytes(buf: Buffer): string | null {
  if (buf.length >= 4 && buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) {
    return 'application/pdf'
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg'
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png'
  }
  return null
}

/**
 * Persistent private file upload endpoint backed by PostgreSQL (`uploaded_files`).
 * Works identically in local development and Vercel serverless (no read-only disk errors).
 * All files are served through the authenticated & audit-logged `/api/files/[...path]` endpoint.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const formData = await req.formData()
    const file = formData.get('file') as File | null
    const type = formData.get('type') === 'image' ? 'image' : 'document'
    const requestedFolder = String(formData.get('folder') || 'general')
    const inviteToken = String(formData.get('inviteToken') || '')

    if (!ALLOWED_FOLDERS.has(requestedFolder)) {
      return NextResponse.json({ error: 'Invalid upload folder' }, { status: 400 })
    }

    // Permit unauthenticated uploads only for registration docs (licences/documents)
    // or signer signatures when backed by a valid invite token — strictly rate-limited per IP.
    if (requestedFolder === 'signatures' && inviteToken) {
      const rl = checkUnauthUploadRateLimit(getClientIP(req) || 'unknown')
      if (!rl.allowed) {
        return NextResponse.json(
          { error: 'Too many upload attempts. Please try again later.' },
          { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
        )
      }
      const invited = await prisma.user.findFirst({
        where: { inviteToken, inviteExpires: { gt: new Date() }, status: 'INVITED' },
        select: { id: true },
      })
      if (!invited) {
        return NextResponse.json({ error: 'Invalid or expired invite token' }, { status: 401 })
      }
    } else if (!PRIVATE_DOC_FOLDERS.has(requestedFolder)) {
      const user = await getSessionUser()
      if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
      }
    } else {
      const user = await getSessionUser()
      if (!user) {
        const rl = checkUnauthUploadRateLimit(getClientIP(req) || 'unknown')
        if (!rl.allowed) {
          return NextResponse.json(
            { error: 'Too many upload attempts. Please try again later.' },
            { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
          )
        }
      }
    }

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }

    const isImage =
      type === 'image' || requestedFolder === 'signatures' || requestedFolder === 'stamps'
    const maxSize = isImage ? MAX_IMAGE_SIZE : MAX_FILE_SIZE
    const allowedTypes = isImage ? ALLOWED_IMAGE_TYPES : ALLOWED_DOCUMENT_TYPES

    if (file.size === 0 || file.size > maxSize) {
      return NextResponse.json(
        { error: `File too large or empty. Max size is ${maxSize / (1024 * 1024)} MB` },
        { status: 400 }
      )
    }

    if (file.type && !allowedTypes.has(file.type)) {
      return NextResponse.json(
        { error: `Invalid file type. Allowed: PDF, JPG, PNG` },
        { status: 400 }
      )
    }

    const bufferData = Buffer.from(await file.arrayBuffer())
    const detectedMime = detectMimeFromBytes(bufferData)
    if (!detectedMime || !allowedTypes.has(detectedMime)) {
      return NextResponse.json(
        { error: 'File content does not match an allowed file type' },
        { status: 400 }
      )
    }

    const ext = EXT_BY_MIME[detectedMime]
    const filename = `${Date.now()}_${crypto.randomBytes(12).toString('hex')}${ext}`
    const safeOriginalName = file.name.replace(/[^\w.\- ]+/g, '_').slice(0, 180) || `file${ext}`

    await prisma.uploadedFile.create({
      data: {
        folder: requestedFolder,
        filename,
        originalName: safeOriginalName,
        mimeType: detectedMime,
        size: bufferData.length,
        data: bufferData,
      },
    })

    const url = `/api/files/${requestedFolder}/${filename}`

    return NextResponse.json({
      success: true,
      url,
      filename,
      originalName: safeOriginalName,
      size: bufferData.length,
      type: detectedMime,
    })
  } catch (error) {
    console.error('Upload error:', error)
    return NextResponse.json({ error: 'Upload failed. Please try again.' }, { status: 500 })
  }
}
