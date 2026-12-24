import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { writeFile, mkdir } from 'fs/promises'
import { existsSync } from 'fs'
import { resolve, sep } from 'path'
import { getSessionUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

const UPLOAD_DIR = resolve(process.cwd(), 'public', 'uploads')
const MAX_FILE_SIZE = 5 * 1024 * 1024 // 5 MB
const MAX_IMAGE_SIZE = 2 * 1024 * 1024 // 2 MB

const ALLOWED_FOLDERS = new Set([
  'documents',
  'images',
  'general',
  'licences',
  'logos',
  'signatures',
  'stamps',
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
 * NOTE: Local disk storage is for development only.
 * For persistent production storage on Vercel, swap to private object storage (S3, R2, or Vercel Blob).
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
    // or signer signatures when backed by a valid invite token
    if (requestedFolder === 'signatures' && inviteToken) {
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
    }

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }

    const maxSize = type === 'image' || requestedFolder === 'signatures' || requestedFolder === 'stamps'
      ? MAX_IMAGE_SIZE
      : MAX_FILE_SIZE
    const allowedTypes = type === 'image' || requestedFolder === 'signatures' || requestedFolder === 'stamps'
      ? ALLOWED_IMAGE_TYPES
      : ALLOWED_DOCUMENT_TYPES

    if (file.size === 0 || file.size > maxSize) {
      return NextResponse.json(
        { error: `File too large or empty. Max size is ${maxSize / (1024 * 1024)} MB` },
        { status: 400 }
      )
    }

    if (!allowedTypes.has(file.type)) {
      return NextResponse.json(
        { error: `Invalid file type. Allowed: ${Array.from(allowedTypes).join(', ')}` },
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

    const uploadFolder = resolve(UPLOAD_DIR, requestedFolder)
    if (!uploadFolder.startsWith(UPLOAD_DIR + sep)) {
      return NextResponse.json({ error: 'Invalid upload path' }, { status: 400 })
    }

    if (!existsSync(uploadFolder)) {
      await mkdir(uploadFolder, { recursive: true })
    }

    const filepath = resolve(uploadFolder, filename)
    if (!filepath.startsWith(uploadFolder + sep)) {
      return NextResponse.json({ error: 'Invalid file path' }, { status: 400 })
    }

    await writeFile(filepath, bufferData)

    // Private company documents are served through the logged /api/files endpoint
    const url = PRIVATE_DOC_FOLDERS.has(requestedFolder)
      ? `/api/files/${requestedFolder}/${filename}`
      : `/uploads/${requestedFolder}/${filename}`

    return NextResponse.json({
      success: true,
      url,
      filename,
      originalName: file.name,
      size: file.size,
      type: detectedMime,
    })
  } catch (error) {
    console.error('Upload error:', error)
    return NextResponse.json({ error: 'Upload failed. Try again.' }, { status: 500 })
  }
}
