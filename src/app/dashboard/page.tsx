"use client"

import { useEffect, useState } from 'react'
import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useSession } from '@/hooks/use-session'
import { useToast } from '@/components/ui/toaster'
import { getStatusBadgeClass } from '@/lib/status'
import { NumberTicker } from '@/components/affectui/number-ticker'
import { Skeleton } from '@/components/affectui/shimmer-loader'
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
        <div className="rounded-xl border bg-card p-6 sm:p-7 space-y-3">
          <Skeleton width={120} height={18} radius={999} />
          <Skeleton width="42%" height={30} radius={8} />
          <Skeleton width="58%" height={14} radius={6} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="rounded-2xl border bg-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <Skeleton width={90} height={12} radius={6} />
                <Skeleton width={32} height={32} radius={10} />
              </div>
              <Skeleton width={64} height={28} radius={8} />
              <Skeleton width="70%" height={12} radius={6} />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-2 rounded-2xl border bg-card p-6 space-y-4">
            <Skeleton width={120} height={18} radius={6} />
            <div className="grid grid-cols-2 gap-3">
              {[1, 2, 3, 4].map((n) => (
                <Skeleton key={n} height={88} radius={12} />
              ))}
            </div>
          </div>
          <div className="lg:col-span-3 rounded-2xl border bg-card p-6 space-y-3">
            <Skeleton width={140} height={18} radius={6} />
            {[1, 2, 3, 4].map((n) => (
              <Skeleton key={n} height={54} radius={12} />
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (!stats) {
    return (
      <div className="rounded-2xl border border-destructive/35 bg-destructive/10 p-6">
        <h3 className="text-base font-semibold text-destructive">Unable to load dashboard</h3>
        <p className="text-sm text-muted-foreground mt-1">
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
      {/* Calm Executive Header */}
      <div className="relative overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="taf-stripe h-[3px] w-full" aria-hidden />
        <div className="relative p-6 sm:p-7">
          <div className="absolute inset-0 bg-hero-glow opacity-80 pointer-events-none" />
          <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getStatusBadgeClass(companyStatus)}`}
              >
                {companyStatus === 'ACTIVE' ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : (
                  <Clock className="h-3 w-3" />
                )}
                {companyStatus}
              </span>
              <span className="rounded-full border bg-background/80 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                {stats.company?.type || 'COMPANY'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Welcome back, {user?.fullName || 'Team Member'}
            </h1>
            <p className="text-sm text-muted-foreground">
              {stats.company?.name || 'Your company workspace'} — live overview of team access and audit activity.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link href="/companies" className="no-underline hover:no-underline">
              <Button variant="outline" size="sm" className="gap-1.5">
                <Building2 className="h-4 w-4" />
                Company
              </Button>
            </Link>
            <Link href="/users" className="no-underline hover:no-underline">
              <Button variant="brand" size="sm" className="gap-1.5">
                <Users className="h-4 w-4" />
                Manage Team
              </Button>
            </Link>
          </div>
        </div>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <MetricCard
          label="Company Status"
          value={companyStatus}
          meta={stats.company?.type || 'COMPANY'}
          badgeClass={getStatusBadgeClass(companyStatus)}
          icon={Building2}
          tone="primary"
        />
        <MetricCard
          label="Active Users"
          value={stats.stats.activeUsers}
          meta={`${stats.stats.totalUsers} total team members`}
          icon={Users}
          tone="success"
        />
        <MetricCard
          label="Telegram Linked"
          value={stats.stats.telegramLinked}
          meta={user?.telegramLinked ? 'Your account is linked' : 'Link your account'}
          icon={Send}
          tone="info"
        />
        <MetricCard
          label="Activity Events"
          value={stats.stats.recentActivity}
          meta="Tracked in audit log"
          icon={Activity}
          tone="primary"
        />
      </div>

      {/* First-login Supplier Profile Prompt */}
      {stats.company?.type === 'SUPPLIER' && !supplierProfileComplete && (
        <div className="rounded-2xl border border-warning/35 bg-warning/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-warning text-warning-foreground flex items-center justify-center shrink-0">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-foreground">Complete your supplier profile</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Add your categories, logo, proforma prefix, delivery options, and payment term so buyers can work with you.
              </p>
            </div>
          </div>
          <Link href="/supplier" className="no-underline hover:no-underline shrink-0">
            <Button size="sm" className="bg-warning text-warning-foreground hover:opacity-95 gap-1.5">
              Complete Profile
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      )}

      {/* Telegram Prompt (only when not linked) */}
      {!user?.telegramLinked && (
        <div className="rounded-2xl border border-info/30 bg-info/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-info text-info-foreground flex items-center justify-center shrink-0">
              <Send className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-foreground">Connect Telegram for instant alerts</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Link your account to @tafprocurementbot to get notifications and use the mobile Mini App.
              </p>
            </div>
          </div>
          <Link href="/telegram-link" className="no-underline hover:no-underline shrink-0">
            <Button size="sm" className="bg-info text-info-foreground hover:opacity-95 gap-1.5">
              Link Telegram
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      )}

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <Card className="lg:col-span-2">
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

        <Card className="lg:col-span-3">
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
              <div className="space-y-2">
                {recentLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center gap-3 rounded-xl border border-border/70 bg-background/70 px-3.5 py-2.5 transition-colors hover:bg-muted/40"
                  >
                    <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <Activity className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">
                        {log.action.replaceAll('_', ' ')}
                      </p>
                      <p className="text-xs text-muted-foreground truncate tabular-nums">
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

const ICON_TONE = {
  primary: 'bg-primary/10 text-primary',
  success: 'bg-success/12 text-success',
  info: 'bg-info/12 text-info',
}

function MetricCard({
  label,
  value,
  meta,
  icon: Icon,
  badgeClass,
  tone = 'primary',
}: {
  label: string
  value: string | number
  meta: string
  icon: React.ElementType
  badgeClass?: string
  tone?: keyof typeof ICON_TONE
}) {
  return (
    <Card className="taf-card-hover hover:border-primary/35">
      <CardContent className="p-5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground">{label}</span>
          <div className={`h-8 w-8 rounded-xl flex items-center justify-center ${ICON_TONE[tone]}`}>
            <Icon className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-3">
          {badgeClass ? (
            <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-sm font-bold ${badgeClass}`}>
              {value}
            </span>
          ) : typeof value === 'number' ? (
            <p className="text-2xl font-bold tracking-tight tabular-nums">
              <NumberTicker value={value} duration={850} />
            </p>
          ) : (
            <p className="text-2xl font-bold tracking-tight tabular-nums">{value}</p>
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
      <div className="h-full rounded-xl border border-border/80 bg-background/70 p-4 taf-card-hover hover:border-primary/40 hover:bg-accent/40">
        <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
          <Icon className="h-4 w-4" />
        </div>
        <p className="text-sm font-semibold text-foreground">{title}</p>
        <p className="text-xs text-muted-foreground mt-0.5">{desc}</p>
      </div>
    </Link>
  )
}
