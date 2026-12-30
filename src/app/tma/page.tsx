"use client"

import Script from 'next/script'
import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  getWebApp,
  getInitData,
  getTelegramUser,
  hapticTap,
  hapticNotify,
  type TelegramUser,
} from '@/lib/tma/webapp'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { TafLogo } from '@/components/ui/taf-logo'
import { BorderBeamFrame } from '@/components/ui/border-beam-frame'
import { NumberTicker } from '@/components/affectui/number-ticker'
import { Skeleton } from '@/components/affectui/shimmer-loader'
import { getStatusBadgeClass } from '@/lib/status'
import {
  LayoutDashboard,
  Users,
  Building2,
  ShieldCheck,
  Bell,
  LogOut,
  ChevronRight,
  User as UserIcon,
  LogIn,
  Send,
  Home,
  Grid2X2,
  RefreshCw,
  KeyRound,
  Mail,
  Activity,
  Tag,
  ExternalLink,
  X,
  ClipboardPaste,
  ArrowRight,
  Lock,
  Package,
  ClipboardList,
  FileText,
  PenLine,
  Award,
  PackageCheck,
  Scale,
  BarChart3,
} from 'lucide-react'

interface PlatformUser {
  id: string
  companyId: string
  fullName: string
  email: string
  role: string
  permissions: string[]
  telegramLinked: boolean
}

interface CompanyInfo {
  id: string
  name: string
  status: string
  type: string
}

interface DashboardData {
  company: CompanyInfo | null
  stats: {
    totalUsers: number
    activeUsers: number
    telegramLinked: number
    recentActivity: number
  }
}

interface ActivityItem {
  id: string
  action: string
  channel: string
  createdAt: string
  user: { fullName: string } | null
}

type AppTab = 'home' | 'workspace' | 'account'
type LinkMode = 'login' | 'code'

function getInitials(name?: string): string {
  if (!name) return 'U'
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')
}

export default function TMAPage() {
  const router = useRouter()
  const [scriptLoaded, setScriptLoaded] = useState(false)
  const [isReady, setIsReady] = useState(false)
  const [checkingAuth, setCheckingAuth] = useState(false)
  const [tgUser, setTgUser] = useState<TelegramUser | null>(null)
  const [hasInitData, setHasInitData] = useState(false)

  const [platformUser, setPlatformUser] = useState<PlatformUser | null>(null)
  const [company, setCompany] = useState<CompanyInfo | null>(null)
  const [stats, setStats] = useState<DashboardData['stats'] | null>(null)
  const [recentLogs, setRecentLogs] = useState<ActivityItem[]>([])
  const [refreshing, setRefreshing] = useState(false)

  const [tab, setTab] = useState<AppTab>('home')
  const [linkMode, setLinkMode] = useState<LinkMode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [linkCode, setLinkCode] = useState('')
  const [authError, setAuthError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const getAppOrigin = () =>
    (typeof window !== 'undefined' && window.location.origin) ||
    process.env.NEXT_PUBLIC_APP_URL ||
    ''

  const syncTelegramChrome = useCallback(() => {
    const wa = getWebApp()
    if (!wa) return
    const isDark = wa.colorScheme === 'dark'
    document.documentElement.classList.toggle('dark', isDark)
    try {
      wa.setHeaderColor?.(isDark ? '#15110f' : '#faf8f4')
      wa.setBackgroundColor?.(isDark ? '#15110f' : '#faf8f4')
    } catch {
      // Ignore on unsupported clients
    }
  }, [])

  const loadWorkspaceData = useCallback(async () => {
    setRefreshing(true)
    try {
      const [statsRes, logsRes] = await Promise.all([
        fetch('/api/dashboard/stats'),
        fetch('/api/activity-logs?limit=5'),
      ])
      if (statsRes.ok) {
        const data: DashboardData = await statsRes.json()
        setStats(data.stats)
        if (data.company) setCompany(data.company)
      }
      if (logsRes.ok) {
        setRecentLogs(await logsRes.json())
      }
    } finally {
      setRefreshing(false)
    }
  }, [])

  const authenticateWithTelegram = useCallback(
    async (payload?: { code?: string; email?: string; password?: string }) => {
      const initData = getInitData()
      if (!initData) return

      const isManual = Boolean(payload?.code || payload?.email)
      if (isManual) setSubmitting(true)
      else setCheckingAuth(true)
      setAuthError('')

      try {
        const res = await fetch('/api/auth/telegram', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ initData, ...payload }),
        })

        const data = await res.json()
        if (res.ok) {
          if (isManual) hapticNotify('success')
          setPlatformUser(data.user)
          setCompany(data.company)
          setLinkCode('')
          setPassword('')
          await loadWorkspaceData()
        } else if (res.status === 404 && !isManual) {
          setAuthError('')
        } else {
          if (isManual) hapticNotify('error')
          setAuthError(data.error || 'Authentication failed. Please try again.')
        }
      } catch {
        if (isManual) hapticNotify('error')
        setAuthError('Network error. Please check your connection and try again.')
      } finally {
        setSubmitting(false)
        setCheckingAuth(false)
      }
    },
    [loadWorkspaceData]
  )

  useEffect(() => {
    const wa = getWebApp()
    if (!wa) {
      if (scriptLoaded) {
        const id = requestAnimationFrame(() => setIsReady(true))
        return () => cancelAnimationFrame(id)
      }
      return
    }

    wa.ready()
    wa.expand()
    syncTelegramChrome()
    wa.onEvent('themeChanged', syncTelegramChrome)

    const initStr = getInitData()
    const rafId = requestAnimationFrame(() => {
      setHasInitData(Boolean(initStr))
      setTgUser(getTelegramUser() ?? null)
      setIsReady(true)
      if (initStr) {
        void authenticateWithTelegram()
      }
    })

    return () => {
      cancelAnimationFrame(rafId)
      wa.offEvent('themeChanged', syncTelegramChrome)
    }
  }, [scriptLoaded, syncTelegramChrome, authenticateWithTelegram])

  useEffect(() => {
    const timer = setTimeout(() => setIsReady(true), 700)
    return () => clearTimeout(timer)
  }, [])

  const openExternal = (path: string) => {
    hapticTap()
    const url = `${getAppOrigin()}${path}`
    const wa = getWebApp()
    if (wa?.openLink) {
      wa.openLink(url)
    } else {
      router.push(path)
    }
  }

  const navigate = (path: string) => {
    hapticTap()
    router.push(path)
  }

  const handlePasteCode = async () => {
    try {
      const text = await navigator.clipboard.readText()
      if (text) {
        setLinkCode(text.trim())
        hapticTap()
      }
    } catch {
      // Clipboard may be blocked by WebView permissions
    }
  }

  const handleLogout = async () => {
    hapticTap()
    setSubmitting(true)
    try {
      await fetch('/api/auth/login', { method: 'DELETE' })
      setPlatformUser(null)
      setCompany(null)
      setStats(null)
      setRecentLogs([])
      setTab('home')
    } finally {
      setSubmitting(false)
    }
  }

  if (!isReady || checkingAuth) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <div className="taf-stripe h-[3px] w-full" aria-hidden />
        <Script
          src="https://telegram.org/js/telegram-web-app.js"
          strategy="afterInteractive"
          onLoad={() => setScriptLoaded(true)}
        />
        <div className="max-w-lg mx-auto p-4 space-y-4">
          <div className="flex items-center gap-3 pt-1">
            <Skeleton width={34} height={34} circle />
            <div className="space-y-1.5 flex-1">
              <Skeleton width={132} height={14} radius={6} />
              <Skeleton width={88} height={10} radius={6} />
            </div>
          </div>
          <Skeleton height={122} radius={16} />
          <div className="grid grid-cols-2 gap-3">
            <Skeleton height={96} radius={14} />
            <Skeleton height={96} radius={14} />
            <Skeleton height={96} radius={14} />
            <Skeleton height={96} radius={14} />
          </div>
          <Skeleton height={168} radius={14} />
        </div>
      </div>
    )
  }

  const statusClass = getStatusBadgeClass(company?.status)

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <Script
        src="https://telegram.org/js/telegram-web-app.js"
        strategy="afterInteractive"
        onLoad={() => setScriptLoaded(true)}
      />

      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-border/80 bg-background/90 backdrop-blur-md">
        <div className="taf-stripe h-[3px] w-full" aria-hidden />
        <div className="flex h-14 items-center justify-between px-4 max-w-lg mx-auto w-full">
          <div className="flex items-center gap-2.5 min-w-0">
            <TafLogo size={32} />
            <div className="min-w-0">
              <p className="font-display text-sm font-bold leading-tight truncate">
                {company?.name || 'TAF Procurement'}
              </p>
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground leading-tight flex items-center gap-1.5">
                {platformUser ? (
                  <>
                    <span className="h-1.5 w-1.5 rounded-full bg-success" />
                    Mini App Live
                  </>
                ) : (
                  'B2B Trade Platform'
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {platformUser && (
              <button
                type="button"
                onClick={() => {
                  hapticTap()
                  loadWorkspaceData()
                }}
                className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                aria-label="Refresh data"
              >
                <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin text-primary' : ''}`} />
              </button>
            )}
            {getWebApp() && (
              <button
                type="button"
                onClick={() => getWebApp()?.close()}
                className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                aria-label="Close Mini App"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className={`flex-1 px-4 py-4 max-w-lg mx-auto w-full ${platformUser ? 'pb-24' : 'pb-8'}`}>
        {!platformUser ? (
          <div className="space-y-4 taf-enter">
            {/* Branded Hero Card with Libraries.dev BorderBeam */}
            <BorderBeamFrame colorVariant="sunset" size="md" duration={6.5} strength={0.85}>
              <div className="relative overflow-hidden rounded-2xl bg-brand-panel p-5 text-white shadow-lg">
                <div className="relative">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-orange-300 mb-2.5">
                    <Send className="h-3 w-3" />
                    Telegram Mini App
                  </div>
                  <h1 className="font-display text-2xl font-extrabold tracking-tight leading-tight">
                    {tgUser?.first_name ? `Welcome, ${tgUser.first_name}.` : 'TAF Procurement.'}
                  </h1>
                  <p className="text-xs text-stone-300 mt-1.5 leading-relaxed text-balance">
                    Verified companies, role-based approvals, and instant audit alerts inside Telegram.
                  </p>
                </div>
              </div>
            </BorderBeamFrame>

            {hasInitData && tgUser ? (
              <Card className="shadow-sm">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Connect your account</CardTitle>
                  <CardDescription className="text-xs">
                    Sign in once to link Telegram ID{' '}
                    <span className="font-mono font-semibold text-foreground">{tgUser.id}</span>
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Smooth sliding segmented switcher */}
                  <div className="relative grid grid-cols-2 rounded-lg border border-border/60 bg-muted p-1">
                    <span
                      aria-hidden
                      className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-md bg-card shadow-sm transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]"
                      style={{
                        transform: linkMode === 'code' ? 'translateX(calc(100% + 0px))' : 'translateX(0)',
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        hapticTap()
                        setLinkMode('login')
                        setAuthError('')
                      }}
                      className={`relative z-10 rounded-md py-2 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                        linkMode === 'login' ? 'text-foreground' : 'text-muted-foreground'
                      }`}
                    >
                      <Mail className="h-3.5 w-3.5" />
                      Email &amp; Password
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        hapticTap()
                        setLinkMode('code')
                        setAuthError('')
                      }}
                      className={`relative z-10 rounded-md py-2 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                        linkMode === 'code' ? 'text-foreground' : 'text-muted-foreground'
                      }`}
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      One-Time Code
                    </button>
                  </div>

                  {linkMode === 'login' ? (
                    <form
                      key="login-mode"
                      className="space-y-3 taf-page-enter"
                      onSubmit={(e) => {
                        e.preventDefault()
                        authenticateWithTelegram({ email, password })
                      }}
                    >
                      <div className="space-y-1.5">
                        <Label htmlFor="tma-email">Work email</Label>
                        <Input
                          id="tma-email"
                          type="email"
                          autoComplete="email"
                          placeholder="you@company.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="tma-password">Password</Label>
                        <Input
                          id="tma-password"
                          type="password"
                          autoComplete="current-password"
                          placeholder="••••••••"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          required
                        />
                      </div>
                      {authError && (
                        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
                          {authError}
                        </div>
                      )}
                      <Button
                        type="submit"
                        variant="brand"
                        className="group w-full h-11 font-semibold gap-2"
                        disabled={submitting || !email.trim() || !password}
                      >
                        {submitting ? 'Connecting...' : 'Sign In & Link Telegram'}
                        {!submitting && (
                          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                        )}
                      </Button>
                    </form>
                  ) : (
                    <form
                      key="code-mode"
                      className="space-y-3 taf-page-enter"
                      onSubmit={(e) => {
                        e.preventDefault()
                        authenticateWithTelegram({ code: linkCode.trim() })
                      }}
                    >
                      <div className="space-y-1.5">
                        <Label htmlFor="tma-code">Linking code</Label>
                        <div className="flex gap-2">
                          <Input
                            id="tma-code"
                            value={linkCode}
                            onChange={(e) => setLinkCode(e.target.value)}
                            placeholder="Paste your one-time code"
                            className="font-mono text-xs"
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            onClick={handlePasteCode}
                            aria-label="Paste code"
                          >
                            <ClipboardPaste className="h-4 w-4" />
                          </Button>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Find your code on the website under Settings → Telegram Linking.
                        </p>
                      </div>
                      {authError && (
                        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
                          {authError}
                        </div>
                      )}
                      <Button
                        type="submit"
                        variant="brand"
                        className="group w-full h-11 font-semibold gap-2"
                        disabled={submitting || !linkCode.trim()}
                      >
                        {submitting ? 'Linking...' : 'Link Account'}
                        {!submitting && (
                          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                        )}
                      </Button>
                    </form>
                  )}

                  <div className="pt-2.5 border-t flex items-center justify-between text-xs text-muted-foreground">
                    <span>New company?</span>
                    <button
                      type="button"
                      onClick={() => openExternal('/auth/register')}
                      className="text-primary font-semibold inline-flex items-center gap-1"
                    >
                      Register on web
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card className="shadow-sm">
                <CardHeader>
                  <CardTitle className="text-base">Open inside Telegram</CardTitle>
                  <CardDescription className="text-xs">
                    Launch this Mini App from <strong>@tafprocurementbot</strong> for instant one-tap sign-in.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  <Button
                    variant="brand"
                    className="group w-full h-11 gap-2 font-semibold"
                    onClick={() => window.open('https://t.me/tafprocurementbot', '_blank')}
                  >
                    <Send className="h-4 w-4" />
                    Open @tafprocurementbot
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full h-11 gap-2"
                    onClick={() => openExternal('/auth/login')}
                  >
                    <LogIn className="h-4 w-4" />
                    Sign In on Web
                  </Button>
                  <Button
                    variant="ghost"
                    className="w-full h-10 text-sm"
                    onClick={() => openExternal('/auth/register')}
                  >
                    Register a Company
                  </Button>
                </CardContent>
              </Card>
            )}

            {/* Compact Capabilities Row */}
            <div className="grid grid-cols-3 gap-2.5">
              <FeatureTile icon={Building2} label="Verified Firms" />
              <FeatureTile icon={Lock} label="PIN Approvals" />
              <FeatureTile icon={Bell} label="Live Alerts" />
            </div>
          </div>
        ) : tab === 'home' ? (
          <div key="tab-home" className="space-y-4 taf-page-enter">
            {/* Branded Status Banner */}
            <BorderBeamFrame colorVariant="sunset" size="md" duration={7} strength={0.8}>
              <div className="relative overflow-hidden rounded-2xl bg-brand-panel p-5 text-white shadow-lg">
                <div className="relative flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-orange-300">
                      {company?.type || 'COMPANY'} • {platformUser.role.replaceAll('_', ' ')}
                    </p>
                    <h1 className="font-display text-xl font-extrabold tracking-tight mt-1 truncate">
                      {platformUser.fullName}
                    </h1>
                    <p className="text-xs text-stone-300 mt-0.5 truncate">
                      {company?.name || 'TAF Workspace'}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-emerald-300 shrink-0">
                    <span className="taf-pulse-dot" />
                    {company?.status || 'ACTIVE'}
                  </span>
                </div>
              </div>
            </BorderBeamFrame>

            {/* KPI Grid with affectUI NumberTicker */}
            <div className="grid grid-cols-2 gap-3">
              <StatTile
                label="Active Users"
                value={stats?.activeUsers ?? 0}
                sub={`of ${stats?.totalUsers ?? 0} total`}
                icon={Users}
              />
              <StatTile
                label="Telegram Linked"
                value={stats?.telegramLinked ?? 0}
                sub="team members"
                icon={Send}
                tone="info"
              />
              <StatTile
                label="Activity Events"
                value={stats?.recentActivity ?? 0}
                sub="audit logged"
                icon={Activity}
              />
              <StatTile
                label="Company"
                value={company?.status ?? 'ACTIVE'}
                sub={company?.type ?? ''}
                icon={Building2}
                tone="success"
              />
            </div>

            {/* Recent Activity */}
            <Card className="shadow-sm">
              <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-sm font-bold">Recent Activity</CardTitle>
                <button
                  type="button"
                  onClick={() => navigate('/notifications')}
                  className="text-xs font-semibold text-primary"
                >
                  See all
                </button>
              </CardHeader>
              <CardContent className="space-y-2">
                {recentLogs.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4 text-center">
                    No activity recorded yet.
                  </p>
                ) : (
                  recentLogs.map((log, i) => (
                    <div
                      key={log.id}
                      style={{ animationDelay: `${i * 45}ms` }}
                      className="taf-enter flex items-center gap-3 rounded-xl border border-border/70 bg-muted/35 px-3 py-2.5"
                    >
                      <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <Activity className="h-3.5 w-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold truncate">
                          {log.action.replaceAll('_', ' ')}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {log.user?.fullName || 'System'} • {log.channel}
                        </p>
                      </div>
                      <span className="text-xs text-muted-foreground tabular-nums shrink-0">
                        {new Date(log.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        ) : tab === 'workspace' ? (
          <div key="tab-workspace" className="space-y-3 taf-page-enter">
            <div className="px-0.5">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                Navigation
              </p>
              <h2 className="font-display text-lg font-bold tracking-tight">Workspace</h2>
            </div>
            <Card className="shadow-sm overflow-hidden">
              <CardContent className="p-1.5 divide-y divide-border/70">
                <WorkspaceRow
                  icon={LayoutDashboard}
                  title="Dashboard"
                  desc="Overview & company status"
                  onClick={() => navigate('/dashboard')}
                />
                <WorkspaceRow
                  icon={Package}
                  title={company?.type === 'SUPPLIER' ? 'My Products' : 'Products'}
                  desc={company?.type === 'SUPPLIER' ? 'Manage tiered listings & images' : 'Search supplier catalog & pricing'}
                  onClick={() => navigate(company?.type === 'SUPPLIER' ? '/supplier/products' : '/products')}
                />
                <WorkspaceRow
                  icon={ClipboardList}
                  title="RFQs"
                  desc={company?.type === 'SUPPLIER' ? 'View invited requests for quote' : 'Create & manage sealed RFQs'}
                  onClick={() => navigate('/rfqs')}
                />
                {company?.type !== 'SUPPLIER' && (
                  <WorkspaceRow
                    icon={PenLine}
                    title="RFQ Sign Queue"
                    desc="Opens secure web PIN signing"
                    onClick={() => openExternal('/rfqs/sign')}
                  />
                )}
                <WorkspaceRow
                  icon={FileText}
                  title="Quotations"
                  desc={company?.type === 'SUPPLIER' ? 'Your drafts & submitted proformas' : 'Sealed vault & closed RFQ counts'}
                  onClick={() => navigate('/quotations')}
                />
                {company?.type === 'SUPPLIER' && (
                  <WorkspaceRow
                    icon={Award}
                    title="Awards Waiting"
                    desc="Accept or decline selected awards"
                    onClick={() => navigate('/awards')}
                  />
                )}
                <WorkspaceRow
                  icon={PackageCheck}
                  title="Orders"
                  desc="Delivery, payments & receipts"
                  onClick={() => navigate('/orders')}
                />
                <WorkspaceRow
                  icon={Scale}
                  title="Disputes"
                  desc="Open & discuss order issues"
                  onClick={() => navigate('/disputes')}
                />
                {company?.type !== 'SUPPLIER' && (
                  <WorkspaceRow
                    icon={BarChart3}
                    title="Reports"
                    desc="Speed, savings & spend analytics"
                    onClick={() => navigate('/reports')}
                  />
                )}
                {platformUser.role === 'PLATFORM_ADMIN' && (
                  <WorkspaceRow
                    icon={ShieldCheck}
                    title="Admin Home"
                    desc="Cancellations, disputes & platform KPIs"
                    onClick={() => navigate('/admin')}
                  />
                )}
                <WorkspaceRow
                  icon={Users}
                  title="Team Members"
                  desc="Invite users, roles & permissions"
                  onClick={() => navigate('/users')}
                />
                <WorkspaceRow
                  icon={Building2}
                  title="Companies"
                  desc="Registration & verification status"
                  onClick={() => navigate('/companies')}
                />
                <WorkspaceRow
                  icon={ShieldCheck}
                  title="Supplier Profile"
                  desc="Categories, logo & delivery terms"
                  onClick={() => navigate('/supplier')}
                />
                <WorkspaceRow
                  icon={Tag}
                  title="Categories & Units"
                  desc="Browse active product categories"
                  onClick={() => navigate('/categories')}
                />
                <WorkspaceRow
                  icon={Bell}
                  title="Activity Log"
                  desc="Full audit trail across web & Telegram"
                  onClick={() => navigate('/notifications')}
                />
              </CardContent>
            </Card>
          </div>
        ) : (
          <div key="tab-account" className="space-y-4 taf-page-enter">
            <Card className="shadow-sm">
              <CardContent className="p-5 flex items-center gap-3.5">
                <div className="h-12 w-12 rounded-xl bg-brand-gradient text-white font-display text-base font-extrabold flex items-center justify-center shrink-0 shadow-sm">
                  {getInitials(platformUser.fullName)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-display font-bold text-base truncate">{platformUser.fullName}</p>
                  <p className="text-xs text-muted-foreground truncate">{platformUser.email}</p>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${statusClass}`}>
                      {company?.status || 'ACTIVE'}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full border bg-success/12 text-success border-success/25">
                      <span className="t-success-check" aria-hidden="true">
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M5 13l4 4L19 7" />
                        </svg>
                      </span>
                      Telegram Linked
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold">Role &amp; Permissions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                <p className="text-xs text-muted-foreground">
                  Assigned role:{' '}
                  <span className="font-semibold text-foreground">
                    {platformUser.role.replaceAll('_', ' ')}
                  </span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(platformUser.permissions.length > 0
                    ? platformUser.permissions
                    : [platformUser.role]
                  ).map((perm) => (
                    <span
                      key={perm}
                      className="rounded-md border border-border bg-muted/60 px-2 py-0.5 text-xs font-medium"
                    >
                      {perm.replaceAll('_', ' ')}
                    </span>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-sm overflow-hidden">
              <CardContent className="p-1.5 divide-y divide-border/70">
                <WorkspaceRow
                  icon={Send}
                  title="Telegram Settings"
                  desc="Manage bot connection & code"
                  onClick={() => navigate('/telegram-link')}
                />
                <WorkspaceRow
                  icon={ExternalLink}
                  title="Open Full Web App"
                  desc="Launch in your browser"
                  onClick={() => openExternal('/dashboard')}
                />
              </CardContent>
            </Card>

            <Button
              variant="outline"
              className="w-full h-11 text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive gap-2 font-semibold"
              onClick={handleLogout}
              disabled={submitting}
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </Button>
          </div>
        )}
      </main>

      {/* Bottom Tab Bar (Native mobile feel + sliding active pill) */}
      {platformUser && (
        <nav className="fixed bottom-0 inset-x-0 z-30 border-t border-border/80 bg-background/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]">
          <div className="grid grid-cols-3 h-16 max-w-lg mx-auto px-2">
            <TabButton
              active={tab === 'home'}
              icon={Home}
              label="Home"
              onClick={() => {
                hapticTap()
                setTab('home')
              }}
            />
            <TabButton
              active={tab === 'workspace'}
              icon={Grid2X2}
              label="Workspace"
              onClick={() => {
                hapticTap()
                setTab('workspace')
              }}
            />
            <TabButton
              active={tab === 'account'}
              icon={UserIcon}
              label="Account"
              onClick={() => {
                hapticTap()
                setTab('account')
              }}
            />
          </div>
        </nav>
      )}
    </div>
  )
}

function FeatureTile({ icon: Icon, label }: { icon: React.ElementType; label: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-2.5 sm:p-3 text-center space-y-1.5 shadow-sm taf-card-hover">
      <div className="mx-auto h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
        <Icon className="h-4 w-4" />
      </div>
      <p className="text-xs sm:text-xs font-semibold leading-tight">{label}</p>
    </div>
  )
}

const STAT_TONE = {
  primary: 'bg-primary/10 text-primary',
  info: 'bg-info/12 text-info',
  success: 'bg-success/12 text-success',
}

function StatTile({
  label,
  value,
  sub,
  icon: Icon,
  tone = 'primary',
}: {
  label: string
  value: string | number
  sub: string
  icon: React.ElementType
  tone?: keyof typeof STAT_TONE
}) {
  return (
    <Card className="shadow-sm taf-card-hover">
      <CardContent className="p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground truncate">{label}</span>
          <span className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 ${STAT_TONE[tone]}`}>
            <Icon className="h-3.5 w-3.5" />
          </span>
        </div>
        <div className="mt-2.5 text-xl font-extrabold font-display tracking-tight tabular-nums truncate">
          {typeof value === 'number' ? <NumberTicker value={value} duration={800} /> : value}
        </div>
        {sub && <p className="text-xs text-muted-foreground mt-0.5 truncate">{sub}</p>}
      </CardContent>
    </Card>
  )
}

function WorkspaceRow({
  icon: Icon,
  title,
  desc,
  onClick,
}: {
  icon: React.ElementType
  title: string
  desc: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group w-full flex items-center gap-3 rounded-lg px-3 py-3 text-left hover:bg-accent transition-colors"
    >
      <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 transition-transform group-hover:scale-105">
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold leading-tight">{title}</p>
        <p className="text-xs text-muted-foreground truncate mt-0.5">{desc}</p>
      </div>
      <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0 transition-transform group-hover:translate-x-0.5" />
    </button>
  )
}

function TabButton({
  active,
  icon: Icon,
  label,
  onClick,
}: {
  active: boolean
  icon: React.ElementType
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-center justify-center gap-1 text-xs font-semibold transition-colors ${
        active ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
      }`}
    >
      <span
        className={`flex items-center justify-center rounded-full px-4 py-1 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          active ? 'bg-primary/12 scale-105' : 'scale-100'
        }`}
      >
        <Icon className="h-4 w-4" />
      </span>
      {label}
    </button>
  )
}
