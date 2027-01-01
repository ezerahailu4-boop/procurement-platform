"use client"

import { Suspense, useCallback, useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/affectui/shimmer-loader'
import { BorderBeamFrame } from '@/components/ui/border-beam-frame'
import { PinOtpInput } from '@/components/ui/pin-otp-input'
import { useToast } from '@/components/ui/toaster'
import { formatAddisDateTime, formatEtb } from '@/lib/stage2-rules'
import { STAGE3_QUOTE_STATUS_BADGE, STAGE3_RFQ_STATUS_BADGE, formatLabel } from '@/lib/stage3-rules'
import {
  ArrowLeft,
  Award,
  AlertTriangle,
  FileDown,
  Loader2,
  RefreshCw,
  Star,
  Truck,
  CheckCircle2,
  Clock,
  ShieldAlert,
} from 'lucide-react'

interface QuoteRow {
  id: string
  number: string
  status: string
  supplierId: string
  supplier: { id: string; name: string; city: string; status: string }
  rating: number | null
  reviewCount: number
  flagged90d: number
  penalized: boolean
  subtotal: number
  vatTotal: number
  deliveryType: string
  deliveryFee: number
  total: number
  comparable: boolean
  comparableTotal: number
  leadTimeDays: number
  paymentTerm: string
  validUntil: string
  expired: boolean
  items: { rfqItemId: string; unitPrice: number; vatType: string; vatRate: number; lineTotal: number }[]
}

interface CompareData {
  rfq: {
    id: string
    number: string
    title: string
    status: string
    round: number
    deliveryNeeded: boolean
    deliveryLocation: string | null
    deadline: string
    selectedQuotationId: string | null
    selectionReason: string | null
    sameSignerAndSelector: boolean
    awardExpiresAt: string | null
    category: { name: string }
    invitedCount: number
    order: { id: string; number: string; status: string; total: number } | null
    items: {
      id: string
      description: string
      quantity: number
      unit: { id: string; name: string }
      baselinePriceId: string | null
    }[]
  }
  comparableQuotes: QuoteRow[]
  noDeliveryQuotes: QuoteRow[]
  lowestComparableTotal: number | null
  totalQuotes: number
  fewerThanThreeWarning: string | null
  canAward: boolean
  baselines: { id: string; item: string; unitId: string; unitName: string; unitPrice: number; vatType: string; priceDate: string }[]
}

function CompareRfqInner() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const { toast } = useToast()
  const id = params?.id

  const [data, setData] = useState<CompareData | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [selectedQuote, setSelectedQuote] = useState<QuoteRow | null>(null)
  const [reason, setReason] = useState('')
  const [transportCost, setTransportCost] = useState('')
  const [pin, setPin] = useState('')
  const [pinError, setPinError] = useState(false)
  const [awardBusy, setAwardBusy] = useState(false)

  const [newRoundOpen, setNewRoundOpen] = useState(false)
  const [newRoundDeadline, setNewRoundDeadline] = useState('')
  const [roundBusy, setRoundBusy] = useState(false)

  const load = useCallback(async () => {
    if (!id) return
    setLoading(true)
    setErrorMsg(null)
    try {
      const res = await fetch(`/api/rfqs/${encodeURIComponent(id)}/compare`)
      const json = await res.json()
      if (!res.ok) {
        setErrorMsg(json.error || 'Unable to load quote comparison.')
        return
      }
      setData(json)
    } catch {
      setErrorMsg('Something went wrong. Try again.')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    const raf = requestAnimationFrame(() => void load())
    return () => cancelAnimationFrame(raf)
  }, [load])

  const needsReason = (q: QuoteRow) => {
    if (!data || data.lowestComparableTotal === null) return false
    return !q.comparable || q.comparableTotal > data.lowestComparableTotal + 0.005
  }

  const handleAward = async () => {
    if (!selectedQuote || !id) return
    if (pin.length !== 6) {
      setPinError(true)
      return
    }
    if (needsReason(selectedQuote) && reason.trim().length < 10) {
      toast({ title: 'Reason required', description: 'Enter 10–500 characters when not picking the lowest quote.' })
      return
    }
    setAwardBusy(true)
    try {
      const res = await fetch(`/api/rfqs/${encodeURIComponent(id)}/award`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quotationId: selectedQuote.id,
          reason: reason.trim() || undefined,
          estimatedTransportCost:
            data?.rfq.deliveryNeeded && selectedQuote.deliveryType === 'NOT_OFFERED'
              ? Number(transportCost || 0)
              : undefined,
          pin,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        if (res.status === 401 || res.status === 423) {
          setPinError(false)
          requestAnimationFrame(() => setPinError(true))
        }
        toast({ title: 'Award blocked', description: json.error || 'Something went wrong. Try again.' })
        return
      }
      toast({ title: 'Winner selected', description: json.message, variant: 'success' })
      setSelectedQuote(null)
      setReason('')
      setTransportCost('')
      setPin('')
      await load()
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    } finally {
      setAwardBusy(false)
    }
  }

  const handleNewRound = async () => {
    if (!id || !newRoundDeadline) return
    setRoundBusy(true)
    try {
      const res = await fetch(`/api/rfqs/${encodeURIComponent(id)}/award`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deadline: `${newRoundDeadline}:00+03:00` }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast({ title: 'Error', description: json.error || 'Something went wrong. Try again.' })
        return
      }
      toast({ title: 'New round opened', description: json.message, variant: 'success' })
      setNewRoundOpen(false)
      router.push(`/rfqs/${id}`)
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    } finally {
      setRoundBusy(false)
    }
  }

  const handleLinkBaseline = async (rfqItemId: string, baselinePriceId: string) => {
    if (!id) return
    try {
      const res = await fetch(`/api/rfqs/${encodeURIComponent(id)}/compare`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rfqItemId, baselinePriceId: baselinePriceId || null }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast({ title: 'Error', description: json.error || 'Could not link baseline.' })
        return
      }
      toast({ title: 'Baseline linked', description: json.message })
      await load()
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    }
  }

  const renderQuoteCard = (q: QuoteRow, rank?: number) => {
    const isLowest = rank === 0 && q.comparable && !q.expired && q.status === 'SUBMITTED'
    return (
      <Card
        key={q.id}
        className={`transition-colors ${
          isLowest ? 'border-success/45 bg-success/[0.03]' : ''
        } ${q.status === 'SELECTED' || q.status === 'ACCEPTED' ? 'border-primary/45 bg-primary/[0.03]' : ''}`}
      >
        <CardContent className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                {rank !== undefined && (
                  <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-bold tabular-nums">
                    #{rank + 1}
                  </span>
                )}
                <span className="font-semibold text-base">{q.supplier.name}</span>
                <span className="font-mono text-xs text-muted-foreground">{q.number}</span>
                <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${STAGE3_QUOTE_STATUS_BADGE[q.status] || 'bg-muted border-border'}`}>
                  {formatLabel(q.status)}
                </span>
                {isLowest && (
                  <span className="rounded-full bg-success/15 text-success px-2 py-0.5 text-xs font-semibold">
                    Lowest total
                  </span>
                )}
                {q.expired && (
                  <span className="rounded-full bg-destructive/12 text-destructive px-2 py-0.5 text-xs font-semibold">
                    Expired
                  </span>
                )}
                {q.penalized && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 text-warning px-2 py-0.5 text-xs font-semibold">
                    <ShieldAlert className="h-3 w-3" /> {q.flagged90d} flags/90d
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Star className="h-3.5 w-3.5 text-warning fill-warning" />
                  {q.rating != null ? `${q.rating} (${q.reviewCount})` : 'No reviews yet'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" /> {q.leadTimeDays}d lead
                </span>
                <span>{formatLabel(q.paymentTerm)}</span>
                <span>Valid until {new Date(q.validUntil).toLocaleDateString()}</span>
              </div>
            </div>

            <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
              <div className="text-right tabular-nums">
                <p className="text-xs text-muted-foreground">
                  {q.comparable ? 'Comparable total' : 'Goods + VAT (no delivery)'}
                </p>
                <p className="text-xl font-extrabold text-primary">
                  ETB {formatEtb(q.comparableTotal)}
                </p>
              </div>
              <div className="flex gap-2">
                <a href={`/api/quotations/${encodeURIComponent(q.id)}/pdf`} target="_blank" rel="noopener noreferrer">
                  <Button variant="outline" size="sm" className="h-8 gap-1 text-xs">
                    <FileDown className="h-3.5 w-3.5" /> Proforma PDF
                  </Button>
                </a>
                {data?.canAward && !q.expired && q.status === 'SUBMITTED' && (
                  <Button
                    variant="brand"
                    size="sm"
                    className="h-8 gap-1 text-xs"
                    onClick={() => {
                      setSelectedQuote(q)
                      setReason('')
                      setTransportCost('')
                      setPin('')
                      setPinError(false)
                    }}
                  >
                    <Award className="h-3.5 w-3.5" /> Select Winner
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs rounded-lg border bg-muted/30 p-3 tabular-nums">
            <div>
              <p className="text-muted-foreground">Subtotal</p>
              <p className="font-semibold">ETB {formatEtb(q.subtotal)}</p>
            </div>
            <div>
              <p className="text-muted-foreground">VAT</p>
              <p className="font-semibold">ETB {formatEtb(q.vatTotal)}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Delivery</p>
              <p className="font-semibold">
                {q.deliveryType === 'FREE'
                  ? 'Free delivery'
                  : q.deliveryType === 'PAID'
                    ? `ETB ${formatEtb(q.deliveryFee)}`
                    : 'Not offered'}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Quote Total</p>
              <p className="font-semibold">ETB {formatEtb(q.total)}</p>
            </div>
          </div>

          {/* Line prices */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th className="py-1.5 text-left font-medium">Item</th>
                  <th className="py-1.5 text-right font-medium">Qty</th>
                  <th className="py-1.5 text-right font-medium">Unit Price</th>
                  <th className="py-1.5 text-right font-medium">VAT</th>
                  <th className="py-1.5 text-right font-medium">Line Total</th>
                </tr>
              </thead>
              <tbody>
                {data?.rfq.items.map((rit) => {
                  const qi = q.items.find((x) => x.rfqItemId === rit.id)
                  return (
                    <tr key={rit.id} className="border-b last:border-0">
                      <td className="py-1.5 pr-2 font-medium">{rit.description}</td>
                      <td className="py-1.5 text-right tabular-nums">{rit.quantity} {rit.unit.name}</td>
                      <td className="py-1.5 text-right tabular-nums">{qi ? `ETB ${formatEtb(qi.unitPrice)}` : '—'}</td>
                      <td className="py-1.5 text-right">{qi ? formatLabel(qi.vatType) : '—'}</td>
                      <td className="py-1.5 text-right font-semibold tabular-nums">{qi ? `ETB ${formatEtb(qi.lineTotal)}` : '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton height={110} radius={12} />
        <Skeleton height={180} radius={12} />
        <Skeleton height={180} radius={12} />
      </div>
    )
  }

  if (errorMsg || !data) {
    return (
      <Card>
        <CardContent className="py-14 text-center space-y-3">
          <AlertTriangle className="h-8 w-8 mx-auto text-warning" />
          <p className="text-sm font-medium">{errorMsg || 'Comparison unavailable.'}</p>
          <Link href={id ? `/rfqs/${id}` : '/rfqs'}>
            <Button variant="outline" size="sm">Back to RFQ</Button>
          </Link>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={`/rfqs/${data.rfq.id}`} className="no-underline hover:no-underline">
          <Button variant="outline" size="sm" className="gap-1.5">
            <ArrowLeft className="h-4 w-4" /> Back to {data.rfq.number}
          </Button>
        </Link>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => void load()} className="gap-1.5">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
          {(data.rfq.status === 'EVALUATING' || data.rfq.status === 'NO_QUOTES') && (
            <Button variant="outline" size="sm" onClick={() => setNewRoundOpen(true)}>
              Request New Quotes
            </Button>
          )}
          {data.rfq.order && (
            <Link href={`/orders/${data.rfq.order.id}`} className="no-underline hover:no-underline">
              <Button variant="brand" size="sm" className="gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" /> Open Order {data.rfq.order.number}
              </Button>
            </Link>
          )}
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="taf-stripe h-[3px] w-full" aria-hidden />
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-bold text-primary">{data.rfq.number}</span>
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STAGE3_RFQ_STATUS_BADGE[data.rfq.status] || 'bg-muted border-border'}`}>
              {formatLabel(data.rfq.status)}
            </span>
            <span className="rounded bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
              Round {data.rfq.round}
            </span>
            {data.rfq.sameSignerAndSelector && (
              <span className="rounded-full bg-warning/15 text-warning px-2.5 py-0.5 text-xs font-semibold">
                Same signer &amp; selector (flagged)
              </span>
            )}
          </div>
          <CardTitle className="text-2xl">{data.rfq.title}</CardTitle>
          <CardDescription>
            {data.rfq.category.name} • {data.rfq.deliveryNeeded ? `Deliver to ${data.rfq.deliveryLocation}` : 'Buyer will collect'} • Deadline passed {formatAddisDateTime(data.rfq.deadline)} EAT • {data.totalQuotes} quote(s) from {data.rfq.invitedCount} invited supplier(s)
          </CardDescription>
        </CardHeader>
      </Card>

      {data.rfq.status === 'OPEN' && (
        <div className="rounded-xl border border-info/35 bg-info/10 p-3.5 flex items-start gap-2.5 text-xs text-foreground">
          <Clock className="h-4 w-4 text-info shrink-0 mt-0.5" />
          <span>The deadline has passed. Quotations are unsealed below; award selection will unlock automatically once the scheduled status update completes.</span>
        </div>
      )}

      {data.fewerThanThreeWarning && (
        <div className="rounded-xl border border-warning/35 bg-warning/10 p-3.5 flex items-start gap-2.5 text-xs text-foreground">
          <AlertTriangle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
          <span>{data.fewerThanThreeWarning}</span>
        </div>
      )}

      {data.totalQuotes === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-3">
            <p className="text-sm font-semibold">No valid quotations submitted for this round.</p>
            <Button variant="brand" size="sm" onClick={() => setNewRoundOpen(true)}>
              Request New Quotes (New Round)
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          <h2 className="text-base font-semibold">
            Comparable Quotations ({data.comparableQuotes.length}) — Lowest Total First
          </h2>
          {data.comparableQuotes.length === 0 ? (
            <p className="text-xs text-muted-foreground">No comparable quotes with delivery offered.</p>
          ) : (
            data.comparableQuotes.map((q, idx) => renderQuoteCard(q, idx))
          )}

          {data.noDeliveryQuotes.length > 0 && (
            <div className="space-y-3 pt-4 border-t">
              <h2 className="text-base font-semibold inline-flex items-center gap-2">
                <Truck className="h-4 w-4 text-muted-foreground" />
                No Delivery Service ({data.noDeliveryQuotes.length}) — Listed Separately
              </h2>
              {data.noDeliveryQuotes.map((q) => renderQuoteCard(q))}
            </div>
          )}
        </div>
      )}

      {/* Baseline linking for savings reports */}
      {data.baselines.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Link Baseline Prices (Savings Tracking)</CardTitle>
            <CardDescription>
              Link RFQ lines to pre-platform baseline items with the same unit so Buyer Reports can calculate verified savings.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {data.rfq.items.map((it) => {
              const matching = data.baselines.filter((b) => b.unitId === it.unit.id)
              return (
                <div key={it.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border p-3 text-xs">
                  <div>
                    <p className="font-semibold">{it.description}</p>
                    <p className="text-muted-foreground">{it.quantity} {it.unit.name}</p>
                  </div>
                  <select
                    value={it.baselinePriceId || ''}
                    onChange={(e) => void handleLinkBaseline(it.id, e.target.value)}
                    className="h-9 rounded-md border border-input bg-background px-2.5 text-xs min-w-[220px]"
                  >
                    <option value="">No baseline linked</option>
                    {matching.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.item} — ETB {formatEtb(b.unitPrice)} ({formatLabel(b.vatType)}, {b.priceDate.slice(0, 10)})
                      </option>
                    ))}
                  </select>
                </div>
              )
            })}
          </CardContent>
        </Card>
      )}

      {/* Award Dialog */}
      <Dialog open={Boolean(selectedQuote)} onOpenChange={(open) => !open && setSelectedQuote(null)}>
        {selectedQuote && (
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Award to {selectedQuote.supplier.name}</DialogTitle>
              <DialogDescription>
                {selectedQuote.number} • Comparable total: ETB {formatEtb(selectedQuote.comparableTotal)}. Supplier will have 48 hours to accept or decline.
              </DialogDescription>
            </DialogHeader>

            <BorderBeamFrame colorVariant="sunset" borderRadius={12} duration={8} strength={0.45}>
              <div className="space-y-4 rounded-xl bg-muted/25 p-4">
                {needsReason(selectedQuote) && (
                  <div className="space-y-1.5">
                    <Label className="text-xs">Reason for not choosing lowest total * (10–500 chars)</Label>
                    <textarea
                      rows={3}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="e.g. Faster delivery or stronger quality record..."
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
                    />
                  </div>
                )}

                {data.rfq.deliveryNeeded && selectedQuote.deliveryType === 'NOT_OFFERED' && (
                  <div className="space-y-1.5">
                    <Label className="text-xs">Estimated transport cost (ETB) *</Label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={transportCost}
                      onChange={(e) => setTransportCost(e.target.value)}
                      placeholder="800"
                    />
                  </div>
                )}

                <PinOtpInput
                  value={pin}
                  onChange={(next) => {
                    setPin(next)
                    if (pinError) setPinError(false)
                  }}
                  masked
                  allowReveal
                  disabled={awardBusy}
                  error={pinError}
                  label="Selector 6-Digit PIN *"
                  idPrefix="award-pin"
                />
              </div>
            </BorderBeamFrame>

            <DialogFooter>
              <Button variant="outline" onClick={() => setSelectedQuote(null)}>Cancel</Button>
              <Button variant="brand" disabled={awardBusy || pin.length !== 6} onClick={() => void handleAward()} className="gap-1.5">
                {awardBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                Confirm Award
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      {/* New Round Dialog */}
      <Dialog open={newRoundOpen} onOpenChange={setNewRoundOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Request New Quotes (Round {data.rfq.round + 1})</DialogTitle>
            <DialogDescription>
              Pick a future deadline (EAT) to reopen this RFQ and invite all eligible suppliers in {data.rfq.category.name} again.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label>New deadline (EAT) *</Label>
            <Input
              type="datetime-local"
              value={newRoundDeadline}
              onChange={(e) => setNewRoundDeadline(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewRoundOpen(false)}>Cancel</Button>
            <Button variant="brand" disabled={roundBusy || !newRoundDeadline} onClick={() => void handleNewRound()} className="gap-1.5">
              {roundBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              Open Round {data.rfq.round + 1}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default function CompareRfqPage() {
  return (
    <Suspense fallback={<div className="space-y-4"><Skeleton height={110} radius={12} /><Skeleton height={180} radius={12} /></div>}>
      <CompareRfqInner />
    </Suspense>
  )
}
