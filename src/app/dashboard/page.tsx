"use client"

import { useEffect, useMemo, useState } from 'react'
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
  AlertCircle,
  Truck,
  FileText,
  Store,
  Package,
  ClipboardList,
} from 'lucide-react'

interface Stage3SupplierStats {
  kind: 'SUPPLIER'
  newRfqs: number
  awardsWaiting: number
  ordersToDeliver: number
  paymentsToConfirm: number
  expiredPrices: number
  avgRating: number | null
  reviewCount: number
  flagged90d: number
}

interface Stage3BuyerStats {
  kind: 'BUYER'
  waitingToSign: number
  waitingToAward: number
  openRfqs: number
  nextDeadline: string | null
  nextRfqNumber: string | null
  ordersOpen: number
  ordersClosed: number
  ordersCancelled: number
  lateOrders: number
  missingPaymentRef: number
}

interface DashboardStats {
  company: { id: string; name: string; status: string; type: string; createdAt: string } | null
  stats: {
    totalUsers: number
    activeUsers: number
    telegramLinked: number
    recentActivity: number
  }
  stage3?: Stage3SupplierStats | Stage3BuyerStats
}

interface SupplierProfileRecord {
  id: string
  categories: string
  logoUrl: string | null
  proformaPrefix: string
  deliveryOffered: boolean
  freeDeliveryAbove: number | null
  deliveryFee: number | null
  paymentTerm: string
}

interface CategoryItem {
  id: string
  name: string
}

interface ActivityLogItem {
  id: string
  action: string
  entity: string
  channel: string
  createdAt: string
  user: { fullName: string; email: string } | null
}

function getActivityMeta(action: string): {
  label: string
  icon: React.ElementType
  tone: string
} {
  const upper = action.toUpperCase()
  const label = upper
    .split('_')
    .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
    .join(' ')

  if (upper.includes('FAILED') || upper.includes('REJECTED') || upper.includes('SUSPEND')) {
    return { label, icon: AlertCircle, tone: 'bg-destructive/12 text-destructive' }
  }
  if (upper.includes('APPROVED') || upper.includes('LOGIN_SUCCESS') || upper.includes('SAVED')) {
    return { label, icon: CheckCircle2, tone: 'bg-success/12 text-success' }
  }
  if (upper.includes('TELEGRAM')) {
    return { label, icon: Send, tone: 'bg-info/12 text-info' }
  }
  if (upper.includes('COMPANY')) {
    return { label, icon: Building2, tone: 'bg-primary/10 text-primary' }
  }
  if (upper.includes('USER') || upper.includes('INVITE')) {
    return { label, icon: Users, tone: 'bg-primary/10 text-primary' }
  }
  return { label, icon: Activity, tone: 'bg-muted text-muted-foreground' }
}

function formatEtb(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '0'
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value)
}

export default function DashboardPage() {
  const { user } = useSession()
  const { toast } = useToast()
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [recentLogs, setRecentLogs] = useState<ActivityLogItem[]>([])
  const [supplierProfile, setSupplierProfile] = useState<SupplierProfileRecord | null>(null)
  const [categories, setCategories] = useState<CategoryItem[]>([])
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

        let companyType: string | undefined
        if (statsRes.ok) {
          const data: DashboardStats = await statsRes.json()
          setStats(data)
          companyType = data.company?.type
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
          companyType = companyType || me.company?.type
        }

        if (companyType === 'SUPPLIER') {
          const [supRes, catRes] = await Promise.all([
            fetch('/api/supplier'),
            fetch('/api/categories'),
          ])
          if (supRes.ok) {
            setSupplierProfile(await supRes.json())
          }
          if (catRes.ok) {
            setCategories(await catRes.json())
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

  const isSupplier = stats?.company?.type === 'SUPPLIER'

  const supplierCategoryNames = useMemo(() => {
    if (!supplierProfile?.categories) return []
    const map = new Map(categories.map((c) => [c.id, c.name]))
    return supplierProfile.categories
      .split(',')
      .filter(Boolean)
      .map((id) => map.get(id))
      .filter((n): n is string => Boolean(n))
  }, [supplierProfile, categories])

  const supplierReadiness = useMemo(() => {
    if (!isSupplier) return 100
    const checks = [
      stats?.company?.status === 'ACTIVE',
      Boolean(supplierProfile?.logoUrl),
      supplierCategoryNames.length > 0,
      Boolean(supplierProfile?.proformaPrefix),
      Boolean(supplierProfile?.paymentTerm) &&
        (!supplierProfile?.deliveryOffered ||
          (supplierProfile.freeDeliveryAbove != null && supplierProfile.deliveryFee != null)),
    ]
    return Math.round((checks.filter(Boolean).length / checks.length) * 100)
  }, [isSupplier, stats?.company?.status, supplierProfile, supplierCategoryNames.length])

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
  const year = new Date().getFullYear()

  return (
    <div className="space-y-6">
      {/* Executive Header */}
      <div className="relative overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="taf-stripe h-[3px] w-full" aria-hidden />
        <div className="relative p-6 sm:p-7">
          <div className="absolute inset-0 bg-hero-glow opacity-80 pointer-events-none" />
          <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getStatusBadgeClass(companyStatus)}`}
                >
                  {companyStatus === 'ACTIVE' ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <Clock className="h-3 w-3" />
                  )}
                  {companyStatus}
                </span>
                <span className="rounded-full border bg-background/80 px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                  {isSupplier ? 'VERIFIED SUPPLIER' : stats.company?.type || 'COMPANY'}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                Welcome back, {user?.fullName || 'Team Member'}
              </h1>
              <p className="text-sm text-muted-foreground">
                {isSupplier
                  ? `${stats.company?.name || 'Your storefront'} — manage your vendor profile, invoicing terms, and team readiness.`
                  : `${stats.company?.name || 'Your company workspace'} — live overview of team access and audit activity.`}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Link href="/companies" className="no-underline hover:no-underline">
                <Button variant="outline" size="sm" className="gap-1.5">
                  <Building2 className="h-4 w-4" />
                  {isSupplier ? 'My Company' : 'Company'}
                </Button>
              </Link>
              <Link href={isSupplier ? '/supplier' : '/users'} className="no-underline hover:no-underline">
                <Button variant="brand" size="sm" className="gap-1.5">
                  {isSupplier ? (
                    <>
                      <Store className="h-4 w-4" />
                      Edit Storefront
                    </>
                  ) : (
                    <>
                      <Users className="h-4 w-4" />
                      Manage Team
                    </>
                  )}
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Role-Specific KPI Row */}
      {isSupplier ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          <MetricCard
            label="Storefront Readiness"
            value={supplierReadiness}
            suffix="%"
            meta={supplierReadiness === 100 ? 'Ready for buyer RFQs' : 'Complete missing items'}
            icon={Store}
            tone={supplierReadiness === 100 ? 'success' : 'primary'}
          />
          <MetricCard
            label="Active Categories"
            value={supplierCategoryNames.length}
            meta={
              supplierCategoryNames.length > 0
                ? supplierCategoryNames.slice(0, 2).join(', ')
                : 'Select categories supplied'
            }
            icon={Tag}
            tone="primary"
          />
          <MetricCard
            label="Proforma Prefix"
            value={supplierProfile?.proformaPrefix || 'PI'}
            meta={`Sample: ${supplierProfile?.proformaPrefix || 'PI'}-${year}-0001`}
            icon={FileText}
            tone="info"
          />
          <MetricCard
            label="Delivery & Terms"
            value={supplierProfile?.deliveryOffered ? 'Delivery On' : 'Pickup Only'}
            meta={
              supplierProfile?.deliveryOffered
                ? `Free > ${formatEtb(supplierProfile.freeDeliveryAbove)} ETB`
                : supplierProfile?.paymentTerm === 'AFTER_DELIVERY'
                  ? 'Pay after delivery'
                  : 'Pay before delivery'
            }
            icon={Truck}
            tone="success"
          />
        </div>
      ) : (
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
      )}

      {/* Stage 3 Operational Cards */}
      {stats.stage3?.kind === 'SUPPLIER' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          <Link href="/rfqs" className="no-underline hover:no-underline">
            <MetricCard
              label="New RFQs"
              value={stats.stage3.newRfqs}
              meta="Open invitations to quote"
              icon={ClipboardList}
              tone="primary"
            />
          </Link>
          <Link href="/awards" className="no-underline hover:no-underline">
            <MetricCard
              label="Awards Waiting"
              value={stats.stage3.awardsWaiting}
              meta="Accept or decline (48h)"
              icon={CheckCircle2}
              tone={stats.stage3.awardsWaiting > 0 ? 'primary' : 'success'}
            />
          </Link>
          <Link href="/orders" className="no-underline hover:no-underline">
            <MetricCard
              label="Deliver & Confirm"
              value={`${stats.stage3.ordersToDeliver} / ${stats.stage3.paymentsToConfirm}`}
              meta="Orders to deliver / payments"
              icon={Truck}
              tone="info"
            />
          </Link>
          <Link href="/supplier/products" className="no-underline hover:no-underline">
            <MetricCard
              label="Rating & Health"
              value={stats.stage3.avgRating != null ? `${stats.stage3.avgRating} ★` : 'New'}
              meta={`${stats.stage3.flagged90d} flag(s)/90d • ${stats.stage3.expiredPrices} expired price(s)`}
              icon={AlertCircle}
              tone={stats.stage3.flagged90d >= 3 || stats.stage3.expiredPrices > 0 ? 'primary' : 'success'}
            />
          </Link>
        </div>
      ) : stats.stage3?.kind === 'BUYER' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          <Link href="/rfqs" className="no-underline hover:no-underline">
            <MetricCard
              label="Waiting for Me"
              value={stats.stage3.waitingToSign + stats.stage3.waitingToAward}
              meta={`${stats.stage3.waitingToSign} to sign • ${stats.stage3.waitingToAward} to award`}
              icon={Clock}
              tone={stats.stage3.waitingToSign + stats.stage3.waitingToAward > 0 ? 'primary' : 'success'}
            />
          </Link>
          <Link href="/rfqs?status=OPEN" className="no-underline hover:no-underline">
            <MetricCard
              label="Open RFQs"
              value={stats.stage3.openRfqs}
              meta={
                stats.stage3.nextDeadline
                  ? `Next: ${stats.stage3.nextRfqNumber} (${new Date(stats.stage3.nextDeadline).toLocaleDateString()})`
                  : 'No active deadlines'
              }
              icon={ClipboardList}
              tone="info"
            />
          </Link>
          <Link href="/orders" className="no-underline hover:no-underline">
            <MetricCard
              label="Orders & Late"
              value={`${stats.stage3.ordersOpen} open`}
              meta={`${stats.stage3.ordersClosed} closed • ${stats.stage3.lateOrders} late • ${stats.stage3.ordersCancelled} cancelled`}
              icon={Package}
              tone={stats.stage3.lateOrders > 0 ? 'primary' : 'success'}
            />
          </Link>
          <Link href="/orders?status=OPEN" className="no-underline hover:no-underline">
            <MetricCard
              label="Missing Payment Ref"
              value={stats.stage3.missingPaymentRef}
              meta="Advance (pay-before) orders only"
              icon={FileText}
              tone={stats.stage3.missingPaymentRef > 0 ? 'primary' : 'success'}
            />
          </Link>
        </div>
      ) : null}

      {/* First-login Supplier Profile Prompt */}
      {isSupplier && !supplierProfileComplete && (
        <div className="rounded-xl border border-warning/35 bg-warning/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-lg bg-warning text-warning-foreground flex items-center justify-center shrink-0">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-foreground">Complete your supplier storefront</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Add your categories, logo, proforma prefix, delivery options, and payment term so buyers can work with you.
              </p>
            </div>
          </div>
          <Link href="/supplier" className="no-underline hover:no-underline shrink-0">
            <Button size="sm" className="bg-warning text-warning-foreground hover:opacity-95 gap-1.5 font-semibold">
              Complete Profile
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      )}

      {/* Telegram Prompt */}
      {!user?.telegramLinked && (
        <div className="rounded-xl border border-info/30 bg-info/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-lg bg-info text-info-foreground flex items-center justify-center shrink-0">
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
            <Button size="sm" className="bg-info text-info-foreground hover:opacity-95 gap-1.5 font-semibold">
              Link Telegram
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      )}

      {/* Supplier Trade Modules (Stage 2 live!) */}
      {isSupplier && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { href: '/supplier/products', icon: Package, title: 'My Products', desc: 'Publish tiered pricing, stock & delivery options', badge: 'Live' },
            { href: '/rfqs', icon: ClipboardList, title: 'Open RFQs', desc: 'Buyer quote requests matching your categories', badge: 'Live' },
            { href: '/quotations', icon: FileText, title: 'Quotes & Proformas', desc: 'Submit & track numbered sealed quotations', badge: 'Live' },
          ].map((mod) => (
            <Link key={mod.title} href={mod.href} className="no-underline hover:no-underline group">
              <div className="h-full rounded-xl border border-border bg-card p-4 flex items-start gap-3 taf-card-hover hover:border-primary/40">
                <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <mod.icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-foreground">{mod.title}</p>
                    <span className="rounded bg-success/12 text-success border border-success/25 px-1.5 py-0.5 text-xs font-bold uppercase tracking-wider">
                      {mod.badge}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{mod.desc}</p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Quick Actions</CardTitle>
            <CardDescription>
              {isSupplier ? 'Manage your vendor account' : 'Jump straight to common tasks'}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3">
            {isSupplier ? (
              <>
                <ActionTile href="/supplier" icon={Store} title="Storefront" desc="Logo, prefix & terms" />
                <ActionTile href="/users" icon={Users} title="My Team" desc="Roles & signers" />
                <ActionTile href="/companies" icon={Building2} title="My Company" desc="TIN & trade licence" />
                <ActionTile href="/categories" icon={Tag} title="Categories" desc="Catalog reference" />
              </>
            ) : (
              <>
                <ActionTile href="/products" icon={Package} title="Products" desc="Search supplier catalog" />
                <ActionTile href="/rfqs" icon={ClipboardList} title="RFQs" desc="Create & track quotes" />
                <ActionTile href="/users" icon={Users} title="Users" desc="Roles & invites" />
                <ActionTile href="/companies" icon={Building2} title="Company" desc="Verification info" />
              </>
            )}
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
                {recentLogs.map((log) => {
                  const meta = getActivityMeta(log.action)
                  const Icon = meta.icon
                  return (
                    <div
                      key={log.id}
                      className="flex items-center gap-3 rounded-xl border border-border/70 bg-background/70 px-3.5 py-2.5 transition-colors hover:bg-muted/40"
                    >
                      <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${meta.tone}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate">{meta.label}</p>
                        <p className="text-xs text-muted-foreground truncate tabular-nums">
                          {log.user?.fullName || 'System'} • {new Date(log.createdAt).toLocaleString()}
                        </p>
                      </div>
                      <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground shrink-0">
                        {log.channel}
                      </span>
                    </div>
                  )
                })}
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
  suffix = '',
  tone = 'primary',
}: {
  label: string
  value: string | number
  meta: string
  icon: React.ElementType
  badgeClass?: string
  suffix?: string
  tone?: keyof typeof ICON_TONE
}) {
  return (
    <Card className="taf-card-hover hover:border-primary/35">
      <CardContent className="p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground truncate">{label}</span>
          <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${ICON_TONE[tone]}`}>
            <Icon className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-3">
          {badgeClass ? (
            <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-sm font-bold ${badgeClass}`}>
              {value}
            </span>
          ) : typeof value === 'number' ? (
            <p className="font-display text-2xl font-extrabold tracking-tight tabular-nums">
              <NumberTicker value={value} duration={850} />
              {suffix}
            </p>
          ) : (
            <p className="font-display text-2xl font-extrabold tracking-tight truncate">{value}</p>
          )}
        </div>
        <p className="text-xs text-muted-foreground mt-1.5 truncate">{meta}</p>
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
