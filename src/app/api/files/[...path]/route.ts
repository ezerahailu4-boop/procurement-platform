import { NextRequest, NextResponse } from 'next/server'
import { readFile } from 'fs/promises'
import { existsSync } from 'fs'
import { resolve, sep, extname } from 'path'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { logActivity, getClientIP } from '@/lib/security'

const UPLOAD_DIR = resolve(process.cwd(), 'public', 'uploads')
const NON_DOWNLOADABLE_FOLDERS = new Set(['signatures', 'stamps'])

const CONTENT_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
}

/**
 * Private authenticated file viewer for company documents.
 * - Requires active session (company member or platform admin).
 * - Signature & stamp images are NEVER directly downloadable on their own.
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

    const folder = segments[0]
    if (NON_DOWNLOADABLE_FOLDERS.has(folder)) {
      return NextResponse.json(
        { error: 'Signature and stamp images cannot be downloaded directly.' },
        { status: 403 }
      )
    }

    const target = resolve(UPLOAD_DIR, ...segments)
    if (!target.startsWith(UPLOAD_DIR + sep) || !existsSync(target)) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 })
    }

    const data = await readFile(target)
    const ext = extname(target).toLowerCase()
    const contentType = CONTENT_TYPES[ext] || 'application/octet-stream'

    // Log every company document download/view
    if (isPlatformAdmin(user) || folder === 'licences' || folder === 'documents') {
      await logActivity({
        companyId: user.companyId,
        userId: user.id,
        action: 'DOCUMENT_DOWNLOADED',
        entity: 'Document',
        entityId: segments.join('/'),
        channel: 'WEBSITE',
        ipAddress: getClientIP(req),
      })
    }

    return new NextResponse(new Uint8Array(data), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `inline; filename="${segments[segments.length - 1]}"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    console.error('Private file read error:', error)
    return NextResponse.json({ error: 'Unable to load file' }, { status: 500 })
  }
}
