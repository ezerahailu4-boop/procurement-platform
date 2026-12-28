"use client"

import { ChevronLeft, ChevronRight, ImageOff } from 'lucide-react'
import { cn } from '@/lib/utils'

interface PhotoCarouselProps {
  images: { id: string; file: string }[]
  alt: string
  activeIndex: number
  onIndexChange: (index: number) => void
  className?: string
}

export function PhotoCarousel({
  images,
  alt,
  activeIndex,
  onIndexChange,
  className,
}: PhotoCarouselProps) {
  const safeIndex = images.length > 0 ? Math.min(Math.max(activeIndex, 0), images.length - 1) : 0
  const current = images[safeIndex]

  const goPrev = () => {
    if (images.length <= 1) return
    onIndexChange((safeIndex - 1 + images.length) % images.length)
  }

  const goNext = () => {
    if (images.length <= 1) return
    onIndexChange((safeIndex + 1) % images.length)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') goPrev()
    else if (e.key === 'ArrowRight') goNext()
  }

  return (
    <div className={cn('space-y-2.5', className)} onKeyDown={handleKeyDown} tabIndex={0}>
      <div className="relative h-64 rounded-xl border bg-muted/40 overflow-hidden flex items-center justify-center group">
        {current ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={current.id}
            src={current.file}
            alt={`${alt} — photo ${safeIndex + 1}`}
            className="h-full w-full object-contain bg-background lumen-fade-slide"
          />
        ) : (
          <div className="flex flex-col items-center gap-1.5 text-muted-foreground">
            <ImageOff className="h-10 w-10 opacity-40" />
            <span className="text-xs">No image uploaded</span>
          </div>
        )}

        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous photo"
              className="lumen-press absolute left-2.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full border bg-background/90 backdrop-blur-sm text-foreground shadow-sm flex items-center justify-center hover:bg-background transition-all"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next photo"
              className="lumen-press absolute right-2.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full border bg-background/90 backdrop-blur-sm text-foreground shadow-sm flex items-center justify-center hover:bg-background transition-all"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <span className="absolute bottom-2.5 right-2.5 rounded-full bg-black/65 text-white px-2.5 py-0.5 text-xs font-semibold tabular-nums">
              {safeIndex + 1} / {images.length}
            </span>
          </>
        )}
      </div>

      {images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {images.map((img, idx) => (
            <button
              key={img.id}
              type="button"
              onClick={() => onIndexChange(idx)}
              className={cn(
                'lumen-press h-14 w-14 shrink-0 rounded-lg border-2 overflow-hidden transition-all duration-200 ease-[cubic-bezier(.22,.8,.2,1)]',
                idx === safeIndex
                  ? 'border-primary ring-2 ring-primary/20 opacity-100'
                  : 'border-border opacity-70 hover:opacity-100'
              )}
              aria-label={`View photo ${idx + 1}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.file} alt={`${alt} thumbnail ${idx + 1}`} className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
