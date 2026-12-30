"use client"

import { Suspense, useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/affectui/shimmer-loader'
import { NumberTicker } from '@/components/affectui/number-ticker'
import { useSession } from '@/hooks/use-session'
import { useToast } from '@/components/ui/toaster'
import { formatEtb } from '@/lib/stage2-rules'
import { BarChart3, Download, Printer } from 'lucide-react'

interface BuyerReport {
  scope: 'buyer'
  rfqCount: number
  speed: { avgDays: number | null; longestDays: number | null }
  competition: { invitedSuppliers: number; submittedQuotes: number; avgQuotesPerRfq: number }
  priceSpread: { rfqNumber: string; awarded: number; average: number; highest: number }[]
  savings: {
    total: number
    rows: { rfqNumber: string; item: string; baselineUnitPrice: number; awardedUnitPrice: number; quantity: number; savings: number; priceDate: string }[]
  }
  exceptions: { rfqNumber: string; type: string; detail: string }[]
  spend: { total: number; byCategory: { name: string; total: number }[]; bySupplier: { name: string; total: number }[] }
  suppliers?: { id: string; name: string }[]
}

interface PlatformReport {
  scope: 'platform'
  companies: { total: number; activeBuyers: number; activeSuppliers: number; pending: number }
  rfqs: { total: number; awarded: number; awardRatePct: number }
  orders: { count: number; totalValue: number }
  flaggedCancellations: number
  localProducts: { local: number; total: number; sharePct: number }
}

function ReportsInner() {
  const { user } = useSession()
  const { toast } = useToast()
  const searchParams = useSearchParams()
  const isAdmin = user?.role === 'PLATFORM_ADMIN'
  const [scope, setScope] = useState<'buyer' | 'platform'>(
    searchParams.get('scope') === 'platform' && isAdmin ? 'platform' : 'buyer'
  )
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [categoryId, setCategoryId] = useState('ALL')
  const [supplierId, setSupplierId] = useState('ALL')
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([])
  const [supplierOptions, setSupplierOptions] = useState<{ id: string; name: string }[]>([])
  const [report, setReport] = useState<BuyerReport | PlatformReport | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/categories')
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => {
        if (Array.isArray(d)) setCategories(d)
      })
      .catch(() => {})
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({ scope })
      if (from) qs.set('from', from)
      if (to) qs.set('to', to)
      if (scope === 'buyer' && categoryId !== 'ALL') qs.set('categoryId', categoryId)
      if (scope === 'buyer' && supplierId !== 'ALL') qs.set('supplierId', supplierId)
      const res = await fetch(`/api/reports?${qs}`)
      const json = await res.json()
      if (res.ok) {
        setReport(json)
        if (json.scope === 'buyer' && Array.isArray(json.suppliers) && supplierId === 'ALL') {
          setSupplierOptions(json.suppliers)
        }
      } else {
        toast({ title: 'Error', description: json.error || 'Could not load report.' })
      }
    } finally {
      setLoading(false)
    }
  }, [scope, from, to, categoryId, supplierId, toast])

  useEffect(() => {
    const raf = requestAnimationFrame(() => void load())
    return () => cancelAnimationFrame(raf)
  }, [load])

  const exportCsv = () => {
    const qs = new URLSearchParams({ scope, format: 'csv' })
    if (from) qs.set('from', from)
    if (to) qs.set('to', to)
    if (scope === 'buyer' && categoryId !== 'ALL') qs.set('categoryId', categoryId)
    if (scope === 'buyer' && supplierId !== 'ALL') qs.set('supplierId', supplierId)
    window.open(`/api/reports?${qs}`, '_blank')
  }

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-xl border bg-card shadow-sm print:shadow-none">
        <div className="taf-stripe h-[3px] w-full" aria-hidden />
        <div className="p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary mb-2">
              <BarChart3 className="h-3.5 w-3.5" /> Analytics &amp; Exports
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              {scope === 'platform' ? 'Platform Reports' : 'Procurement Reports'}
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Price spread alone is not proof of savings — savings are measured strictly against matched baseline items.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 print:hidden">
            {isAdmin && (
              <Button variant="outline" size="sm" onClick={() => setScope(scope === 'platform' ? 'buyer' : 'platform')}>
                Switch to {scope === 'platform' ? 'Buyer' : 'Platform'}
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => window.print()} className="gap-1.5">
              <Printer className="h-3.5 w-3.5" /> Print / PDF
            </Button>
            <Button variant="brand" size="sm" onClick={exportCsv} className="gap-1.5">
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
          </div>
        </div>
      </div>

      <Card className="print:hidden">
        <CardContent className="p-4 flex flex-wrap gap-3 items-end">
          <div className="space-y-1">
            <Label className="text-xs">From</Label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">To</Label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          {scope === 'buyer' && (
            <>
              <div className="space-y-1">
                <Label className="text-xs">Category</Label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="ALL">All categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Supplier</Label>
                <select
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="ALL">All suppliers</option>
                  {supplierOptions.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
            </>
          )}
          <Button variant="outline" size="sm" onClick={() => void load()}>Apply</Button>
        </CardContent>
      </Card>

      {loading ? (
        <Skeleton height={160} radius={12} />
      ) : !report ? (
        <p className="text-sm text-muted-foreground">Not enough data for this period.</p>
      ) : report.scope === 'platform' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Companies</p><p className="text-3xl font-extrabold"><NumberTicker value={report.companies.total} /></p><p className="text-xs text-muted-foreground mt-1">{report.companies.activeBuyers} buyers • {report.companies.activeSuppliers} suppliers</p></CardContent></Card>
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Award Rate</p><p className="text-3xl font-extrabold">{report.rfqs.awardRatePct}%</p><p className="text-xs text-muted-foreground mt-1">{report.rfqs.awarded} / {report.rfqs.total} RFQs</p></CardContent></Card>
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Order Value</p><p className="text-2xl font-extrabold text-primary tabular-nums">ETB {formatEtb(report.orders.totalValue)}</p><p className="text-xs text-muted-foreground mt-1">{report.orders.count} non-cancelled order(s)</p></CardContent></Card>
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Local Products</p><p className="text-3xl font-extrabold">{report.localProducts.sharePct}%</p><p className="text-xs text-muted-foreground mt-1">{report.flaggedCancellations} flagged cancellation(s)</p></CardContent></Card>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Avg Speed to Award</p><p className="text-3xl font-extrabold">{report.speed.avgDays ?? '—'}{report.speed.avgDays != null ? 'd' : ''}</p><p className="text-xs text-muted-foreground mt-1">Longest: {report.speed.longestDays ?? '—'}d</p></CardContent></Card>
            <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Competition</p><p className="text-3xl font-extrabold">{report.competition.avgQuotesPerRfq}</p><p className="text-xs text-muted-foreground mt-1">{report.competition.submittedQuotes} quotes / {report.competition.invitedSuppliers} invited</p></CardContent></Card>
            <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Verified Savings</p><p className="text-2xl font-extrabold text-success tabular-nums">ETB {formatEtb(report.savings.total)}</p><p className="text-xs text-muted-foreground mt-1">{report.savings.rows.length} matched baseline line(s)</p></CardContent></Card>
            <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Non-Cancelled Spend</p><p className="text-2xl font-extrabold text-primary tabular-nums">ETB {formatEtb(report.spend.total)}</p><p className="text-xs text-muted-foreground mt-1">{report.rfqCount} RFQ(s)</p></CardContent></Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card>
              <CardHeader><CardTitle className="text-base">Spend by Category</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-xs">
                {report.spend.byCategory.length === 0 ? <p className="text-muted-foreground">Not enough data for this period.</p> : report.spend.byCategory.map((c) => (
                  <div key={c.name} className="flex justify-between border-b pb-1.5 last:border-0"><span>{c.name}</span><strong className="tabular-nums">ETB {formatEtb(c.total)}</strong></div>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">Spend by Supplier</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-xs">
                {report.spend.bySupplier.length === 0 ? <p className="text-muted-foreground">Not enough data for this period.</p> : report.spend.bySupplier.map((s) => (
                  <div key={s.name} className="flex justify-between border-b pb-1.5 last:border-0"><span>{s.name}</span><strong className="tabular-nums">ETB {formatEtb(s.total)}</strong></div>
                ))}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Price Spread (Awarded vs Average vs Highest)</CardTitle>
              <CardDescription>Submitted quotes on the same RFQ round. Price spread alone is not proof of savings.</CardDescription>
            </CardHeader>
            <CardContent>
              {report.priceSpread.length === 0 ? (
                <p className="text-xs text-muted-foreground">Not enough data for this period.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b bg-muted/40">
                        <th className="p-2 text-left">RFQ</th>
                        <th className="p-2 text-right">Awarded</th>
                        <th className="p-2 text-right">Average</th>
                        <th className="p-2 text-right">Highest</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.priceSpread.map((p) => (
                        <tr key={p.rfqNumber} className="border-b last:border-0">
                          <td className="p-2 font-mono font-bold text-primary">{p.rfqNumber}</td>
                          <td className="p-2 text-right font-semibold tabular-nums">ETB {formatEtb(p.awarded)}</td>
                          <td className="p-2 text-right tabular-nums">ETB {formatEtb(p.average)}</td>
                          <td className="p-2 text-right tabular-nums">ETB {formatEtb(p.highest)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Verified Baseline Savings</CardTitle>
              <CardDescription>Compared strictly on matching unit and VAT type: (baseline − awarded) × quantity.</CardDescription>
            </CardHeader>
            <CardContent>
              {report.savings.rows.length === 0 ? (
                <p className="text-xs text-muted-foreground">Link RFQ lines to Baseline Prices after the deadline to track verified savings.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b bg-muted/40">
                        <th className="p-2 text-left">RFQ</th>
                        <th className="p-2 text-left">Item</th>
                        <th className="p-2 text-right">Baseline</th>
                        <th className="p-2 text-right">Awarded</th>
                        <th className="p-2 text-right">Qty</th>
                        <th className="p-2 text-right">Savings</th>
                        <th className="p-2 text-left">Price Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.savings.rows.map((s, idx) => (
                        <tr key={`${s.rfqNumber}-${idx}`} className="border-b last:border-0">
                          <td className="p-2 font-mono font-bold text-primary">{s.rfqNumber}</td>
                          <td className="p-2 font-medium">{s.item}</td>
                          <td className="p-2 text-right tabular-nums">ETB {formatEtb(s.baselineUnitPrice)}</td>
                          <td className="p-2 text-right tabular-nums">ETB {formatEtb(s.awardedUnitPrice)}</td>
                          <td className="p-2 text-right tabular-nums">{s.quantity}</td>
                          <td className={`p-2 text-right font-bold tabular-nums ${s.savings >= 0 ? 'text-success' : 'text-destructive'}`}>
                            ETB {formatEtb(s.savings)}
                          </td>
                          <td className="p-2 text-muted-foreground">{s.priceDate}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Exceptions ({report.exceptions.length})</CardTitle>
              <CardDescription>Awards above lowest quote, single-quote awards, and same signer &amp; selector flags.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {report.exceptions.length === 0 ? <p className="text-muted-foreground">No exceptions recorded.</p> : report.exceptions.map((e, i) => (
                <div key={i} className="flex flex-wrap justify-between gap-2 rounded-lg border p-2.5">
                  <span className="font-mono font-bold text-primary">{e.rfqNumber}</span>
                  <span className="font-semibold text-warning">{e.type}</span>
                  <span className="text-muted-foreground">{e.detail}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}

export default function ReportsPage() {
  return (
    <Suspense fallback={<Skeleton height={240} radius={12} />}>
      <ReportsInner />
    </Suspense>
  )
}
