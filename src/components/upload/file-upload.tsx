"use client"

import { useState, useId } from 'react'
import { Upload, AlertCircle, CheckCircle } from 'lucide-react'

type UploadFolder = 'documents' | 'images' | 'general' | 'licences' | 'logos' | 'signatures' | 'stamps'

interface FileUploadProps {
  accept?: string
  maxSizeMB?: number
  onUpload?: (result: { url: string; filename: string; originalName: string; size: number; type: string }) => void
  multiple?: boolean
  imageOnly?: boolean
  folder?: UploadFolder
  inviteToken?: string
}

interface UploadFile {
  file: File
  status: 'pending' | 'uploading' | 'success' | 'error'
  progress: number
  url?: string
  error?: string
}

export function FileUpload({
  accept,
  maxSizeMB = 5,
  onUpload,
  multiple = false,
  imageOnly = false,
  folder,
  inviteToken,
}: FileUploadProps) {
  const inputId = useId()
  const [files, setFiles] = useState<UploadFile[]>([])
  const [isDragging, setIsDragging] = useState(false)

  const maxSize = maxSizeMB * 1024 * 1024
  const allowedTypes = imageOnly
    ? ['image/jpeg', 'image/png']
    : ['application/pdf', 'image/jpeg', 'image/png']

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(false)
  }

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(false)
    const droppedFiles = Array.from(e.dataTransfer.files || [])
    await processFiles(droppedFiles)
  }

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || [])
    await processFiles(selectedFiles)
    e.target.value = ''
  }

  const processFiles = async (fileList: File[]) => {
    const newFiles: UploadFile[] = []

    for (const file of fileList) {
      // Validate size
      if (file.size > maxSize) {
        newFiles.push({
          file,
          status: 'error',
          progress: 0,
          error: `File too large (max ${maxSizeMB} MB)`,
        })
        continue
      }

      // Validate type
      if (!allowedTypes.includes(file.type)) {
        newFiles.push({
          file,
          status: 'error',
          progress: 0,
          error: `Invalid type: ${file.type}`,
        })
        continue
      }

      newFiles.push({ file, status: 'pending', progress: 0 })
    }

    setFiles((prev) => [...prev, ...newFiles])

    for (const uploadFile of newFiles) {
      if (uploadFile.status === 'pending') {
        await uploadFileToServer(uploadFile)
      }
    }
  }

  const uploadFileToServer = async (uploadFile: UploadFile) => {
    setFiles((prev) =>
      prev.map((f) => (f.file === uploadFile.file ? { ...f, status: 'uploading', progress: 10 } : f))
    )

    try {
      const formData = new FormData()
      formData.append('file', uploadFile.file)
      formData.append('type', imageOnly ? 'image' : 'document')
      formData.append('folder', folder ?? (imageOnly ? 'images' : 'documents'))
      if (inviteToken) formData.append('inviteToken', inviteToken)

      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      })

      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.error || 'Upload failed')
      }

      const result = await res.json()

      setFiles((prev) =>
        prev.map((f) =>
          f.file === uploadFile.file
            ? { ...f, status: 'success', progress: 100, url: result.url }
            : f
        )
      )

      onUpload?.(result)
    } catch (error) {
      setFiles((prev) =>
        prev.map((f) =>
          f.file === uploadFile.file
            ? { ...f, status: 'error', error: (error as Error).message }
            : f
        )
      )
    }
  }

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index))
  }

  const retryFile = (index: number) => {
    const targetFile = files[index]
    if (!targetFile) return
    setFiles((prev) =>
      prev.map((f, i) =>
        i === index ? { ...f, status: 'uploading', progress: 0, error: undefined } : f
      )
    )
    uploadFileToServer(targetFile)
  }

  const hasErrors = files.some((f) => f.status === 'error')
  const hasPending = files.some((f) => f.status === 'pending' || f.status === 'uploading')
  const successFiles = files.filter((f) => f.status === 'success')

  return (
    <div className="space-y-3">
      <div
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`rounded-xl border-2 border-dashed p-8 text-center transition-all duration-200 ${
          isDragging
            ? 'border-primary bg-primary/5'
            : 'border-input hover:border-primary hover:bg-muted'
        }`}
      >
        <input
          type="file"
          id={inputId}
          multiple={multiple}
          accept={accept || allowedTypes.join(',')}
          onChange={handleFileSelect}
          className="sr-only"
        />
        <label htmlFor={inputId} className="flex flex-col items-center gap-3 cursor-pointer">
          <Upload className={`h-8 w-8 ${
            isDragging ? 'text-primary' : 'text-muted-foreground'
          }`} />
          <p className={isDragging ? 'text-primary font-medium' : 'text-muted-foreground'}>
            {isDragging ? 'Drop files here' : 'Click to upload'}
          </p>
          <p className="text-xs text-muted-foreground">
            {imageOnly ? 'JPG, PNG (max 2 MB)' : 'PDF, JPG, PNG (max 5 MB)'}
          </p>
        </label>
      </div>

      {files.length > 0 && (
        <div className="space-y-2 max-h-48 overflow-y-auto">
          {files.map((f, i) => (
            <div
              key={i}
              className={`flex items-center justify-between gap-3 px-3 py-2 rounded-lg border ${
                f.status === 'success'
                  ? 'border-green-200 bg-green-50'
                  : f.status === 'error'
                    ? 'border-red-200 bg-red-50'
                    : 'border-muted bg-muted'
              }`}
            >
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <span className="text-gray-500">
                  {f.status === 'success' ? '📄' : '⏳'}
                </span>
                <span className="text-sm truncate" title={f.file.name}>
                  {f.file.name}
                </span>
                <span className="text-xs text-muted-foreground ml-2">
                  {(f.file.size / 1024).toFixed(1)} KB
                </span>
              </div>

              {f.status === 'error' ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-red-600">{f.error}</span>
                  <button
                    onClick={() => retryFile(i)}
                    className="text-xs text-primary hover:underline p-1"
                  >
                    Retry
                  </button>
                  <button
                    onClick={() => removeFile(i)}
                    className="text-xs text-muted-foreground hover:text-destructive p-1"
                  >
                    Remove
                  </button>
                </div>
              ) : f.status === 'success' ? (
                <div className="flex items-center gap-2">
                  <CheckCircle className="h-4 w-4 text-green-500" />
                  <button
                    onClick={() => removeFile(i)}
                    className="text-xs text-muted-foreground hover:text-destructive p-1"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <div className="w-24">
                  <div className="w-full bg-gray-200 rounded-full h-1.5">
                    <div
                      className="bg-primary h-1.5 rounded-full transition-all"
                      style={{ width: `${f.progress}%` }}
                    ></div>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {hasErrors && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3">
          <AlertCircle className="h-4 w-4 text-red-600 mr-2" />
          <span className="text-sm text-red-700">Some files failed to upload</span>
        </div>
      )}

      {successFiles.length > 0 && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3">
          <CheckCircle className="h-4 w-4 text-green-600 mr-2" />
          <span className="text-sm text-green-700">
            {successFiles.length} file(s) uploaded successfully
          </span>
        </div>
      )}
    </div>
  )
}
