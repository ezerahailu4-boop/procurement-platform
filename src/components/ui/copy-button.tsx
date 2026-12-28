"use client"

import { useEffect, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { cn } from '@/lib/utils'

interface CopyButtonProps {
  value: string
  label?: string
  copiedLabel?: string
  className?: string
  size?: 'sm' | 'icon'
}

export function CopyButton({
  value,
  label = 'Copy',
  copiedLabel = 'Copied',
  className,
  size = 'sm',
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    }
  }, [])

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      timerRef.current = window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard unavailable in restricted context
    }
  }

  return (
    <button
      type="button"
      onClick={() => {
        void handleCopy()
      }}
      aria-label={copied ? copiedLabel : label}
      className={cn(
        'lumen-press inline-flex items-center justify-center gap-1.5 rounded-lg border font-medium transition-all duration-200 ease-[cubic-bezier(.22,.8,.2,1)]',
        size === 'icon' ? 'h-8 w-8' : 'h-8 px-2.5 text-xs',
        copied
          ? 'border-success/35 bg-success/12 text-success'
          : 'border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted/60',
        className
      )}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 lumen-pop" />
      ) : (
        <Copy className="h-3.5 w-3.5" />
      )}
      {size !== 'icon' && <span>{copied ? copiedLabel : label}</span>}
    </button>
  )
}
