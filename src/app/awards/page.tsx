"use client"

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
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
import { useToast } from '@/components/ui/toaster'
import { formatAddisDateTime, formatEtb } from '@/lib/stage2-rules'
import { STAGE3_QUOTE_STATUS_BADGE, formatLabel } from '@/lib/stage3-rules'
import { Award, CheckCircle2, XCircle, Loader2, ArrowUpRight, Clock } from 'lucide-react'

interface AwardItem {
  id: string
  number: string
  status: string
  total: number
  subtotal: number
  vatTotal: number
  deliveryType: string
  deliveryFee: number
  leadTimeDays: number
  paymentTerm: string
  declineReason: string | null
  awardExpired?: boolean
  rfq: {
    id: string
    number: string
    title: string
    awardExpiresAt: string | null
    company: { name: string; city: string }
    deliveryNeeded: boolean
    deliveryLocation: string | null
  }
  order: { id: string; number: string; status: string } | null
}

export default function AwardsPage() {
  const router = useRouter()
  const { toast } = useToast()
  const [awards, setAwards] = useState<AwardItem[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [declineTarget, setDeclineTarget] = useState<AwardItem | null>(null)
  const [declineReason, setDeclineReason] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/awards')
      if (res.ok) setAwards(await res.json())
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    const raf = requestAnimationFrame(() => void load())
    return () => cancelAnimationFrame(raf)
  }, [load])

  const respond = async (quotationId: string, decision: 'ACCEPT' | 'DECLINE', reason?: string) => {
    setBusyId(quotationId)
    try {
      const res = await fetch('/api/awards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quotationId, decision, reason }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast({ title: 'Action blocked', description: json.error || 'Something went wrong. Try again.' })
        return
      }
      toast({ title: decision === 'ACCEPT' ? 'Award Accepted' : 'Award Declined', description: json.message, variant: 'success' })
      setDeclineTarget(null)
      setDeclineReason('')
      if (decision === 'ACCEPT' && json.orderId) {
        router.push(`/orders/${json.orderId}`)
      } else {
        await load()
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="relative overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="taf-stripe h-[3px] w-full" aria-hidden />
        <div className="p-6 sm:p-7">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary mb-2">
            <Award className="h-3.5 w-3.5" /> Supplier Awards
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Award Responses</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Accepting creates one locked order. Declining or missing the 48-hour deadline returns the RFQ to the buyer.
          </p>
        </div>
      </div>

      {loading ? (
        [1, 2].map((n) => <Skeleton key={n} height={140} radius={12} />)
      ) : awards.length === 0 ? (
        <Card>
          <CardContent className="py-14 text-center space-y-2">
            <Award className="h-9 w-9 mx-auto text-muted-foreground opacity-45" />
            <p className="text-sm font-medium">No awards waiting.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {awards.map((a) => (
            <Card key={a.id} className={a.status === 'SELECTED' ? 'border-primary/45' : ''}>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-primary">{a.rfq.number}</span>
                    <span className="font-mono text-xs text-muted-foreground">{a.number}</span>
                    <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STAGE3_QUOTE_STATUS_BADGE[a.status] || 'bg-muted border-border'}`}>
                      {formatLabel(a.status)}
                    </span>
                  </div>
                  <p className="text-lg font-extrabold text-primary tabular-nums">
                    ETB {formatEtb(a.total)}
                  </p>
                </div>
                <CardTitle className="text-lg">{a.rfq.title}</CardTitle>
                <CardDescription>
                  Buyer: {a.rfq.company.name} ({a.rfq.company.city}) • {formatLabel(a.paymentTerm)} • {a.leadTimeDays}d lead
                  {a.rfq.awardExpiresAt && a.status === 'SELECTED' && (
                    <span className={`ml-2 inline-flex items-center gap-1 font-semibold ${a.awardExpired ? 'text-destructive' : 'text-warning'}`}>
                      <Clock className="h-3.5 w-3.5" />
                      {a.awardExpired
                        ? `Expired ${formatAddisDateTime(a.rfq.awardExpiresAt)} EAT`
                        : `Respond by ${formatAddisDateTime(a.rfq.awardExpiresAt)} EAT`}
                    </span>
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-0">
                {a.declineReason && (
                  <p className="text-xs text-destructive">Reason: {a.declineReason}</p>
                )}
                <div className="flex flex-wrap gap-2 ml-auto">
                  {a.order && (
                    <Link href={`/orders/${a.order.id}`} className="no-underline hover:no-underline">
                      <Button variant="outline" size="sm" className="gap-1">
                        Order {a.order.number} <ArrowUpRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  )}
                  {a.status === 'SELECTED' && !a.awardExpired && (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive gap-1"
                        disabled={busyId === a.id}
                        onClick={() => {
                          setDeclineTarget(a)
                          setDeclineReason('')
                        }}
                      >
                        <XCircle className="h-4 w-4" /> Decline
                      </Button>
                      <Button
                        variant="brand"
                        size="sm"
                        className="gap-1.5"
                        disabled={busyId === a.id}
                        onClick={() => void respond(a.id, 'ACCEPT')}
                      >
                        {busyId === a.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                        Accept &amp; Create Order
                      </Button>
                    </>
                  )}
                  {a.status === 'SELECTED' && a.awardExpired && (
                    <span className="rounded-full border border-destructive/30 bg-destructive/10 px-2.5 py-1 text-xs font-semibold text-destructive">
                      Response window expired
                    </span>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={Boolean(declineTarget)} onOpenChange={(open) => !open && setDeclineTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Decline Award</DialogTitle>
            <DialogDescription>
              Provide a reason (10–500 characters). The RFQ will return to the buyer to select another quote.
            </DialogDescription>
          </DialogHeader>
          <textarea
            rows={3}
            value={declineReason}
            onChange={(e) => setDeclineReason(e.target.value)}
            placeholder="e.g. Out of stock for the requested delivery date..."
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeclineTarget(null)}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={!declineTarget || declineReason.trim().length < 10 || busyId === declineTarget.id}
              onClick={() => declineTarget && void respond(declineTarget.id, 'DECLINE', declineReason.trim())}
            >
              Confirm Decline
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
