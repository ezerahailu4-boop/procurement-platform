"use client"

import { useCallback, useEffect, useState } from 'react'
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
import { NumberTicker } from '@/components/affectui/number-ticker'
import { useToast } from '@/components/ui/toaster'
import { formatEtb } from '@/lib/stage2-rules'
import { ShieldCheck, Building2, AlertTriangle, Scale, Bell, ClipboardList, PackageCheck, Flag, CheckCircle2 } from 'lucide-react'

interface AdminOverview {
  pendingCompanies: number
  pendingCancellations: number
  openDisputes: number
  expiringLicences: number
  failedTelegram: number
  openRfqs: number
  openOrders: number
}

interface CancelReview {
  id: string
  status: string
  reason: string
  decisionNote: string | null
  createdAt: string
  order: { id: string; number: string; status: string; paymentStatus: string | null; total: number; buyer: { name: string } }
  supplier: { id: string; name: string }
}

export default function AdminPanelPage() {
  const { toast } = useToast()
  const [overview, setOverview] = useState<AdminOverview | null>(null)
  const [reviews, setReviews] = useState<CancelReview[]>([])
  const [loading, setLoading] = useState(true)
  const [target, setTarget] = useState<CancelReview | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [ovRes, crRes] = await Promise.all([
        fetch('/api/admin/overview'),
        fetch('/api/cancellation-reviews'),
      ])
      if (ovRes.ok) setOverview(await ovRes.json())
      if (crRes.ok) setReviews(await crRes.json())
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

  const decide = async (reviewId: string, decision: 'ACCEPTED' | 'FLAGGED', decisionNote?: string) => {
    setBusy(true)
    try {
      const res = await fetch('/api/cancellation-reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviewId, decision, note: decisionNote }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast({ title: 'Error', description: json.error || 'Could not record decision.' })
        return
      }
      toast({ title: 'Reviewed', description: json.message, variant: 'success' })
      setTarget(null)
      setNote('')
      await load()
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    } finally {
      setBusy(false)
    }
  }

  const cards = overview
    ? [
        { label: 'Pending Companies', value: overview.pendingCompanies, href: '/companies', icon: Building2 },
        { label: 'Cancellations to Review', value: overview.pendingCancellations, href: '/admin', icon: Flag },
        { label: 'Open Disputes', value: overview.openDisputes, href: '/disputes', icon: Scale },
        { label: 'Licences Expiring (30d)', value: overview.expiringLicences, href: '/companies', icon: AlertTriangle },
        { label: 'Failed Telegram Alerts', value: overview.failedTelegram, href: '/notifications', icon: Bell },
        { label: 'Open RFQs', value: overview.openRfqs, href: '/rfqs', icon: ClipboardList },
        { label: 'Open Orders', value: overview.openOrders, href: '/orders', icon: PackageCheck },
      ]
    : []

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="taf-stripe h-[3px] w-full" aria-hidden />
        <div className="p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
              <ShieldCheck className="h-3.5 w-3.5" /> Platform Admin Control
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Admin Home</h1>
            <p className="text-sm text-muted-foreground">
              Monitor companies, cancellation reviews, disputes, expiring licences, and platform reports.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/reports?scope=platform"><Button variant="outline" size="sm">Platform Reports</Button></Link>
            <Link href="/activity-logs"><Button variant="outline" size="sm">Activity Logs</Button></Link>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => <Skeleton key={n} height={96} radius={12} />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {cards.map((c) => {
            const Icon = c.icon
            return (
              <Link key={c.label} href={c.href} className="no-underline hover:no-underline">
                <Card className="hover:border-primary/40 transition-colors h-full">
                  <CardContent className="p-5 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-muted-foreground">{c.label}</p>
                      <p className="text-3xl font-extrabold tabular-nums mt-1">
                        <NumberTicker value={c.value} />
                      </p>
                    </div>
                    <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <Icon className="h-5 w-5" />
                    </div>
                  </CardContent>
                </Card>
              </Link>
            )
          })}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Cancellation Reviews</CardTitle>
          <CardDescription>
            Flagging warns the supplier. Three flagged cancellations in 90 days lower search ranking.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {reviews.length === 0 ? (
            <p className="text-xs text-muted-foreground">No cancellations awaiting review.</p>
          ) : (
            reviews.map((r) => (
              <div key={r.id} className="rounded-lg border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-primary">{r.order.number}</span>
                    <span className="font-semibold">{r.supplier.name}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                      r.status === 'PENDING' ? 'bg-warning/15 text-warning' : r.status === 'FLAGGED' ? 'bg-destructive/12 text-destructive' : 'bg-success/12 text-success'
                    }`}>
                      {r.status}
                    </span>
                    <span className="text-muted-foreground tabular-nums">ETB {formatEtb(r.order.total)}</span>
                  </div>
                  <p className="text-foreground">{r.reason}</p>
                  {r.decisionNote && <p className="text-muted-foreground">Admin note: {r.decisionNote}</p>}
                </div>
                {r.status === 'PENDING' && (
                  <div className="flex gap-2 shrink-0">
                    <Button variant="outline" size="sm" disabled={busy} onClick={() => void decide(r.id, 'ACCEPTED')} className="gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Accept
                    </Button>
                    <Button variant="destructive" size="sm" disabled={busy} onClick={() => { setTarget(r); setNote('') }} className="gap-1">
                      <Flag className="h-3.5 w-3.5" /> Flag
                    </Button>
                  </div>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Dialog open={Boolean(target)} onOpenChange={(open) => !open && setTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Flag Cancellation</DialogTitle>
            <DialogDescription>
              A note (10–500 chars) is required. This sends a warning to {target?.supplier.name}.
            </DialogDescription>
          </DialogHeader>
          <textarea
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            placeholder="Reason for flagging this cancellation..."
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setTarget(null)}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={!target || note.trim().length < 10 || busy}
              onClick={() => target && void decide(target.id, 'FLAGGED', note.trim())}
            >
              Confirm Flag
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
