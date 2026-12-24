"use client"

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { useSession } from '@/hooks/use-session'
import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Menu,
  X,
  Sun,
  Moon,
  LayoutDashboard,
  Building2,
  Users,
  ShieldCheck,
  Tag,
  Bell,
  Settings,
  Send,
  LogOut,
  ChevronDown,
} from 'lucide-react'

const navItems = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/companies', label: 'Companies', icon: Building2 },
  { href: '/users', label: 'Users', icon: Users },
  { href: '/supplier', label: 'Supplier', icon: ShieldCheck },
  { href: '/categories', label: 'Categories', icon: Tag },
  { href: '/notifications', label: 'Activity', icon: Bell },
]

function getInitials(name?: string): string {
  if (!name) return 'U'
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')
}

export function Navbar() {
  const { user, logout, isLoading } = useSession()
  const pathname = usePathname()
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const [mounted, setMounted] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)

  useEffect(() => {
    setMounted(true)
    const saved = localStorage.getItem('theme') as 'light' | 'dark' | null
    if (saved) {
      setTheme(saved)
      document.documentElement.classList.toggle('dark', saved === 'dark')
    } else if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
      setTheme('dark')
      document.documentElement.classList.add('dark')
    }
  }, [])

  useEffect(() => {
    if (!user) return
    fetch('/api/notifications')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.unreadCount === 'number') setUnreadCount(d.unreadCount)
      })
      .catch(() => {})
  }, [user, pathname])

  useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  const toggleTheme = () => {
    const newTheme = theme === 'light' ? 'dark' : 'light'
    setTheme(newTheme)
    localStorage.setItem('theme', newTheme)
    document.documentElement.classList.toggle('dark', newTheme === 'dark')
  }

  if (!mounted) return null

  return (
    <header className="sticky top-0 z-50 border-b border-border/70 bg-background/85 backdrop-blur-xl">
      <div className="container mx-auto flex h-16 max-w-7xl items-center justify-between px-4">
        <div className="flex items-center gap-6">
          <Link href="/dashboard" className="flex items-center gap-2.5 no-underline hover:no-underline">
            <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm shadow-blue-600/20">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <span className="font-bold text-base tracking-tight text-foreground">
              TAF Procurement
            </span>
          </Link>

          <nav className="hidden lg:flex items-center gap-1 rounded-xl bg-muted/60 p-1">
            {navItems.map((item) => {
              const active = pathname === item.href
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-all no-underline hover:no-underline inline-flex items-center gap-1.5 ${
                    active
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {item.label}
                  {item.href === '/notifications' && unreadCount > 0 && (
                    <span className="rounded-full bg-primary text-primary-foreground px-1.5 py-0 text-[10px] font-bold leading-4">
                      {unreadCount}
                    </span>
                  )}
                </Link>
              )
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="h-9 w-9 rounded-xl border border-border/70 bg-background flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            aria-label="Toggle dark mode"
          >
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>

          {!isLoading && user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="hidden md:flex items-center gap-2 rounded-xl h-9 pl-1.5 pr-3"
                >
                  <span className="h-6 w-6 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {getInitials(user.fullName)}
                  </span>
                  <span className="max-w-[140px] truncate text-sm font-medium">
                    {user.fullName}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 rounded-xl">
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-0.5">
                    <span className="text-sm font-semibold">{user.fullName}</span>
                    <span className="text-xs text-muted-foreground truncate">{user.email}</span>
                    <span className="mt-1 inline-flex w-fit rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                      {user.role.replaceAll('_', ' ')}
                    </span>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/settings" className="flex items-center gap-2 no-underline hover:no-underline text-foreground cursor-pointer">
                    <Settings className="h-4 w-4" />
                    Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/telegram-link" className="flex items-center gap-2 no-underline hover:no-underline text-foreground cursor-pointer">
                    <Send className="h-4 w-4" />
                    Telegram Linking
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={logout} className="text-destructive focus:text-destructive cursor-pointer">
                  <LogOut className="h-4 w-4 mr-2" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : !isLoading ? (
            <div className="hidden md:flex items-center gap-2">
              <Link href="/auth/login" className="no-underline hover:no-underline">
                <Button variant="ghost" size="sm">Sign in</Button>
              </Link>
              <Link href="/auth/register" className="no-underline hover:no-underline">
                <Button size="sm" className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white">
                  Get started
                </Button>
              </Link>
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="lg:hidden h-9 w-9 rounded-xl border border-border/70 bg-background flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            aria-label="Toggle menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t bg-background px-4 py-3 space-y-1 shadow-lg">
          {navItems.map((item) => {
            const Icon = item.icon
            const active = pathname === item.href
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium no-underline hover:no-underline transition-colors ${
                  active
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            )
          })}
          <div className="border-t pt-2 mt-2 space-y-1">
            {user ? (
              <>
                <Link
                  href="/settings"
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground no-underline hover:no-underline"
                >
                  <Settings className="h-4 w-4" />
                  Settings
                </Link>
                <Link
                  href="/telegram-link"
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground no-underline hover:no-underline"
                >
                  <Send className="h-4 w-4" />
                  Telegram Linking
                </Link>
                <Button variant="outline" size="sm" className="w-full mt-2 rounded-xl text-destructive border-destructive/30" onClick={logout}>
                  <LogOut className="h-4 w-4 mr-2" />
                  Sign out
                </Button>
              </>
            ) : (
              <div className="flex gap-2 pt-1">
                <Link href="/auth/login" className="flex-1 no-underline hover:no-underline">
                  <Button variant="outline" size="sm" className="w-full rounded-xl">Sign in</Button>
                </Link>
                <Link href="/auth/register" className="flex-1 no-underline hover:no-underline">
                  <Button size="sm" className="w-full rounded-xl">Get started</Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  )
}
