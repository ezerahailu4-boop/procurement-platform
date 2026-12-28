"use client"

import { useEffect, useState } from 'react'
import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { BorderBeamFrame } from '@/components/ui/border-beam-frame'
import { Skeleton } from '@/components/affectui/shimmer-loader'
import { useToast } from '@/components/ui/toaster'
import { formatAddisDateTime } from '@/lib/stage2-rules'
import {
  PenLine,
  ShieldCheck,
  XCircle,
  CheckCircle2,
  AlertCircle,
  ArrowUpRight,
  Clock,
  Lock,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'

interface PendingRfq {
  id: string
  number: string
  title: string
  status: string
  deadline: string
  deadlinePassed: boolean
  signaturesNeeded: number
  signedCount: number
  alreadySignedByMe: boolean
  updatedAt: string
  itemsCount: number
  items?: { id: string; description: string; quantity: number; unit: { name: string } }[]
  category: { id: string; name: string }
  creator: { id: string; fullName: string }
}

interface BatchResult {
  rfqId: string
  number?: string
  ok: boolean
  status?: string
  error?: string
}

export default function SignQueuePage() {
  const { toast } = useToast()
  const [rfqs, setRfqs] = useState<PendingRfq[]>([])
  const [selected, setSelected] = useState<Record<string, boolean>>({})
  const [pin, setPin] = useState('')
  const [reason, setReason] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [results, setResults] = useState<BatchResult[] | null>(null)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})

  const loadQueue = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/rfqs?mode=sign')
      if (!res.ok) throw new Error()
      const data: PendingRfq[] = await res.json()
      setRfqs(data)
      setSelected({})
    } catch {
      toast({ title: 'Error', description: 'Failed to load signing queue.' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void loadQueue()
    })
    return () => cancelAnimationFrame(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const selectedIds = Object.entries(selected)
    .filter(([, checked]) => checked)
    .map(([id]) => id)

  const toggleAll = () => {
    const selectable = rfqs.filter((r) => !r.alreadySignedByMe && !r.deadlinePassed)
    if (selectedIds.length === selectable.length && selectable.length > 0) {
      setSelected({})
    } else {
      const next: Record<string, boolean> = {}
      for (const r of selectable) next[r.id] = true
      setSelected(next)
    }
  }

  const submitDecision = async (decision: 'SIGN' | 'REJECT') => {
    if (selectedIds.length === 0) {
      toast({ title: 'Select RFQs', description: 'Tick at least one RFQ first.' })
      return
    }
    if (decision === 'SIGN' && !/^\d{6}$/.test(pin)) {
      toast({ title: 'Invalid PIN', description: 'Enter your 6-digit signing PIN.' })
      return
    }
    if (decision === 'REJECT' && reason.trim().length < 10) {
      toast({ title: 'Reason required', description: 'Enter a 10–500 character rejection reason.' })
      return
    }

    const expectedUpdatedAt: Record<string, string> = {}
    for (const r of rfqs) {
      if (selected[r.id]) expectedUpdatedAt[r.id] = r.updatedAt
    }

    setSubmitting(true)
    setResults(null)
    try {
      const res = await fetch('/api/rfqs/sign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rfqIds: selectedIds,
          decision,
          pin: decision === 'SIGN' ? pin : undefined,
          reason: decision === 'REJECT' ? reason.trim() : undefined,
          expectedUpdatedAt,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast({ title: 'Action blocked', description: data.error || 'Could not process batch.' })
        return
      }
      setResults(data.results || [])
      setPin('')
      setReason('')
      toast({ title: decision === 'SIGN' ? 'Batch processed' : 'Rejection processed', description: data.message })
      await loadQueue()
    } catch {
      toast({ title: 'Error', description: 'Network error. Please try again.' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="relative overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="taf-stripe h-[3px] w-full" aria-hidden />
        <div className="p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-warning/35 bg-warning/10 px-2.5 py-0.5 text-xs font-semibold text-warning">
              <PenLine className="h-3 w-3" /> Web-Only Secure PIN Signing
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Batch Sign Queue</h1>
            <p className="text-sm text-muted-foreground">
              Tick one or more RFQs and enter your 6-digit PIN once. A wrong PIN signs none; 5 wrong attempts lock signing for 15 minutes.
            </p>
          </div>
          <Link href="/rfqs" className="no-underline hover:no-underline shrink-0">
            <Button variant="outline" size="sm">All RFQs</Button>
          </Link>
        </div>
      </div>

      {results && results.length > 0 && (
        <Card className="border-primary/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Batch Result Breakdown</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5">
            {results.map((r) => (
              <div
                key={r.rfqId}
                className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                  r.ok
                    ? 'border-success/30 bg-success/10 text-success'
                    : 'border-destructive/30 bg-destructive/10 text-destructive'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 font-medium">
                  {r.ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}
                  {r.number || r.rfqId}
                </span>
                <span>{r.ok ? `Moved to ${r.status}` : r.error}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Queue list */}
        <div className="lg:col-span-2 space-y-3">
          {loading ? (
            [1, 2, 3].map((n) => <Skeleton key={n} height={84} radius={12} />)
          ) : rfqs.length === 0 ? (
            <Card>
              <CardContent className="py-14 text-center space-y-2">
                <ShieldCheck className="h-9 w-9 mx-auto text-success" />
                <h2 className="text-base font-semibold">All caught up</h2>
                <p className="text-sm text-muted-foreground">No RFQs are currently waiting for your signature.</p>
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="flex items-center justify-between px-1">
                <span className="text-xs text-muted-foreground">
                  {rfqs.length} waiting • <strong className="text-foreground">{selectedIds.length}</strong> selected
                </span>
                <Button variant="ghost" size="sm" onClick={toggleAll} className="h-7 text-xs">
                  Toggle all eligible
                </Button>
              </div>
              {rfqs.map((r) => {
                const disabled = r.alreadySignedByMe || r.deadlinePassed
                const checked = Boolean(selected[r.id])
                return (
                  <Card
                    key={r.id}
                    className={`transition-colors ${checked ? 'border-primary bg-primary/[0.03]' : ''} ${disabled ? 'opacity-65' : ''}`}
                  >
                    <CardContent className="p-4 flex items-start gap-3">
                      <input
                        type="checkbox"
                        disabled={disabled}
                        checked={checked}
                        onChange={(e) =>
                          setSelected((prev) => ({ ...prev, [r.id]: e.target.checked }))
                        }
                        className="mt-1 h-4 w-4 rounded border-input accent-primary"
                      />
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-primary">{r.number}</span>
                          <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground">
                            {r.category.name}
                          </span>
                          <span className="text-xs font-semibold">
                            Signed {r.signedCount}/{r.signaturesNeeded}
                          </span>
                          {r.alreadySignedByMe && (
                            <span className="rounded-full bg-success/12 text-success px-2 py-0.5 text-xs font-semibold">
                              Signed by you
                            </span>
                          )}
                          {r.deadlinePassed && (
                            <span className="rounded-full bg-destructive/12 text-destructive px-2 py-0.5 text-xs font-semibold">
                              Deadline passed
                            </span>
                          )}
                        </div>
                        <p className="font-semibold text-sm">{r.title}</p>
                        <p className="text-xs text-muted-foreground inline-flex flex-wrap items-center gap-x-3 gap-y-0.5">
                          <span>By {r.creator.fullName}</span>
                          <span>{r.itemsCount} line item(s)</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" /> {formatAddisDateTime(r.deadline)} EAT
                          </span>
                        </p>
                        {r.items && r.items.length > 0 && (
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() => setExpanded((prev) => ({ ...prev, [r.id]: !prev[r.id] }))}
                              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                            >
                              {expanded[r.id] ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                              {expanded[r.id] ? 'Hide items' : `Preview ${r.items.length} item(s)`}
                            </button>
                            {expanded[r.id] && (
                              <div className="mt-1.5 rounded-lg border bg-muted/30 px-3 py-2 space-y-1 text-xs">
                                {r.items.map((it) => (
                                  <div key={it.id} className="flex items-center justify-between gap-2">
                                    <span className="truncate">{it.description}</span>
                                    <span className="shrink-0 font-semibold tabular-nums text-muted-foreground">
                                      {it.quantity} {it.unit.name}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      <Link href={`/rfqs/${r.id}`} className="no-underline hover:no-underline shrink-0">
                        <Button variant="ghost" size="sm" className="h-8 gap-1 text-xs">
                          Inspect <ArrowUpRight className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    </CardContent>
                  </Card>
                )
              })}
            </>
          )}
        </div>

        {/* Signing Action Panel */}
        <div>
          <BorderBeamFrame colorVariant="sunset" borderRadius={12} duration={8}>
            <Card className="border-0 shadow-none">
              <CardHeader>
                <CardTitle className="text-base inline-flex items-center gap-2">
                  <Lock className="h-4 w-4 text-primary" /> Authorise ({selectedIds.length})
                </CardTitle>
                <CardDescription>
                  Snapshots of your signature and company stamp are permanently attached to each signed RFQ.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs">6-Digit Signing PIN</Label>
                    <div className="flex gap-1" aria-hidden>
                      {[0, 1, 2, 3, 4, 5].map((i) => (
                        <span
                          key={i}
                          className={`h-2 w-2 rounded-full transition-colors ${
                            i < pin.length ? 'bg-primary' : 'bg-muted-foreground/30'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <Input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                    className="text-center tracking-[0.4em] font-mono text-base"
                  />
                </div>

                <Button
                  variant="brand"
                  className="w-full gap-1.5"
                  disabled={submitting || selectedIds.length === 0 || pin.length !== 6}
                  onClick={() => submitDecision('SIGN')}
                >
                  <ShieldCheck className="h-4 w-4" />
                  {submitting ? 'Signing...' : `Sign ${selectedIds.length || ''} Selected`}
                </Button>

                <div className="border-t pt-4 space-y-2.5">
                  <Label className="text-xs">Or reject with reason (10–500 chars)</Label>
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Explain what must be fixed before resending for signature..."
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
                  />
                  <Button
                    variant="outline"
                    className="w-full gap-1.5 text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
                    disabled={submitting || selectedIds.length === 0 || reason.trim().length < 10}
                    onClick={() => submitDecision('REJECT')}
                  >
                    <XCircle className="h-4 w-4" /> Reject Selected
                  </Button>
                </div>
              </CardContent>
            </Card>
          </BorderBeamFrame>
        </div>
      </div>
    </div>
  )
}
