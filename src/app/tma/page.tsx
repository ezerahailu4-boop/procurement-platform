"use client"

import Script from 'next/script'
import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { getWebApp, getInitData, getTelegramUser, type TelegramUser } from '@/lib/tma/webapp'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import {
  LayoutDashboard,
  Users,
  Building2,
  ShieldCheck,
  Bell,
  LogOut,
  ArrowRight,
  User as UserIcon,
  LogIn,
  Send,
} from 'lucide-react'

interface PlatformUser {
  id: string
  companyId: string
  fullName: string
  email: string
  role: string
  telegramLinked: boolean
}

interface CompanyInfo {
  id: string
  name: string
  status: string
  type: string
}

export default function TMAPage() {
  const router = useRouter()
  const [scriptLoaded, setScriptLoaded] = useState(false)
  const [isReady, setIsReady] = useState(false)
  const [tgUser, setTgUser] = useState<TelegramUser | null>(null)
  const [platformUser, setPlatformUser] = useState<PlatformUser | null>(null)
  const [company, setCompany] = useState<CompanyInfo | null>(null)
  const [activeUsers, setActiveUsers] = useState<number>(0)
  const [linkCode, setLinkCode] = useState('')
  const [authError, setAuthError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const getAppOrigin = () =>
    (typeof window !== 'undefined' && window.location.origin) ||
    process.env.NEXT_PUBLIC_APP_URL ||
    ''

  const loadStats = useCallback(async () => {
    try {
      const res = await fetch('/api/dashboard/stats')
      if (res.ok) {
        const data = await res.json()
        setActiveUsers(data.stats?.activeUsers ?? 0)
        if (data.company) setCompany(data.company)
      }
    } catch {
      // Ignore stats error in mini app
    }
  }, [])

  const authenticateWithTelegram = useCallback(
    async (code?: string) => {
      const initData = getInitData()
      if (!initData) return

      setSubmitting(true)
      setAuthError('')
      try {
        const res = await fetch('/api/auth/telegram', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ initData, code }),
        })

        const data = await res.json()
        if (res.ok) {
          setPlatformUser(data.user)
          setCompany(data.company)
          setLinkCode('')
          await loadStats()
        } else if (res.status !== 404 || code) {
          setAuthError(data.error || 'Authentication failed')
        }
      } catch {
        if (code) setAuthError('Network error. Please try again.')
      } finally {
        setSubmitting(false)
      }
    },
    [loadStats]
  )

  useEffect(() => {
    const wa = getWebApp()
    if (wa) {
      wa.ready()
      wa.expand()
      document.documentElement.classList.toggle('dark', wa.colorScheme === 'dark')
      setTgUser(getTelegramUser() ?? null)
      const onThemeChange = () => {
        const current = getWebApp()
        if (current) {
          document.documentElement.classList.toggle('dark', current.colorScheme === 'dark')
        }
      }
      wa.onEvent('themeChanged', onThemeChange)
      setIsReady(true)
      authenticateWithTelegram()
      return () => {
        wa.offEvent('themeChanged', onThemeChange)
      }
    } else if (scriptLoaded) {
      setIsReady(true)
    }
  }, [scriptLoaded, authenticateWithTelegram])

  // Fallback so the page doesn't stay stuck loading outside Telegram
  useEffect(() => {
    const timer = setTimeout(() => setIsReady(true), 800)
    return () => clearTimeout(timer)
  }, [])

  const openExternal = (path: string) => {
    const url = `${getAppOrigin()}${path}`
    const wa = getWebApp()
    if (wa?.openLink) {
      wa.openLink(url)
    } else {
      router.push(path)
    }
  }

  const handleLogout = async () => {
    setSubmitting(true)
    try {
      await fetch('/api/auth/login', { method: 'DELETE' })
      setPlatformUser(null)
      setCompany(null)
      setActiveUsers(0)
    } finally {
      setSubmitting(false)
    }
  }

  if (!isReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
      </div>
    )
  }

  const hasInitData = !!getInitData()

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <Script
        src="https://telegram.org/js/telegram-web-app.js"
        strategy="afterInteractive"
        onLoad={() => setScriptLoaded(true)}
      />

      <header className="flex items-center justify-between border-b px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <span className="font-bold text-base">Procurement</span>
        </div>
        {getWebApp() && (
          <Button variant="ghost" size="sm" onClick={() => getWebApp()?.close()}>
            Close
          </Button>
        )}
      </header>

      <main className="flex-1 p-4 space-y-4 max-w-lg mx-auto w-full">
        {!platformUser ? (
          <>
            <Card>
              <CardHeader className="text-center">
                <div className="mx-auto mb-2 h-12 w-12 rounded-xl bg-muted flex items-center justify-center">
                  <Send className="h-6 w-6 text-primary" />
                </div>
                <CardTitle>Welcome to Procurement</CardTitle>
                <CardDescription>
                  Connect your Telegram account to manage your company workspace on the go.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {hasInitData && tgUser ? (
                  <form
                    className="space-y-3"
                    onSubmit={(e) => {
                      e.preventDefault()
                      if (linkCode.trim()) authenticateWithTelegram(linkCode.trim())
                    }}
                  >
                    <div className="space-y-1.5">
                      <Label htmlFor="linkCode">One-time Telegram linking code</Label>
                      <Input
                        id="linkCode"
                        value={linkCode}
                        onChange={(e) => setLinkCode(e.target.value)}
                        placeholder="Paste code from platform Settings"
                        className="font-mono"
                      />
                    </div>
                    {authError && (
                      <p className="text-sm text-destructive">{authError}</p>
                    )}
                    <Button
                      type="submit"
                      className="w-full"
                      disabled={submitting || !linkCode.trim()}
                    >
                      {submitting ? 'Linking...' : 'Link & Sign In'}
                    </Button>
                    <p className="text-xs text-muted-foreground text-center">
                      Telegram ID: {tgUser.id}
                    </p>
                  </form>
                ) : (
                  <div className="space-y-3">
                    <Button className="w-full gap-2" onClick={() => openExternal('/auth/login')}>
                      <LogIn className="h-4 w-4" />
                      Sign In
                    </Button>
                    <Separator />
                    <Button
                      variant="outline"
                      className="w-full gap-2"
                      onClick={() => openExternal('/auth/register')}
                    >
                      <UserIcon className="h-4 w-4" />
                      Register Company
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">What you can do</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <FeatureRow
                  icon={ShieldCheck}
                  title="Company Verification"
                  desc="View verification status and licence details"
                />
                <FeatureRow
                  icon={Users}
                  title="User Management"
                  desc="Invite and manage team members and roles"
                />
                <FeatureRow
                  icon={Bell}
                  title="Instant Alerts"
                  desc="Receive notifications directly in Telegram"
                />
              </CardContent>
            </Card>
          </>
        ) : (
          <>
            <Card>
              <CardContent className="p-4 flex items-center gap-3">
                <div className="h-10 w-10 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                  <UserIcon className="h-5 w-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold truncate">{platformUser.fullName}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {company?.name || 'Workspace'} • {platformUser.role}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Sign out"
                  onClick={handleLogout}
                  disabled={submitting}
                >
                  <LogOut className="h-4 w-4" />
                </Button>
              </CardContent>
            </Card>

            <div className="grid grid-cols-2 gap-3">
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs text-muted-foreground">Active Users</p>
                  <p className="text-2xl font-bold mt-1">{activeUsers}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs text-muted-foreground">Telegram</p>
                  <p className="text-sm font-semibold text-green-600 mt-2">
                    {platformUser.telegramLinked ? 'Linked' : 'Not linked'}
                  </p>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardContent className="p-2 space-y-1">
                <MenuButton icon={LayoutDashboard} title="Dashboard" onClick={() => router.push('/dashboard')} />
                <MenuButton icon={Users} title="Team Members" onClick={() => router.push('/users')} />
                <MenuButton icon={Building2} title="Company Info" onClick={() => router.push('/companies')} />
                <MenuButton icon={ShieldCheck} title="Supplier Profile" onClick={() => router.push('/supplier')} />
                <MenuButton icon={Bell} title="Activity Log" onClick={() => router.push('/notifications')} />
                <MenuButton icon={Send} title="Telegram Settings" onClick={() => router.push('/telegram-link')} />
              </CardContent>
            </Card>
          </>
        )}
      </main>

      <footer className="border-t py-3 text-center text-xs text-muted-foreground">
        Procurement Platform • Telegram Mini App
      </footer>
    </div>
  )
}

function FeatureRow({
  icon: Icon,
  title,
  desc,
}: {
  icon: React.ElementType
  title: string
  desc: string
}) {
  return (
    <div className="flex items-start gap-3">
      <Icon className="h-4 w-4 text-primary shrink-0 mt-0.5" />
      <div>
        <p className="font-medium">{title}</p>
        <p className="text-xs text-muted-foreground">{desc}</p>
      </div>
    </div>
  )
}

function MenuButton({
  icon: Icon,
  title,
  onClick,
}: {
  icon: React.ElementType
  title: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-accent transition-colors text-left"
    >
      <Icon className="h-4 w-4 text-primary shrink-0" />
      <span className="flex-1">{title}</span>
      <ArrowRight className="h-4 w-4 text-muted-foreground" />
    </button>
  )
}
