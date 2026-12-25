"use client"

import { Moon, Sun } from 'lucide-react'
import { cn } from '@/lib/utils'

export function ThemeToggle({ className }: { className?: string }) {
  const toggleTheme = () => {
    const isDark = document.documentElement.classList.contains('dark')
    const next = isDark ? 'light' : 'dark'
    document.documentElement.classList.toggle('dark', next === 'dark')
    try {
      localStorage.setItem('theme', next)
    } catch {
      // Ignore storage errors
    }
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={cn(
        'h-9 w-9 rounded-lg border border-border bg-card flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors shrink-0',
        className
      )}
      aria-label="Toggle color theme"
    >
      <span className="t-icon-swap h-4 w-4">
        <Moon className="t-icon t-icon-light h-4 w-4" />
        <Sun className="t-icon t-icon-dark h-4 w-4" />
      </span>
    </button>
  )
}
