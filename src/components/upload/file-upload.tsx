"use client"

import { useState, useId } from 'react'
import { Upload, AlertCircle, CheckCircle2, FileText, Loader2 } from 'lucide-react'

type UploadFolder = 'documents' | 'images' | 'general' | 'licences' | 'logos' | 'signatures' | 'stamps' | 'products' | 'rfqs' | 'payments' | 'disputes'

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
      if (file.size > maxSize) {
        newFiles.push({
          file,
          status: 'error',
          progress: 0,
          error: `File too large (max ${maxSizeMB} MB)`,
        })
        continue
      }

      if (!allowedTypes.includes(file.type)) {
        newFiles.push({
          file,
          status: 'error',
          progress: 0,
          error: `Invalid type: ${file.type || 'unknown'}`,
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
      prev.map((f) => (f.file === uploadFile.file ? { ...f, status: 'uploading', progress: 35 } : f))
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
        let message = 'Upload failed. Please try again.'
        if (res.status === 413) {
          message = 'File is too large for upload (keep under 4 MB).'
        } else {
          const text = await res.text()
          try {
            const parsed = JSON.parse(text)
            if (parsed?.error) message = parsed.error
          } catch {
            // Non-JSON error response
          }
        }
        throw new Error(message)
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
        i === index ? { ...f, status: 'uploading', progress: 20, error: undefined } : f
      )
    )
    uploadFileToServer(targetFile)
  }

  const hasErrors = files.some((f) => f.status === 'error')
  const successFiles = files.filter((f) => f.status === 'success')

  return (
    <div className="space-y-3">
      <div
        onDragEnter={handleDragEnter}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`rounded-xl border-2 border-dashed p-6 text-center transition-all duration-150 ${
          isDragging
            ? 'border-primary bg-primary/8'
            : 'border-input bg-muted/20 hover:border-primary/60 hover:bg-muted/40'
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
        <label htmlFor={inputId} className="flex flex-col items-center gap-2 cursor-pointer">
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
              isDragging ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground'
            }`}
          >
            <Upload className="h-5 w-5" />
          </div>
          <p className={`text-sm font-medium ${isDragging ? 'text-primary' : 'text-foreground'}`}>
            {isDragging ? 'Drop files here' : 'Click to upload or drag and drop'}
          </p>
          <p className="text-xs text-muted-foreground">
            {imageOnly ? `JPG, PNG (max ${maxSizeMB} MB)` : `PDF, JPG, PNG (max ${maxSizeMB} MB)`}
          </p>
        </label>
      </div>

      {files.length > 0 && (
        <div className="space-y-2 max-h-48 overflow-y-auto">
          {files.map((f, i) => (
            <div
              key={`${f.file.name}-${i}`}
              className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3 px-3.5 py-2.5 rounded-xl border ${
                f.status === 'success'
                  ? 'border-success/30 bg-success/10'
                  : f.status === 'error'
                    ? 'border-destructive/30 bg-destructive/10'
                    : 'border-border bg-muted/40'
              }`}
            >
              <div className="flex items-center gap-2.5 flex-1 min-w-0">
                {f.status === 'success' ? (
                  <FileText className="h-4 w-4 text-success shrink-0" />
                ) : f.status === 'error' ? (
                  <AlertCircle className="h-4 w-4 text-destructive shrink-0" />
                ) : (
                  <Loader2 className="h-4 w-4 text-primary animate-spin shrink-0" />
                )}
                <span className="text-sm font-medium truncate" title={f.file.name}>
                  {f.file.name}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums shrink-0">
                  {(f.file.size / 1024).toFixed(1)} KB
                </span>
              </div>

              {f.status === 'error' ? (
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-destructive max-w-[160px] truncate" title={f.error}>
                    {f.error}
                  </span>
                  <button
                    type="button"
                    onClick={() => retryFile(i)}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Retry
                  </button>
                  <button
                    type="button"
                    onClick={() => removeFile(i)}
                    className="text-xs font-medium text-muted-foreground hover:text-destructive"
                  >
                    Remove
                  </button>
                </div>
              ) : f.status === 'success' ? (
                <div className="flex items-center gap-2 shrink-0">
                  <span className="t-success-check text-success" aria-hidden="true">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 13l4 4L19 7" />
                    </svg>
                  </span>
                  <button
                    type="button"
                    onClick={() => removeFile(i)}
                    className="text-xs font-medium text-muted-foreground hover:text-destructive"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <div className="w-20 shrink-0">
                  <div className="w-full bg-muted rounded-full h-1.5 overflow-hidden">
                    <div
                      className="bg-primary h-1.5 rounded-full transition-all"
                      style={{ width: `${f.progress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {hasErrors && (
        <div className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>Some files failed to upload. Please check the errors above.</span>
        </div>
      )}

      {successFiles.length > 0 && !hasErrors && (
        <div className="flex items-center gap-2 rounded-xl border border-success/30 bg-success/10 px-3.5 py-2.5 text-xs font-medium text-success">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successFiles.length} file(s) uploaded successfully.</span>
        </div>
      )}
    </div>
  )
}
