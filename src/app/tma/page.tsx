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
  CheckCircle2,
  X,
  ClipboardPaste,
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

const STATUS_BADGE: Record<string, string> = {
  ACTIVE: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
  PENDING: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/20',
  REJECTED: 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/20',
  SUSPENDED: 'bg-zinc-500/15 text-zinc-700 dark:text-zinc-300 border-zinc-500/20',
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
      wa.setHeaderColor?.(isDark ? '#09090b' : '#ffffff')
      wa.setBackgroundColor?.(isDark ? '#09090b' : '#f8fafc')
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
          // Expected for first-time unlinked Telegram users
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
      if (scriptLoaded) setIsReady(true)
      return
    }

    wa.ready()
    wa.expand()
    syncTelegramChrome()
    wa.onEvent('themeChanged', syncTelegramChrome)

    const initStr = getInitData()
    setHasInitData(Boolean(initStr))
    setTgUser(getTelegramUser() ?? null)
    setIsReady(true)

    if (initStr) {
      authenticateWithTelegram()
    }

    return () => {
      wa.offEvent('themeChanged', syncTelegramChrome)
    }
  }, [scriptLoaded, syncTelegramChrome, authenticateWithTelegram])

  // Graceful fallback outside Telegram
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
      <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 p-4 space-y-4">
        <Script
          src="https://telegram.org/js/telegram-web-app.js"
          strategy="afterInteractive"
          onLoad={() => setScriptLoaded(true)}
        />
        <div className="flex items-center gap-3 pt-2">
          <div className="h-9 w-9 rounded-xl bg-muted animate-pulse" />
          <div className="space-y-1.5 flex-1">
            <div className="h-4 w-32 rounded bg-muted animate-pulse" />
            <div className="h-3 w-20 rounded bg-muted animate-pulse" />
          </div>
        </div>
        <div className="h-28 rounded-2xl bg-muted animate-pulse" />
        <div className="grid grid-cols-2 gap-3">
          <div className="h-24 rounded-2xl bg-muted animate-pulse" />
          <div className="h-24 rounded-2xl bg-muted animate-pulse" />
        </div>
        <div className="h-44 rounded-2xl bg-muted animate-pulse" />
      </div>
    )
  }

  const statusClass =
    STATUS_BADGE[company?.status || 'PENDING'] || STATUS_BADGE.PENDING

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 text-foreground flex flex-col">
      <Script
        src="https://telegram.org/js/telegram-web-app.js"
        strategy="afterInteractive"
        onLoad={() => setScriptLoaded(true)}
      />

      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur-md">
        <div className="flex h-14 items-center justify-between px-4 max-w-lg mx-auto w-full">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold leading-tight truncate">
                {company?.name || 'TAF Procurement'}
              </p>
              <p className="text-[11px] text-muted-foreground leading-tight">
                {platformUser ? 'Mini App Workspace' : 'B2B Procurement'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {platformUser && (
              <button
                type="button"
                onClick={() => {
                  hapticTap()
                  loadWorkspaceData()
                }}
                className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-accent"
                aria-label="Refresh data"
              >
                <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
            )}
            {getWebApp() && (
              <button
                type="button"
                onClick={() => getWebApp()?.close()}
                className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-accent"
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
          <div className="space-y-4">
            {/* Hero Banner */}
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-600 to-slate-900 p-5 text-white shadow-md">
              <div className="absolute -right-12 -top-12 h-36 w-36 rounded-full bg-sky-400/25 blur-2xl pointer-events-none" />
              <div className="relative">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-medium mb-3">
                  <Send className="h-3 w-3" />
                  Telegram Mini App
                </div>
                <h1 className="text-xl font-bold tracking-tight">
                  {tgUser?.first_name
                    ? `Welcome, ${tgUser.first_name}`
                    : 'TAF Procurement'}
                </h1>
                <p className="text-sm text-blue-100 mt-1">
                  Manage verified companies, team roles, and live procurement activity right from Telegram.
                </p>
              </div>
            </div>

            {hasInitData && tgUser ? (
              <Card className="rounded-2xl shadow-sm">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Connect your account</CardTitle>
                  <CardDescription>
                    Sign in once to permanently link Telegram ID{' '}
                    <span className="font-mono text-foreground">{tgUser.id}</span>
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Segmented mode switcher */}
                  <div className="grid grid-cols-2 rounded-xl bg-muted p-1">
                    <button
                      type="button"
                      onClick={() => {
                        hapticTap()
                        setLinkMode('login')
                        setAuthError('')
                      }}
                      className={`rounded-lg py-2 text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
                        linkMode === 'login'
                          ? 'bg-background text-foreground shadow-sm'
                          : 'text-muted-foreground'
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
                      className={`rounded-lg py-2 text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
                        linkMode === 'code'
                          ? 'bg-background text-foreground shadow-sm'
                          : 'text-muted-foreground'
                      }`}
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      One-Time Code
                    </button>
                  </div>

                  {linkMode === 'login' ? (
                    <form
                      className="space-y-3"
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
                        <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                          {authError}
                        </div>
                      )}
                      <Button
                        type="submit"
                        className="w-full rounded-xl h-11 font-semibold"
                        disabled={submitting || !email.trim() || !password}
                      >
                        {submitting ? 'Connecting...' : 'Sign In & Link Telegram'}
                      </Button>
                    </form>
                  ) : (
                    <form
                      className="space-y-3"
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
                        <p className="text-[11px] text-muted-foreground">
                          Find your code on the website under Settings → Telegram Linking.
                        </p>
                      </div>
                      {authError && (
                        <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                          {authError}
                        </div>
                      )}
                      <Button
                        type="submit"
                        className="w-full rounded-xl h-11 font-semibold"
                        disabled={submitting || !linkCode.trim()}
                      >
                        {submitting ? 'Linking...' : 'Link Account'}
                      </Button>
                    </form>
                  )}

                  <div className="pt-1 border-t flex items-center justify-between text-xs text-muted-foreground">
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
              <Card className="rounded-2xl shadow-sm">
                <CardHeader>
                  <CardTitle className="text-base">Open inside Telegram</CardTitle>
                  <CardDescription>
                    For instant one-tap sign-in, launch this Mini App from @tafprocurementbot in Telegram.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  <Button
                    className="w-full rounded-xl h-11 gap-2"
                    onClick={() => window.open('https://t.me/tafprocurementbot', '_blank')}
                  >
                    <Send className="h-4 w-4" />
                    Open @tafprocurementbot
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full rounded-xl h-11 gap-2"
                    onClick={() => openExternal('/auth/login')}
                  >
                    <LogIn className="h-4 w-4" />
                    Sign In on Web
                  </Button>
                  <Button
                    variant="ghost"
                    className="w-full rounded-xl h-10 text-sm"
                    onClick={() => openExternal('/auth/register')}
                  >
                    Register a Company
                  </Button>
                </CardContent>
              </Card>
            )}

            {/* Feature Pills */}
            <div className="grid grid-cols-3 gap-2.5">
              <FeatureTile icon={Building2} label="Verified Companies" />
              <FeatureTile icon={Users} label="Team Roles" />
              <FeatureTile icon={Bell} label="Instant Alerts" />
            </div>
          </div>
        ) : tab === 'home' ? (
          <div className="space-y-4">
            {/* Greeting & Status Banner */}
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-600 to-slate-900 p-5 text-white shadow-md">
              <div className="absolute -right-12 -top-12 h-36 w-36 rounded-full bg-sky-400/25 blur-2xl pointer-events-none" />
              <div className="relative flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-blue-100">Welcome back</p>
                  <h1 className="text-xl font-bold tracking-tight mt-0.5">
                    {platformUser.fullName}
                  </h1>
                  <p className="text-xs text-blue-100 mt-1">
                    {company?.type || 'COMPANY'} • {platformUser.role.replaceAll('_', ' ')}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold">
                  <CheckCircle2 className="h-3 w-3" />
                  {company?.status || 'ACTIVE'}
                </span>
              </div>
            </div>

            {/* KPI Grid */}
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
              />
              <StatTile
                label="Activity Events"
                value={stats?.recentActivity ?? 0}
                sub="logged"
                icon={Activity}
              />
              <StatTile
                label="Company"
                value={company?.status ?? 'ACTIVE'}
                sub={company?.type ?? ''}
                icon={Building2}
              />
            </div>

            {/* Recent Activity */}
            <Card className="rounded-2xl shadow-sm">
              <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-sm font-semibold">Recent Activity</CardTitle>
                <button
                  type="button"
                  onClick={() => navigate('/notifications')}
                  className="text-xs font-medium text-primary"
                >
                  See all
                </button>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {recentLogs.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-3 text-center">
                    No activity recorded yet.
                  </p>
                ) : (
                  recentLogs.map((log) => (
                    <div
                      key={log.id}
                      className="flex items-center gap-3 rounded-xl bg-muted/50 px-3 py-2.5"
                    >
                      <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <Activity className="h-3.5 w-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold truncate">
                          {log.action.replaceAll('_', ' ')}
                        </p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {log.user?.fullName || 'System'} • {log.channel}
                        </p>
                      </div>
                      <span className="text-[10px] text-muted-foreground shrink-0">
                        {new Date(log.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        ) : tab === 'workspace' ? (
          <div className="space-y-3">
            <h2 className="text-base font-bold px-1">Workspace</h2>
            <Card className="rounded-2xl shadow-sm overflow-hidden">
              <CardContent className="p-1.5 divide-y">
                <WorkspaceRow
                  icon={LayoutDashboard}
                  title="Dashboard"
                  desc="Overview & company status"
                  onClick={() => navigate('/dashboard')}
                />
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
          <div className="space-y-4">
            <Card className="rounded-2xl shadow-sm">
              <CardContent className="p-5 flex items-center gap-3.5">
                <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0">
                  <UserIcon className="h-6 w-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-base truncate">{platformUser.fullName}</p>
                  <p className="text-xs text-muted-foreground truncate">{platformUser.email}</p>
                  <div className="flex items-center gap-2 mt-1.5">
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${statusClass}`}>
                      {company?.status || 'ACTIVE'}
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                      Telegram Linked
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Role &amp; Permissions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <p className="text-xs text-muted-foreground">
                  Role: <span className="font-semibold text-foreground">{platformUser.role}</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(platformUser.permissions.length > 0
                    ? platformUser.permissions
                    : [platformUser.role]
                  ).map((perm) => (
                    <span
                      key={perm}
                      className="rounded-md border bg-muted/60 px-2 py-0.5 text-[11px] font-medium"
                    >
                      {perm}
                    </span>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl shadow-sm overflow-hidden">
              <CardContent className="p-1.5 divide-y">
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
              className="w-full rounded-xl h-11 text-destructive border-destructive/30 hover:bg-destructive/10 gap-2"
              onClick={handleLogout}
              disabled={submitting}
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </Button>
          </div>
        )}
      </main>

      {/* Bottom Tab Navigation (authenticated) */}
      {platformUser && (
        <nav className="fixed bottom-0 inset-x-0 z-30 border-t bg-background/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]">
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
    <div className="rounded-2xl border bg-background p-3 text-center space-y-1.5">
      <div className="mx-auto h-8 w-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
        <Icon className="h-4 w-4" />
      </div>
      <p className="text-[11px] font-medium leading-tight">{label}</p>
    </div>
  )
}

function StatTile({
  label,
  value,
  sub,
  icon: Icon,
}: {
  label: string
  value: string | number
  sub: string
  icon: React.ElementType
}) {
  return (
    <Card className="rounded-2xl shadow-sm">
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-muted-foreground">{label}</span>
          <Icon className="h-4 w-4 text-primary" />
        </div>
        <p className="text-xl font-bold tracking-tight mt-2 truncate">{value}</p>
        {sub && <p className="text-[11px] text-muted-foreground mt-0.5 truncate">{sub}</p>}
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
      className="w-full flex items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-accent transition-colors"
    >
      <div className="h-9 w-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold leading-tight">{title}</p>
        <p className="text-[11px] text-muted-foreground truncate mt-0.5">{desc}</p>
      </div>
      <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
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
      className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
        active ? 'text-primary' : 'text-muted-foreground'
      }`}
    >
      <span
        className={`flex items-center justify-center rounded-full px-4 py-1 transition-colors ${
          active ? 'bg-primary/10' : ''
        }`}
      >
        <Icon className="h-4 w-4" />
      </span>
      {label}
    </button>
  )
}
