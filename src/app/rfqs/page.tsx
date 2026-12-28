"use client"

import { useEffect, useMemo, useState } from 'react'
import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/affectui/shimmer-loader'
import { NumberTicker } from '@/components/affectui/number-ticker'
import { useToast } from '@/components/ui/toaster'
import { RFQ_STATUS_BADGE, QUOTATION_STATUS_BADGE, formatAddisDateTime } from '@/lib/stage2-rules'
import {
  ClipboardList,
  Plus,
  PenLine,
  Copy,
  Clock,
  Users,
  Lock,
  ArrowUpRight,
  FileDown,
  Search,
  CheckCircle2,
  Timer,
} from 'lucide-react'

interface RfqRow {
  id: string
  number: string
  title: string
  status: string
  deadline: string
  deadlinePassed: boolean
  deliveryNeeded: boolean
  signaturesNeeded: number
  signedCount: number
  invitedCount: number
  quoteCount: number | null
  category: { id: string; name: string }
  company: { id: string; name: string; city: string }
  itemsCount: number
  myQuotation: { id: string; number: string; status: string } | null
}

const BUYER_TABS = ['ALL', 'DRAFT', 'WAITING_SIGNATURE', 'OPEN', 'EVALUATING', 'NO_QUOTES', 'REJECTED', 'CANCELLED']
const SUPPLIER_TABS = ['ALL', 'OPEN', 'EVALUATING', 'NO_QUOTES', 'CANCELLED']

function formatCountdown(deadlineIso: string, nowMs: number | null): { label: string; urgent: boolean } | null {
  if (nowMs === null) return null
  const diff = new Date(deadlineIso).getTime() - nowMs
  if (diff <= 0) return { label: 'Closed', urgent: false }
  const hours = Math.floor(diff / (1000 * 60 * 60))
  const days = Math.floor(hours / 24)
  if (days >= 1) return { label: `${days}d ${hours % 24}h left`, urgent: false }
  const mins = Math.max(1, Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60)))
  return { label: hours >= 1 ? `${hours}h ${mins}m left` : `${mins}m left`, urgent: true }
}

export default function RfqsListPage() {
  const { toast } = useToast()
  const [rfqs, setRfqs] = useState<RfqRow[]>([])
  const [companyType, setCompanyType] = useState<string | null>(null)
  const [role, setRole] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [nowMs, setNowMs] = useState<number | null>(null)

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setNowMs(Date.now())
    })
    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((me) => {
        if (me?.company?.type) setCompanyType(me.company.type)
        if (me?.user?.role) setRole(me.user.role)
      })
      .catch(() => {})
    return () => cancelAnimationFrame(id)
  }, [])

  useEffect(() => {
    const id = requestAnimationFrame(() => setLoading(true))
    const params = statusFilter !== 'ALL' ? `?status=${statusFilter}` : ''
    fetch(`/api/rfqs${params}`)
      .then(async (r) => {
        if (!r.ok) throw new Error()
        return r.json()
      })
      .then((data) => setRfqs(Array.isArray(data) ? data : []))
      .catch(() => toast({ title: 'Error', description: 'Failed to load RFQs.' }))
      .finally(() => setLoading(false))
    return () => cancelAnimationFrame(id)
  }, [statusFilter, toast])

  const isSupplier = companyType === 'SUPPLIER'
  // Rule 4: Only the buyer company's own signers can sign its RFQs (not PLATFORM_ADMIN)
  const canSign = !isSupplier && (role === 'SIGNER' || role === 'COMPANY_ADMIN')
  const tabs = isSupplier ? SUPPLIER_TABS : BUYER_TABS

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return rfqs
    return rfqs.filter((r) =>
      `${r.number} ${r.title} ${r.category.name} ${r.company.name}`.toLowerCase().includes(q)
    )
  }, [rfqs, search])

  const openCount = rfqs.filter((r) => r.status === 'OPEN' && !r.deadlinePassed).length
  const waitSignCount = rfqs.filter((r) => r.status === 'WAITING_SIGNATURE').length
  const closedCount = rfqs.filter((r) => r.deadlinePassed || ['EVALUATING', 'NO_QUOTES'].includes(r.status)).length
  const quotedByMeCount = rfqs.filter((r) => r.myQuotation?.status === 'SUBMITTED').length

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="taf-stripe h-[3px] w-full" aria-hidden />
        <div className="relative p-6 sm:p-7">
          <div className="absolute inset-0 bg-hero-glow opacity-60 pointer-events-none" />
          <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                <ClipboardList className="h-3 w-3" /> {isSupplier ? 'Invited Opportunities' : 'Requests for Quotation'}
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                {isSupplier ? 'Open RFQs' : 'RFQs'}
              </h1>
              <p className="text-sm text-muted-foreground">
                {isSupplier
                  ? 'Submit sealed quotations before the Addis Ababa deadline. Prices remain strictly hidden until close.'
                  : 'Create, sign, send, and manage sealed RFQs. Quote counts stay hidden until each deadline passes.'}
              </p>
            </div>

            {!isSupplier && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {canSign && (
                  <Link href="/rfqs/sign" className="no-underline hover:no-underline">
                    <Button variant="outline" size="sm" className="gap-1.5">
                      <PenLine className="h-4 w-4" /> Sign Queue
                      {waitSignCount > 0 && (
                        <span className="rounded-full bg-warning text-warning-foreground px-1.5 text-xs font-bold">
                          {waitSignCount}
                        </span>
                      )}
                    </Button>
                  </Link>
                )}
                <Link href="/rfqs/new" className="no-underline hover:no-underline">
                  <Button variant="brand" size="sm" className="gap-1.5">
                    <Plus className="h-4 w-4" /> New RFQ
                  </Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      {!loading && rfqs.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Shown RFQs</p>
                <p className="font-display text-2xl font-extrabold tabular-nums mt-0.5">
                  <NumberTicker value={rfqs.length} duration={700} />
                </p>
              </div>
              <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                <ClipboardList className="h-4 w-4" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Open Now</p>
                <p className="font-display text-2xl font-extrabold tabular-nums mt-0.5 text-success">
                  <NumberTicker value={openCount} duration={700} />
                </p>
              </div>
              <div className="h-9 w-9 rounded-lg bg-success/12 text-success flex items-center justify-center">
                <Timer className="h-4 w-4" />
              </div>
            </CardContent>
          </Card>
          {isSupplier ? (
            <Card>
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">Submitted Quotes</p>
                  <p className="font-display text-2xl font-extrabold tabular-nums mt-0.5">
                    <NumberTicker value={quotedByMeCount} duration={700} />
                  </p>
                </div>
                <div className="h-9 w-9 rounded-lg bg-info/12 text-info flex items-center justify-center">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">Awaiting Signature</p>
                  <p className="font-display text-2xl font-extrabold tabular-nums mt-0.5 text-warning">
                    <NumberTicker value={waitSignCount} duration={700} />
                  </p>
                </div>
                <div className="h-9 w-9 rounded-lg bg-warning/15 text-warning flex items-center justify-center">
                  <PenLine className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Closed / Evaluating</p>
                <p className="font-display text-2xl font-extrabold tabular-nums mt-0.5">
                  <NumberTicker value={closedCount} duration={700} />
                </p>
              </div>
              <div className="h-9 w-9 rounded-lg bg-muted text-muted-foreground flex items-center justify-center">
                <Lock className="h-4 w-4" />
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Search + Status filter pills */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setStatusFilter(t)}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === t
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-card text-muted-foreground border-border hover:text-foreground hover:bg-muted/50'
              }`}
            >
              {t.replaceAll('_', ' ')}
            </button>
          ))}
        </div>
        <div className="relative w-full md:w-64 shrink-0">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search RFQ #, title..."
            className="pl-9 h-9"
          />
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="rounded-xl border bg-card p-5 space-y-2.5">
              <Skeleton width="35%" height={18} radius={6} />
              <Skeleton width="65%" height={14} radius={6} />
              <Skeleton width="50%" height={12} radius={6} />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center space-y-3">
            <div className="mx-auto h-12 w-12 rounded-xl bg-muted text-muted-foreground flex items-center justify-center">
              <ClipboardList className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-semibold">No RFQs found</h2>
            <p className="text-sm text-muted-foreground">
              {search.trim()
                ? 'No RFQs match your search query.'
                : isSupplier
                  ? 'When a buyer opens an RFQ matching your category, it will appear here automatically.'
                  : 'Create your first RFQ or switch status filters to view past requests.'}
            </p>
            {!isSupplier && !search.trim() && (
              <Link href="/rfqs/new" className="no-underline hover:no-underline inline-block pt-2">
                <Button variant="brand" size="sm" className="gap-1.5">
                  <Plus className="h-4 w-4" /> Create RFQ
                </Button>
              </Link>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((r) => {
            const countdown = r.status === 'OPEN' ? formatCountdown(r.deadline, nowMs) : null
            const sigPct = Math.min(100, Math.round((r.signedCount / Math.max(1, r.signaturesNeeded)) * 100))

            return (
              <Card key={r.id} className="taf-card-hover hover:border-primary/35">
                <CardContent className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-primary">{r.number}</span>
                      <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${RFQ_STATUS_BADGE[r.status] || 'bg-muted text-muted-foreground border-border'}`}>
                        {r.status.replaceAll('_', ' ')}
                      </span>
                      <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                        {r.category.name}
                      </span>
                      {countdown && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
                            countdown.urgent
                              ? 'bg-destructive/12 text-destructive border border-destructive/25'
                              : countdown.label === 'Closed'
                                ? 'bg-muted text-muted-foreground'
                                : 'bg-info/12 text-info border border-info/25'
                          }`}
                        >
                          {countdown.label}
                        </span>
                      )}
                      {r.myQuotation && (
                        <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${QUOTATION_STATUS_BADGE[r.myQuotation.status] || 'bg-muted border-border'}`}>
                          My quote: {r.myQuotation.number} ({r.myQuotation.status})
                        </span>
                      )}
                    </div>
                    <Link href={`/rfqs/${r.id}`} className="no-underline hover:no-underline block">
                      <h3 className="text-base font-semibold text-foreground hover:text-primary transition-colors">
                        {r.title}
                      </h3>
                    </Link>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock className="h-3.5 w-3.5" />
                        {formatAddisDateTime(r.deadline)} EAT
                      </span>
                      <span>{r.itemsCount} line item(s)</span>
                      {!isSupplier && (
                        <>
                          <span className="inline-flex items-center gap-2">
                            <span>Signed: <strong className="text-foreground">{r.signedCount}/{r.signaturesNeeded}</strong></span>
                            <span className="w-12 h-1.5 rounded-full bg-muted overflow-hidden inline-block align-middle">
                              <span className="block h-full bg-success rounded-full transition-all" style={{ width: `${sigPct}%` }} />
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3.5 w-3.5" /> {r.invitedCount} invited
                          </span>
                          <span className="inline-flex items-center gap-1">
                            {r.quoteCount === null ? (
                              <>
                                <Lock className="h-3 w-3" /> Sealed until deadline
                              </>
                            ) : (
                              <>
                                <strong className="text-foreground">{r.quoteCount}</strong> quote(s) received
                              </>
                            )}
                          </span>
                        </>
                      )}
                      {isSupplier && <span>Buyer: {r.company.name} ({r.company.city})</span>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a href={`/api/rfqs/${r.id}/pdf`} target="_blank" rel="noreferrer" className="no-underline hover:no-underline">
                      <Button variant="outline" size="sm" className="gap-1.5">
                        <FileDown className="h-3.5 w-3.5" /> PDF
                      </Button>
                    </a>
                    {!isSupplier && (
                      <Link href={`/rfqs/new?copyFrom=${encodeURIComponent(r.id)}`} className="no-underline hover:no-underline">
                        <Button variant="outline" size="sm" className="gap-1.5" title="Copy RFQ">
                          <Copy className="h-3.5 w-3.5" /> Copy
                        </Button>
                      </Link>
                    )}
                    <Link href={`/rfqs/${r.id}`} className="no-underline hover:no-underline">
                      <Button variant={isSupplier && r.status === 'OPEN' && !r.deadlinePassed ? 'brand' : 'outline'} size="sm" className="gap-1.5">
                        {isSupplier && r.status === 'OPEN' && !r.deadlinePassed ? 'Submit Quote' : 'Open'}
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
