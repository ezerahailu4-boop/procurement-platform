"use client"

import { useEffect, useState } from 'react'
import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useSession } from '@/hooks/use-session'
import { useToast } from '@/components/ui/toaster'
import {
  Users,
  ShieldCheck,
  Activity,
  Tag,
  Building2,
  Send,
  ArrowUpRight,
  CheckCircle2,
  Clock,
} from 'lucide-react'

interface DashboardStats {
  company: { id: string; name: string; status: string; type: string; createdAt: string } | null
  stats: {
    totalUsers: number
    activeUsers: number
    telegramLinked: number
    recentActivity: number
  }
}

interface ActivityLogItem {
  id: string
  action: string
  entity: string
  channel: string
  createdAt: string
  user: { fullName: string; email: string } | null
}

const STATUS_BADGE: Record<string, string> = {
  ACTIVE: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
  PENDING: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/20',
  REJECTED: 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/20',
  SUSPENDED: 'bg-zinc-500/15 text-zinc-700 dark:text-zinc-300 border-zinc-500/20',
}

export default function DashboardPage() {
  const { user } = useSession()
  const { toast } = useToast()
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [recentLogs, setRecentLogs] = useState<ActivityLogItem[]>([])
  const [supplierProfileComplete, setSupplierProfileComplete] = useState(true)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const loadDashboard = async () => {
      try {
        const [statsRes, logsRes, meRes] = await Promise.all([
          fetch('/api/dashboard/stats'),
          fetch('/api/activity-logs?limit=6'),
          fetch('/api/auth/me'),
        ])

        if (statsRes.ok) {
          setStats(await statsRes.json())
        } else {
          toast({ title: 'Error', description: 'Failed to load dashboard data' })
        }

        if (logsRes.ok) {
          setRecentLogs(await logsRes.json())
        }

        if (meRes.ok) {
          const me = await meRes.json()
          if (typeof me.supplierProfileComplete === 'boolean') {
            setSupplierProfileComplete(me.supplierProfileComplete)
          }
        }
      } catch {
        toast({ title: 'Error', description: 'Something went wrong' })
      } finally {
        setLoading(false)
      }
    }

    loadDashboard()
  }, [toast])

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-32 rounded-2xl bg-card border animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-2xl bg-card border animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-2 h-64 rounded-2xl bg-card border animate-pulse" />
          <div className="lg:col-span-3 h-64 rounded-2xl bg-card border animate-pulse" />
        </div>
      </div>
    )
  }

  if (!stats) {
    return (
      <div className="rounded-2xl border border-destructive/40 bg-destructive/10 p-6">
        <h3 className="text-base font-semibold text-destructive">Unable to load dashboard</h3>
        <p className="text-sm text-destructive/80 mt-1">
          Please check your connection and try refreshing.
        </p>
        <Button variant="outline" size="sm" className="mt-4" onClick={() => window.location.reload()}>
          Refresh page
        </Button>
      </div>
    )
  }

  const companyStatus = stats.company?.status ?? 'PENDING'

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-600 to-slate-900 p-6 sm:p-8 text-white shadow-md">
        <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-sky-400/20 blur-3xl pointer-events-none" />
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold mb-3">
              {companyStatus === 'ACTIVE' ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
              ) : (
                <Clock className="h-3.5 w-3.5 text-amber-300" />
              )}
              {stats.company?.type || 'COMPANY'} • {companyStatus}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Welcome back, {user?.fullName || 'Team Member'}
            </h1>
            <p className="text-sm text-blue-100 mt-1">
              {stats.company?.name || 'Your company workspace'} — live overview of team access and activity.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link href="/users" className="no-underline hover:no-underline">
              <Button className="bg-white text-blue-700 hover:bg-blue-50 font-semibold rounded-xl gap-1.5">
                <Users className="h-4 w-4" />
                Manage Team
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <MetricCard
          label="Company Status"
          value={companyStatus}
          meta={stats.company?.type || 'COMPANY'}
          badgeClass={STATUS_BADGE[companyStatus] || STATUS_BADGE.PENDING}
          icon={Building2}
        />
        <MetricCard
          label="Active Users"
          value={stats.stats.activeUsers}
          meta={`${stats.stats.totalUsers} total team members`}
          icon={Users}
        />
        <MetricCard
          label="Telegram Linked"
          value={stats.stats.telegramLinked}
          meta={user?.telegramLinked ? 'Your account is linked' : 'Link your account'}
          icon={Send}
        />
        <MetricCard
          label="Activity Events"
          value={stats.stats.recentActivity}
          meta="Tracked in audit log"
          icon={Activity}
        />
      </div>

      {/* First-login Supplier Profile Prompt */}
      {stats.company?.type === 'SUPPLIER' && !supplierProfileComplete && (
        <div className="rounded-2xl border border-amber-300 dark:border-amber-500/30 bg-amber-50/80 dark:bg-amber-500/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-semibold text-sm">Complete your supplier profile</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Add your categories, logo, proforma prefix, delivery options, and payment term so buyers can work with you.
              </p>
            </div>
          </div>
          <Link href="/supplier" className="no-underline hover:no-underline shrink-0">
            <Button size="sm" className="rounded-xl bg-amber-600 text-white hover:bg-amber-700 gap-1.5">
              Complete Profile
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      )}

      {/* Telegram Prompt (only when not linked) */}
      {!user?.telegramLinked && (
        <div className="rounded-2xl border border-blue-200 dark:border-blue-500/30 bg-blue-50/70 dark:bg-blue-500/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <Send className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-semibold text-sm">Connect Telegram for instant alerts</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Link your account to @tafprocurementbot to get notifications and use the mobile Mini App.
              </p>
            </div>
          </div>
          <Link href="/telegram-link" className="no-underline hover:no-underline shrink-0">
            <Button size="sm" className="rounded-xl bg-blue-600 text-white hover:bg-blue-700 gap-1.5">
              Link Telegram
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      )}

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <Card className="lg:col-span-2 rounded-2xl shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Quick Actions</CardTitle>
            <CardDescription>Jump straight to common tasks</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3">
            <ActionTile href="/users" icon={Users} title="Users" desc="Roles & invites" />
            <ActionTile href="/companies" icon={Building2} title="Company" desc="Verification info" />
            <ActionTile href="/supplier" icon={ShieldCheck} title="Supplier" desc="Logo & terms" />
            <ActionTile href="/categories" icon={Tag} title="Categories" desc="Products & units" />
          </CardContent>
        </Card>

        <Card className="lg:col-span-3 rounded-2xl shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base">Recent Activity</CardTitle>
              <CardDescription>Latest audit events in your company</CardDescription>
            </div>
            <Link href="/notifications" className="text-xs font-semibold text-primary">
              View all
            </Link>
          </CardHeader>
          <CardContent>
            {recentLogs.length === 0 ? (
              <div className="rounded-xl border border-dashed py-10 text-center text-sm text-muted-foreground">
                No activity recorded yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {recentLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center gap-3 rounded-xl border bg-background px-3.5 py-2.5"
                  >
                    <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <Activity className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">
                        {log.action.replaceAll('_', ' ')}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {log.user?.fullName || 'System'} • {new Date(log.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <span className="rounded-md bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground shrink-0">
                      {log.channel}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function MetricCard({
  label,
  value,
  meta,
  icon: Icon,
  badgeClass,
}: {
  label: string
  value: string | number
  meta: string
  icon: React.ElementType
  badgeClass?: string
}) {
  return (
    <Card className="rounded-2xl shadow-sm hover:shadow-md transition-shadow">
      <CardContent className="p-5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground">{label}</span>
          <div className="h-8 w-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <Icon className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-3">
          {badgeClass ? (
            <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-sm font-bold ${badgeClass}`}>
              {value}
            </span>
          ) : (
            <p className="text-2xl font-bold tracking-tight">{value}</p>
          )}
        </div>
        <p className="text-xs text-muted-foreground mt-1.5">{meta}</p>
      </CardContent>
    </Card>
  )
}

function ActionTile({
  href,
  icon: Icon,
  title,
  desc,
}: {
  href: string
  icon: React.ElementType
  title: string
  desc: string
}) {
  return (
    <Link href={href} className="no-underline hover:no-underline group">
      <div className="h-full rounded-xl border bg-background p-4 hover:border-primary/50 hover:bg-accent/50 transition-all">
        <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
          <Icon className="h-4 w-4" />
        </div>
        <p className="text-sm font-semibold text-foreground">{title}</p>
        <p className="text-xs text-muted-foreground mt-0.5">{desc}</p>
      </div>
    </Link>
  )
}
