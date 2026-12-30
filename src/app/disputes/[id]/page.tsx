"use client"

import { Suspense, useCallback, useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/affectui/shimmer-loader'
import { useSession } from '@/hooks/use-session'
import { useToast } from '@/components/ui/toaster'
import { formatAddisDateTime } from '@/lib/stage2-rules'
import { DISPUTE_STATUS_BADGE, formatLabel } from '@/lib/stage3-rules'
import { ArrowLeft, ExternalLink, Loader2, Send } from 'lucide-react'

interface DisputeDetail {
  id: string
  number: string
  status: string
  description: string
  attachmentUrl: string | null
  outcome: string | null
  createdAt: string
  order: {
    id: string
    number: string
    buyer: { name: string }
    supplier: { name: string }
  }
  openedByCompany: { name: string }
  messages: {
    id: string
    senderRole: string
    senderName: string
    body: string
    attachmentUrl: string | null
    createdAt: string
  }[]
}

function DisputeDetailInner() {
  const params = useParams<{ id: string }>()
  const { user } = useSession()
  const { toast } = useToast()
  const id = params?.id

  const [dispute, setDispute] = useState<DisputeDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [body, setBody] = useState('')
  const [outcome, setOutcome] = useState('')
  const [busy, setBusy] = useState(false)

  const isAdmin = user?.role === 'PLATFORM_ADMIN'

  const load = useCallback(async () => {
    if (!id) return
    setLoading(true)
    try {
      const res = await fetch(`/api/disputes/${encodeURIComponent(id)}`)
      const json = await res.json()
      if (res.ok) {
        setDispute(json)
        setOutcome(json.outcome || '')
      } else {
        toast({ title: 'Error', description: json.error || 'Could not load dispute.' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    } finally {
      setLoading(false)
    }
  }, [id, toast])

  useEffect(() => {
    const raf = requestAnimationFrame(() => void load())
    return () => cancelAnimationFrame(raf)
  }, [load])

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!id || !body.trim()) return
    setBusy(true)
    try {
      const res = await fetch(`/api/disputes/${encodeURIComponent(id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: body.trim() }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast({ title: 'Error', description: json.error || 'Could not post reply.' })
        return
      }
      setBody('')
      await load()
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    } finally {
      setBusy(false)
    }
  }

  const updateStatus = async (status: string) => {
    if (!id) return
    setBusy(true)
    try {
      const res = await fetch(`/api/disputes/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, outcome: outcome.trim() || undefined }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast({ title: 'Error', description: json.error || 'Could not update status.' })
        return
      }
      toast({ title: 'Updated', description: json.message })
      await load()
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    } finally {
      setBusy(false)
    }
  }

  if (loading || !dispute) {
    return (
      <div className="space-y-4">
        <Skeleton height={120} radius={12} />
        <Skeleton height={220} radius={12} />
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/disputes" className="no-underline hover:no-underline">
          <Button variant="outline" size="sm" className="gap-1.5">
            <ArrowLeft className="h-4 w-4" /> All Disputes
          </Button>
        </Link>
        <Link href={`/orders/${dispute.order.id}`} className="no-underline hover:no-underline">
          <Button variant="ghost" size="sm">Open Order {dispute.order.number}</Button>
        </Link>
      </div>

      <Card className="overflow-hidden">
        <div className="taf-stripe h-[3px] w-full" aria-hidden />
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-bold text-primary">{dispute.number}</span>
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${DISPUTE_STATUS_BADGE[dispute.status] || 'bg-muted border-border'}`}>
              {formatLabel(dispute.status)}
            </span>
          </div>
          <CardTitle className="text-xl">{dispute.order.buyer.name} vs {dispute.order.supplier.name}</CardTitle>
          <CardDescription>
            Opened by {dispute.openedByCompany.name} • {formatAddisDateTime(dispute.createdAt)} EAT
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p className="whitespace-pre-line">{dispute.description}</p>
          {dispute.attachmentUrl && (
            <a href={dispute.attachmentUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
              View attachment <ExternalLink className="h-3 w-3" />
            </a>
          )}
          {dispute.outcome && (
            <div className="rounded-lg border border-success/30 bg-success/10 p-3 text-xs">
              <strong>Recorded Outcome:</strong> {dispute.outcome}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Admin Controls */}
      {isAdmin && (dispute.status === 'OPEN' || dispute.status === 'IN_DISCUSSION') && (
        <Card className="border-primary/35">
          <CardHeader>
            <CardTitle className="text-base">Admin Resolution</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Recorded outcome / notes</Label>
              <textarea
                rows={2}
                value={outcome}
                onChange={(e) => setOutcome(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
                placeholder="Record the resolution outcome (no refunds handled on platform)..."
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {dispute.status === 'OPEN' && (
                <Button variant="outline" size="sm" disabled={busy} onClick={() => void updateStatus('IN_DISCUSSION')}>
                  Mark In Discussion
                </Button>
              )}
              <Button variant="brand" size="sm" disabled={busy} onClick={() => void updateStatus('RESOLVED')}>
                Mark Resolved
              </Button>
              <Button variant="outline" size="sm" disabled={busy} onClick={() => void updateStatus('REFERRED_TO_ARBITRATION')}>
                Refer to Arbitration
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Messages */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Discussion Thread ({dispute.messages.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {dispute.messages.length === 0 ? (
            <p className="text-xs text-muted-foreground">No replies yet.</p>
          ) : (
            dispute.messages.map((m) => (
              <div key={m.id} className="rounded-lg border bg-muted/25 p-3 space-y-1 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">
                    {m.senderName}{' '}
                    <span className="ml-1 rounded bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground">
                      {m.senderRole}
                    </span>
                  </span>
                  <span className="text-muted-foreground">{formatAddisDateTime(m.createdAt)} EAT</span>
                </div>
                <p className="text-foreground whitespace-pre-line">{m.body}</p>
              </div>
            ))
          )}

          <form onSubmit={sendReply} className="space-y-2 pt-3 border-t">
            <textarea
              rows={3}
              maxLength={1000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write a reply..."
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            />
            <Button type="submit" variant="brand" size="sm" disabled={busy || !body.trim()} className="gap-1.5">
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              Post Reply
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

export default function DisputeDetailPage() {
  return (
    <Suspense fallback={<div className="space-y-4"><Skeleton height={120} radius={12} /><Skeleton height={220} radius={12} /></div>}>
      <DisputeDetailInner />
    </Suspense>
  )
}
