"use client"

import { useEffect, useState } from 'react'
import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/affectui/shimmer-loader'
import {
  QUOTATION_STATUS_BADGE,
  RFQ_STATUS_BADGE,
  formatAddisDateTime,
  formatEtb,
} from '@/lib/stage2-rules'
import { FileText, Lock, FileDown, ArrowUpRight, Truck } from 'lucide-react'

interface SupplierQuoteRow {
  id: string
  number: string
  status: string
  currency: string
  subtotal: number
  vatTotal: number
  deliveryType: string
  deliveryFee: number
  total: number
  leadTimeDays: number
  validUntil: string
  submittedAt: string | null
  itemsCount: number
  rfq: {
    id: string
    number: string
    title: string
    status: string
    deadline: string
    deadlinePassed: boolean
    deliveryNeeded: boolean
    company: { name: string }
  }
}

interface BuyerSummaryResponse {
  sealedNotice: string
  postDeadlineSummary: {
    rfqId: string
    number: string
    title: string
    status: string
    deadline: string
    submittedQuotes: number
  }[]
}

export default function QuotationsPage() {
  const [loading, setLoading] = useState(true)
  const [supplierQuotes, setSupplierQuotes] = useState<SupplierQuoteRow[] | null>(null)
  const [buyerSummary, setBuyerSummary] = useState<BuyerSummaryResponse | null>(null)

  useEffect(() => {
    fetch('/api/quotations')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data)) {
          setSupplierQuotes(data)
        } else if (data && typeof data === 'object') {
          setBuyerSummary(data)
        }
      })
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="taf-stripe h-[3px] w-full" aria-hidden />
        <div className="p-6 sm:p-7 space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
            <FileText className="h-3 w-3" /> {supplierQuotes ? 'My Quotations & Proformas' : 'Sealed Quotation Vault'}
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Quotations</h1>
          <p className="text-sm text-muted-foreground">
            {supplierQuotes
              ? 'Manage your drafts, submitted proformas, PDF downloads, and pre-deadline updates.'
              : 'Strict sealed-quote protection: quotation prices, PDFs, and counts stay hidden until each RFQ deadline passes.'}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => <Skeleton key={n} height={88} radius={12} />)}
        </div>
      ) : supplierQuotes ? (
        supplierQuotes.length === 0 ? (
          <Card>
            <CardContent className="py-16 text-center space-y-3">
              <FileText className="h-9 w-9 mx-auto text-muted-foreground opacity-60" />
              <h2 className="text-base font-semibold">No quotations yet</h2>
              <p className="text-sm text-muted-foreground">
                Open an invited RFQ to save a draft or submit a PIN-signed quotation.
              </p>
              <Link href="/rfqs" className="no-underline hover:no-underline inline-block">
                <Button variant="brand" size="sm">Browse Open RFQs</Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {supplierQuotes.map((q) => (
              <Card key={q.id} className="taf-card-hover hover:border-primary/35">
                <CardContent className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-primary">{q.number}</span>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${QUOTATION_STATUS_BADGE[q.status] || 'bg-muted border-border'}`}>
                        {q.status}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        for <strong className="text-foreground">{q.rfq.number}</strong> • {q.rfq.company.name}
                      </span>
                    </div>
                    <h3 className="font-semibold text-base truncate">{q.rfq.title}</h3>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground tabular-nums">
                      <span>Subtotal: {q.currency} {formatEtb(q.subtotal)}</span>
                      <span>VAT: {q.currency} {formatEtb(q.vatTotal)}</span>
                      {q.rfq.deliveryNeeded && (
                        <span className="inline-flex items-center gap-1">
                          <Truck className="h-3 w-3" />
                          {q.deliveryType === 'FREE' ? (
                            <strong className="text-success">Free delivery</strong>
                          ) : q.deliveryType === 'PAID' ? (
                            `Delivery: ${q.currency} ${formatEtb(q.deliveryFee)}`
                          ) : (
                            'No delivery service'
                          )}
                        </span>
                      )}
                      <span className="font-bold text-foreground">
                        Total: {q.currency} {formatEtb(q.total)}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Deadline: {formatAddisDateTime(q.rfq.deadline)} EAT • Valid until {new Date(q.validUntil).toLocaleDateString()} • {q.leadTimeDays}d lead
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a href={`/api/quotations/${q.id}/pdf`} target="_blank" rel="noreferrer" className="no-underline hover:no-underline">
                      <Button variant="outline" size="sm" className="gap-1.5">
                        <FileDown className="h-3.5 w-3.5" /> PDF
                      </Button>
                    </a>
                    <Link href={`/rfqs/${q.rfq.id}`} className="no-underline hover:no-underline">
                      <Button variant="brand" size="sm" className="gap-1.5">
                        {!q.rfq.deadlinePassed && q.rfq.status === 'OPEN' ? 'Edit / Submit' : 'View RFQ'}
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : buyerSummary ? (
        <div className="space-y-5">
          <Card className="border-info/30 bg-info/10">
            <CardContent className="p-5 flex items-start gap-3">
              <div className="h-9 w-9 rounded-lg bg-info text-info-foreground flex items-center justify-center shrink-0">
                <Lock className="h-4 w-4" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold">Sealed Quotes Protected</p>
                <p className="text-xs text-muted-foreground leading-relaxed">{buyerSummary.sealedNotice}</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Closed RFQs — Submitted Counts</CardTitle>
              <CardDescription>Only RFQs whose deadline has already passed appear below.</CardDescription>
            </CardHeader>
            <CardContent>
              {buyerSummary.postDeadlineSummary.length === 0 ? (
                <div className="rounded-xl border border-dashed py-12 text-center text-sm text-muted-foreground">
                  No RFQ deadlines have passed yet. All active quotes remain sealed.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {buyerSummary.postDeadlineSummary.map((r) => (
                    <div key={r.rfqId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-background/70 p-4">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-primary">{r.number}</span>
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${RFQ_STATUS_BADGE[r.status] || 'bg-muted border-border'}`}>
                            {r.status.replaceAll('_', ' ')}
                          </span>
                        </div>
                        <p className="font-semibold text-sm">{r.title}</p>
                        <p className="text-xs text-muted-foreground">Closed {formatAddisDateTime(r.deadline)} EAT</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <p className="text-xl font-extrabold font-display tabular-nums">{r.submittedQuotes}</p>
                          <p className="text-[11px] text-muted-foreground">submitted quote(s)</p>
                        </div>
                        <Link href={`/rfqs/${r.rfqId}`} className="no-underline hover:no-underline">
                          <Button variant="outline" size="sm" className="gap-1">
                            View <ArrowUpRight className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  )
}
