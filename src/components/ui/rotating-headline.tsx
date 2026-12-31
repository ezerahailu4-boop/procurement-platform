"use client"

import { useEffect, useState } from 'react'

interface RotatingHeadlineProps {
  phrases: string[]
  intervalMs?: number
  className?: string
  showIndicators?: boolean
}

export function RotatingHeadline({
  phrases,
  intervalMs = 3400,
  className = '',
  showIndicators = true,
}: RotatingHeadlineProps) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!mq) return
    const sync = () => setReducedMotion(mq.matches)
    sync()
    mq.addEventListener?.('change', sync)
    return () => mq.removeEventListener?.('change', sync)
  }, [])

  useEffect(() => {
    if (reducedMotion || paused || phrases.length <= 1) return
    const id = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % phrases.length)
    }, intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs, paused, phrases.length, reducedMotion])

  return (
    <span
      className={`block ${className}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Grid-stacked phrases reserve the exact height of the tallest line — zero layout shift */}
      <span className="grid grid-cols-1 overflow-hidden py-0.5" aria-live="polite">
        {phrases.map((phrase, i) => {
          const active = i === index
          const isPast = i === (index - 1 + phrases.length) % phrases.length && !active
          return (
            <span
              key={phrase}
              aria-hidden={!active}
              className={`col-start-1 row-start-1 bg-gradient-to-r from-orange-300 via-orange-400 to-amber-300 bg-clip-text text-transparent transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                active
                  ? 'translate-y-0 opacity-100 blur-0'
                  : isPast
                    ? '-translate-y-6 opacity-0 blur-[2px] pointer-events-none select-none'
                    : 'translate-y-6 opacity-0 blur-[2px] pointer-events-none select-none'
              }`}
            >
              {phrase}
            </span>
          )
        })}
      </span>

      {showIndicators && phrases.length > 1 && (
        <span
          className="mt-4 flex items-center gap-2"
          role="tablist"
          aria-label="Platform highlights"
        >
          {phrases.map((phrase, i) => {
            const active = i === index
            return (
              <button
                key={phrase}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={phrase}
                onClick={() => setIndex(i)}
                className={`h-1.5 rounded-full transition-all duration-500 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400/70 ${
                  active
                    ? 'w-8 bg-gradient-to-r from-orange-400 to-amber-300 shadow-[0_0_12px_rgba(246,130,33,0.45)]'
                    : 'w-2.5 bg-white/20 hover:bg-white/40'
                }`}
              />
            )
          })}
        </span>
      )}
    </span>
  )
}
