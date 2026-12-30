"use client"

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { useSession } from '@/hooks/use-session'
import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { TafLogo } from '@/components/ui/taf-logo'
import { ThemeToggle } from '@/components/ui/theme-toggle'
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
  Package,
  ClipboardList,
  FileText,
  PenLine,
  PackageCheck,
  Award,
  Scale,
  BarChart3,
  TrendingDown,
  History,
} from 'lucide-react'

const baseNavItems = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/products', label: 'Products', icon: Package },
  { href: '/rfqs', label: 'RFQs', icon: ClipboardList },
  { href: '/orders', label: 'Orders', icon: PackageCheck },
  { href: '/companies', label: 'Companies', icon: Building2 },
  { href: '/users', label: 'Users', icon: Users },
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
  const [mobileOpen, setMobileOpen] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const [companyType, setCompanyType] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    Promise.all([
      fetch('/api/notifications').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/auth/me').then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([notif, me]) => {
        if (notif && typeof notif.unreadCount === 'number') setUnreadCount(notif.unreadCount)
        if (me?.company?.type) setCompanyType(me.company.type)
      })
      .catch(() => {})
  }, [user, pathname])

  const resolvedNavItems = baseNavItems.map((item) => {
    if (companyType === 'SUPPLIER') {
      if (item.href === '/products') return { ...item, href: '/supplier/products', label: 'My Products' }
      if (item.href === '/companies') return { ...item, label: 'My Company' }
    }
    return item
  })

  useEffect(() => {
    const id = requestAnimationFrame(() => setMobileOpen(false))
    return () => cancelAnimationFrame(id)
  }, [pathname])

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/90 backdrop-blur-md">
      <div className="taf-stripe h-[3px] w-full" aria-hidden />
      <div className="container mx-auto flex h-16 max-w-7xl items-center justify-between px-4">
        <div className="flex items-center gap-6">
          <Link href="/dashboard" className="no-underline hover:no-underline">
            <TafLogo size={34} showWordmark />
          </Link>

          <nav className="hidden lg:flex items-center gap-0.5 rounded-lg border border-border/70 bg-muted/60 p-1">
            {resolvedNavItems.map((item) => {
              const active =
                pathname === item.href ||
                (item.href !== '/supplier' && pathname.startsWith(`${item.href}/`))
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`whitespace-nowrap rounded-md px-2.5 xl:px-3 py-1.5 text-xs xl:text-sm font-medium transition-all no-underline hover:no-underline inline-flex items-center gap-1.5 ${
                    active
                      ? 'bg-card text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {item.label}
                  {item.href === '/notifications' && unreadCount > 0 && (
                    <span className="t-badge-pop rounded-full bg-primary text-primary-foreground px-1.5 py-0 text-xs font-bold leading-4 tabular-nums">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </Link>
              )
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggle />

          {!isLoading && user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="hidden md:flex items-center gap-2 rounded-lg h-9 pl-1.5 pr-3 bg-card"
                >
                  <span className="h-6 w-6 rounded-md bg-brand-gradient text-white text-xs font-bold flex items-center justify-center">
                    {getInitials(user.fullName)}
                  </span>
                  <span className="max-w-[140px] truncate text-sm font-medium">
                    {user.fullName}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-0.5">
                    <span className="text-sm font-semibold">{user.fullName}</span>
                    <span className="text-xs text-muted-foreground truncate">{user.email}</span>
                    <span className="mt-1.5 inline-flex w-fit rounded-md bg-primary/10 px-1.5 py-0.5 text-xs font-semibold text-primary tracking-wide">
                      {user.role.replaceAll('_', ' ')}
                    </span>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {user.role === 'PLATFORM_ADMIN' && (
                  <DropdownMenuItem asChild>
                    <Link href="/admin" className="w-full text-foreground no-underline hover:no-underline">
                      <ShieldCheck className="h-4 w-4 text-primary" />
                      Admin Home
                    </Link>
                  </DropdownMenuItem>
                )}
                {companyType === 'SUPPLIER' && (
                  <DropdownMenuItem asChild>
                    <Link href="/awards" className="w-full text-foreground no-underline hover:no-underline">
                      <Award className="h-4 w-4 text-muted-foreground" />
                      Awards Waiting
                    </Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem asChild>
                  <Link href="/quotations" className="w-full text-foreground no-underline hover:no-underline">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    Quotations
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/disputes" className="w-full text-foreground no-underline hover:no-underline">
                    <Scale className="h-4 w-4 text-muted-foreground" />
                    Disputes
                  </Link>
                </DropdownMenuItem>
                {companyType !== 'SUPPLIER' && (
                  <>
                    <DropdownMenuItem asChild>
                      <Link href="/baselines" className="w-full text-foreground no-underline hover:no-underline">
                        <TrendingDown className="h-4 w-4 text-muted-foreground" />
                        Baseline Prices
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href="/reports" className="w-full text-foreground no-underline hover:no-underline">
                        <BarChart3 className="h-4 w-4 text-muted-foreground" />
                        Reports
                      </Link>
                    </DropdownMenuItem>
                  </>
                )}
                <DropdownMenuItem asChild>
                  <Link href="/activity-logs" className="w-full text-foreground no-underline hover:no-underline">
                    <History className="h-4 w-4 text-muted-foreground" />
                    Activity Logs
                  </Link>
                </DropdownMenuItem>
                {companyType !== 'SUPPLIER' && user.role !== 'PLATFORM_ADMIN' && (
                  <DropdownMenuItem asChild>
                    <Link href="/rfqs/sign" className="w-full text-foreground no-underline hover:no-underline">
                      <PenLine className="h-4 w-4 text-muted-foreground" />
                      RFQ Sign Queue
                    </Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem asChild>
                  <Link href="/supplier" className="w-full text-foreground no-underline hover:no-underline">
                    <ShieldCheck className="h-4 w-4 text-muted-foreground" />
                    {companyType === 'SUPPLIER' ? 'Storefront Studio' : 'Supplier Profile'}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/categories" className="w-full text-foreground no-underline hover:no-underline">
                    <Tag className="h-4 w-4 text-muted-foreground" />
                    Categories & Units
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/settings" className="w-full text-foreground no-underline hover:no-underline">
                    <Settings className="h-4 w-4 text-muted-foreground" />
                    Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/telegram-link" className="w-full text-foreground no-underline hover:no-underline">
                    <Send className="h-4 w-4 text-muted-foreground" />
                    Telegram Linking
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={logout} className="text-destructive focus:text-destructive focus:bg-destructive/10">
                  <LogOut className="h-4 w-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : !isLoading ? (
            <div className="hidden md:flex items-center gap-2">
              <Link href="/auth/login" className="text-foreground no-underline hover:no-underline">
                <Button variant="ghost" size="sm" className="text-foreground">Sign in</Button>
              </Link>
              <Link href="/auth/register" className="no-underline hover:no-underline">
                <Button variant="brand" size="sm">Get started</Button>
              </Link>
            </div>
          ) : (
            <div className="hidden md:block h-9 w-28 rounded-lg bg-muted animate-pulse" aria-hidden />
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="lg:hidden h-9 w-9 rounded-lg border border-border bg-card flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            aria-label="Toggle menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t bg-card px-4 py-3 space-y-1 shadow-lg">
          {resolvedNavItems.map((item) => {
            const Icon = item.icon
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`)
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium no-underline hover:no-underline transition-colors ${
                  active
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {item.href === '/notifications' && unreadCount > 0 && (
                  <span className="t-badge-pop rounded-full bg-primary text-primary-foreground px-2 py-0.5 text-xs font-bold leading-none tabular-nums">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </Link>
            )
          })}
          <div className="border-t pt-2 mt-2 space-y-1">
            {user ? (
              <>
                {user.role === 'PLATFORM_ADMIN' && (
                  <Link
                    href="/admin"
                    className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-primary hover:bg-accent no-underline hover:no-underline"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    Admin Home
                  </Link>
                )}
                {companyType === 'SUPPLIER' && (
                  <Link
                    href="/awards"
                    className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground no-underline hover:no-underline"
                  >
                    <Award className="h-4 w-4" />
                    Awards Waiting
                  </Link>
                )}
                <Link
                  href="/quotations"
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground no-underline hover:no-underline"
                >
                  <FileText className="h-4 w-4" />
                  Quotations
                </Link>
                <Link
                  href="/disputes"
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground no-underline hover:no-underline"
                >
                  <Scale className="h-4 w-4" />
                  Disputes
                </Link>
                {companyType !== 'SUPPLIER' && (
                  <>
                    <Link
                      href="/baselines"
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground no-underline hover:no-underline"
                    >
                      <TrendingDown className="h-4 w-4" />
                      Baseline Prices
                    </Link>
                    <Link
                      href="/reports"
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground no-underline hover:no-underline"
                    >
                      <BarChart3 className="h-4 w-4" />
                      Reports
                    </Link>
                  </>
                )}
                <Link
                  href="/activity-logs"
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground no-underline hover:no-underline"
                >
                  <History className="h-4 w-4" />
                  Activity Logs
                </Link>
                {companyType !== 'SUPPLIER' && user.role !== 'PLATFORM_ADMIN' && (
                  <Link
                    href="/rfqs/sign"
                    className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground no-underline hover:no-underline"
                  >
                    <PenLine className="h-4 w-4" />
                    RFQ Sign Queue
                  </Link>
                )}
                <Link
                  href="/supplier"
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground no-underline hover:no-underline"
                >
                  <ShieldCheck className="h-4 w-4" />
                  {companyType === 'SUPPLIER' ? 'Storefront Studio' : 'Supplier Profile'}
                </Link>
                <Link
                  href="/categories"
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground no-underline hover:no-underline"
                >
                  <Tag className="h-4 w-4" />
                  Categories & Units
                </Link>
                <Link
                  href="/settings"
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground no-underline hover:no-underline"
                >
                  <Settings className="h-4 w-4" />
                  Settings
                </Link>
                <Link
                  href="/telegram-link"
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground no-underline hover:no-underline"
                >
                  <Send className="h-4 w-4" />
                  Telegram Linking
                </Link>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full mt-2 text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
                  onClick={logout}
                >
                  <LogOut className="h-4 w-4 mr-2" />
                  Sign out
                </Button>
              </>
            ) : (
              <div className="flex gap-2 pt-1">
                <Link href="/auth/login" className="flex-1 no-underline hover:no-underline">
                  <Button variant="outline" size="sm" className="w-full">Sign in</Button>
                </Link>
                <Link href="/auth/register" className="flex-1 no-underline hover:no-underline">
                  <Button variant="brand" size="sm" className="w-full">Get started</Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  )
}
