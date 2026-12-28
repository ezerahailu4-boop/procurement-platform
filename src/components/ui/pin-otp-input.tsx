"use client"

import { useRef, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { cn } from '@/lib/utils'

interface PinOtpInputProps {
  value: string
  onChange: (value: string) => void
  length?: number
  masked?: boolean
  allowReveal?: boolean
  disabled?: boolean
  error?: boolean
  label?: string
  idPrefix?: string
  className?: string
}

export function PinOtpInput({
  value,
  onChange,
  length = 6,
  masked = false,
  allowReveal = false,
  disabled = false,
  error = false,
  label,
  idPrefix = 'pin-otp',
  className,
}: PinOtpInputProps) {
  const inputRefs = useRef<(HTMLInputElement | null)[]>([])
  const [revealed, setRevealed] = useState(false)
  const digits = value.replace(/\D/g, '').slice(0, length)
  const showText = !masked || revealed

  const focusIndex = (idx: number) => {
    const clamped = Math.max(0, Math.min(length - 1, idx))
    inputRefs.current[clamped]?.focus()
    inputRefs.current[clamped]?.select()
  }

  const updateAt = (idx: number, raw: string) => {
    const onlyDigits = raw.replace(/\D/g, '')
    if (!onlyDigits) {
      const next = digits.slice(0, idx) + digits.slice(idx + 1)
      onChange(next)
      return
    }

    // Handle multi-digit paste or fast typing
    if (onlyDigits.length > 1) {
      const arr = digits.padEnd(length, ' ').split('')
      for (let i = 0; i < onlyDigits.length && idx + i < length; i++) {
        arr[idx + i] = onlyDigits[i]
      }
      const next = arr.join('').replace(/\s/g, '').slice(0, length)
      onChange(next)
      focusIndex(Math.min(length - 1, idx + onlyDigits.length))
      return
    }

    const arr = Array.from({ length }, (_, i) => digits[i] ?? '')
    arr[idx] = onlyDigits[0]
    const next = arr.join('').slice(0, length)
    onChange(next)
    if (idx < length - 1) focusIndex(idx + 1)
  }

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[idx]) {
        const arr = Array.from({ length }, (_, i) => digits[i] ?? '')
        arr[idx] = ''
        onChange(arr.join(''))
      } else if (idx > 0) {
        e.preventDefault()
        const arr = Array.from({ length }, (_, i) => digits[i] ?? '')
        arr[idx - 1] = ''
        onChange(arr.join(''))
        focusIndex(idx - 1)
      }
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      e.preventDefault()
      focusIndex(idx - 1)
    } else if (e.key === 'ArrowRight' && idx < length - 1) {
      e.preventDefault()
      focusIndex(idx + 1)
    }
  }

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length)
    if (!pasted) return
    e.preventDefault()
    onChange(pasted)
    focusIndex(Math.min(length - 1, pasted.length))
  }

  const isComplete = digits.length === length

  return (
    <div className={cn('space-y-2', className)}>
      {(label || allowReveal) && (
        <div className="flex items-center justify-between gap-2">
          {label ? (
            <label
              htmlFor={`${idPrefix}-0`}
              className="text-xs font-medium text-foreground"
            >
              {label}
            </label>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            {isComplete && !error && (
              <span className="text-xs font-semibold text-success">Ready</span>
            )}
            {allowReveal && masked && (
              <button
                type="button"
                onClick={() => setRevealed((r) => !r)}
                className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
                aria-label={revealed ? 'Hide PIN' : 'Show PIN'}
              >
                {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {revealed ? 'Hide' : 'Show'}
              </button>
            )}
          </div>
        </div>
      )}

      <div
        className={cn(
          'grid gap-2',
          length === 6 ? 'grid-cols-6' : 'grid-cols-4',
          error && 'lumen-shake'
        )}
      >
        {Array.from({ length }, (_, idx) => {
          const ch = digits[idx] ?? ''
          const filled = Boolean(ch)
          return (
            <input
              key={idx}
              id={`${idPrefix}-${idx}`}
              ref={(el) => {
                inputRefs.current[idx] = el
              }}
              type={showText ? 'text' : 'password'}
              inputMode="numeric"
              autoComplete={idx === 0 ? 'one-time-code' : 'off'}
              maxLength={length}
              disabled={disabled}
              value={ch}
              onChange={(e) => updateAt(idx, e.target.value)}
              onKeyDown={(e) => handleKeyDown(idx, e)}
              onPaste={handlePaste}
              onFocus={(e) => e.currentTarget.select()}
              aria-label={`Digit ${idx + 1} of ${length}`}
              className={cn(
                'h-12 w-full rounded-xl border bg-background text-center font-mono text-lg font-bold tabular-nums outline-none transition-all duration-200 ease-[cubic-bezier(.22,.8,.2,1)]',
                'focus:border-primary focus:ring-2 focus:ring-primary/25 focus:-translate-y-0.5',
                filled
                  ? error
                    ? 'border-destructive/60 bg-destructive/5 text-destructive'
                    : 'border-primary/45 bg-primary/[0.04] text-foreground shadow-sm'
                  : 'border-input text-foreground hover:border-foreground/30',
                disabled && 'opacity-55 cursor-not-allowed'
              )}
            />
          )
        })}
      </div>
    </div>
  )
}
