import { cn } from '@/lib/utils'

interface TafLogoProps {
  size?: number
  className?: string
  showWordmark?: boolean
  subtitle?: string
  inverse?: boolean
}

export function TafLogo({
  size = 36,
  className,
  showWordmark = false,
  subtitle,
  inverse = false,
}: TafLogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 shrink-0', className)}>
      <span
        className="relative inline-flex shrink-0 overflow-hidden rounded-full bg-white shadow-sm ring-1 ring-black/10 transition-transform duration-300 hover:scale-105"
        style={{ width: size, height: size }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/taf-mark.png"
          alt="TAF logo"
          width={size}
          height={size}
          className="h-full w-full object-contain"
        />
      </span>
      {showWordmark && (
        <span className="leading-tight">
          <span
            className={cn(
              'block font-bold tracking-tight',
              inverse ? 'text-white' : 'text-foreground'
            )}
            style={{ fontFamily: 'var(--font-display)', fontSize: size >= 36 ? 16 : 15 }}
          >
            TAF <span className={inverse ? 'text-orange-400' : 'text-primary'}>Procurement</span>
          </span>
          {subtitle && (
            <span
              className={cn(
                'block text-[10px] font-semibold uppercase tracking-[0.12em]',
                inverse ? 'text-stone-400' : 'text-muted-foreground'
              )}
            >
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  )
}
