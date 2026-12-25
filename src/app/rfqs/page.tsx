"use client"

import { useEffect, useState } from 'react'
import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/affectui/shimmer-loader'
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

export default function RfqsListPage() {
  const { toast } = useToast()
  const [rfqs, setRfqs] = useState<RfqRow[]>([])
  const [companyType, setCompanyType] = useState<string | null>(null)
  const [role, setRole] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((me) => {
        if (me?.company?.type) setCompanyType(me.company.type)
        if (me?.user?.role) setRole(me.user.role)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    setLoading(true)
    const params = statusFilter !== 'ALL' ? `?status=${statusFilter}` : ''
    fetch(`/api/rfqs${params}`)
      .then(async (r) => {
        if (!r.ok) throw new Error()
        return r.json()
      })
      .then((data) => setRfqs(Array.isArray(data) ? data : []))
      .catch(() => toast({ title: 'Error', description: 'Failed to load RFQs.' }))
      .finally(() => setLoading(false))
  }, [statusFilter, toast])

  const isSupplier = companyType === 'SUPPLIER'
  const canSign = !isSupplier && (role === 'SIGNER' || role === 'COMPANY_ADMIN' || role === 'PLATFORM_ADMIN')
  const tabs = isSupplier ? SUPPLIER_TABS : BUYER_TABS

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="taf-stripe h-[3px] w-full" aria-hidden />
        <div className="p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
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

      {/* Filter pills */}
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
      ) : rfqs.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center space-y-3">
            <div className="mx-auto h-12 w-12 rounded-xl bg-muted text-muted-foreground flex items-center justify-center">
              <ClipboardList className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-semibold">No RFQs found</h2>
            <p className="text-sm text-muted-foreground">
              {isSupplier
                ? 'When a buyer opens an RFQ matching your category, it will appear here automatically.'
                : 'Create your first RFQ or switch status filters to view past requests.'}
            </p>
            {!isSupplier && (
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
          {rfqs.map((r) => (
            <Card key={r.id} className="taf-card-hover hover:border-primary/35">
              <CardContent className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-primary">{r.number}</span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${RFQ_STATUS_BADGE[r.status] || 'bg-muted text-muted-foreground border-border'}`}>
                      {r.status.replaceAll('_', ' ')}
                    </span>
                    <span className="rounded-md bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                      {r.category.name}
                    </span>
                    {r.myQuotation && (
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${QUOTATION_STATUS_BADGE[r.myQuotation.status] || 'bg-muted border-border'}`}>
                        My quote: {r.myQuotation.number} ({r.myQuotation.status})
                      </span>
                    )}
                  </div>
                  <Link href={`/rfqs/${r.id}`} className="no-underline hover:no-underline">
                    <h3 className="text-base font-semibold text-foreground hover:text-primary transition-colors">
                      {r.title}
                    </h3>
                  </Link>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="h-3.5 w-3.5" />
                      Deadline: {formatAddisDateTime(r.deadline)} EAT
                      {r.deadlinePassed && (
                        <span className="ml-1 rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-foreground">
                          Closed
                        </span>
                      )}
                    </span>
                    <span>{r.itemsCount} line item(s)</span>
                    {!isSupplier && (
                      <>
                        <span>
                          Signed: <strong className="text-foreground">{r.signedCount}/{r.signaturesNeeded}</strong>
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
          ))}
        </div>
      )}
    </div>
  )
}
