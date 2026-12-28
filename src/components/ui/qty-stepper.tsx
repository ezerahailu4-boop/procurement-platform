"use client"

import { Minus, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'

interface QtyStepperProps {
  value: string
  onChange: (next: string) => void
  min?: number
  step?: number
  disabled?: boolean
  className?: string
  ariaLabel?: string
}

export function QtyStepper({
  value,
  onChange,
  min = 1,
  step = 1,
  disabled = false,
  className,
  ariaLabel = 'Quantity',
}: QtyStepperProps) {
  const numeric = parseFloat(value)
  const current = Number.isFinite(numeric) ? numeric : min

  const adjust = (delta: number) => {
    const next = Math.max(min, Math.round((current + delta) * 100) / 100)
    onChange(String(next))
  }

  return (
    <div
      className={cn(
        'inline-flex items-center rounded-lg border border-input bg-background p-0.5 shadow-sm transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20',
        disabled && 'opacity-55 pointer-events-none',
        className
      )}
    >
      <button
        type="button"
        onClick={() => adjust(-step)}
        disabled={current <= min}
        aria-label={`Decrease ${ariaLabel}`}
        className="lumen-press h-7 w-7 rounded-md flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-35 transition-colors"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <input
        type="number"
        min={min}
        step="any"
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-7 w-16 bg-transparent text-center text-xs font-bold tabular-nums outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
      />
      <button
        type="button"
        onClick={() => adjust(step)}
        aria-label={`Increase ${ariaLabel}`}
        className="lumen-press h-7 w-7 rounded-md flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
