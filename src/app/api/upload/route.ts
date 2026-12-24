import { NextRequest, NextResponse } from 'next/server'
import { writeFile, mkdir, existsSync } from 'fs'
import { join } from 'path'
import { promisify } from 'util'

const writeFileAsync = promisify(writeFile)
const mkdirAsync = promisify(mkdir)

const UPLOAD_DIR = join(process.cwd(), 'public', 'uploads')
const MAX_FILE_SIZE = 5 * 1024 * 1024 // 5 MB
const MAX_IMAGE_SIZE = 2 * 1024 * 1024 // 2 MB
const ALLOWED_DOCUMENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png']
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png']

export const config = {
  api: {
    bodyParser: false, // disable body parser for multipart/form-data
  },
}

async function buffer(readableNodeStream: ReadableStream<Uint8Array>): Promise<Buffer> {
  const chunks: Uint8Array[] = []
  const reader = readableNodeStream.getReader()
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value!)
  }
  return Buffer.concat(chunks)
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    // Ensure upload directory exists
    if (!existsSync(UPLOAD_DIR)) {
      await mkdirAsync(UPLOAD_DIR, { recursive: true })
    }

    const formData = await req.formData()
    const file = formData.get('file') as File
    const type = (formData.get('type') as string) || 'document' // 'document' | 'image'
    const folder = (formData.get('folder') as string) || 'general'

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }

    // Validate file size
    const maxSize = type === 'image' ? MAX_IMAGE_SIZE : MAX_FILE_SIZE
    const allowedTypes = type === 'image' ? ALLOWED_IMAGE_TYPES : ALLOWED_DOCUMENT_TYPES

    if (file.size > maxSize) {
      return NextResponse.json(
        { error: `File too large. Max size is ${maxSize / (1024 * 1024)} MB` },
        { status: 400 }
      )
    }

    // Validate file type
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json(
        { error: `Invalid file type. Allowed: ${allowedTypes.join(', ')}` },
        { status: 400 }
      )
    }

    // Generate unique filename
    const timestamp = Date.now()
    const randomSuffix = Math.random().toString(36).slice(2, 10)
    const originalName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_')
    const filename = `${timestamp}_${randomSuffix}_${originalName}`

    // Create folder subdirectory
    const uploadFolder = join(UPLOAD_DIR, folder)
    if (!existsSync(uploadFolder)) {
      await mkdirAsync(uploadFolder, { recursive: true })
    }

    const filepath = join(uploadFolder, filename)
    const arrayBuffer = await file.arrayBuffer()
    const bufferData = Buffer.from(arrayBuffer)

    await writeFileAsync(filepath, bufferData)

    const publicUrl = `/uploads/${folder}/${filename}`

    return NextResponse.json({
      success: true,
      url: publicUrl,
      filename,
      originalName: file.name,
      size: file.size,
      type: file.type,
    })
  } catch (error) {
    console.error('Upload error:', error)
    return NextResponse.json(
      { error: 'Upload failed. Try again.' },
      { status: 500 }
    )
  }
}
