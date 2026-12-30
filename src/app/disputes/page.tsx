"use client"

import { useCallback, useEffect, useState } from 'react'
import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/affectui/shimmer-loader'
import { useToast } from '@/components/ui/toaster'
import { DISPUTE_STATUS_BADGE, formatLabel } from '@/lib/stage3-rules'
import { ArrowUpRight, MessageSquare, Scale } from 'lucide-react'

interface DisputeRow {
  id: string
  number: string
  status: string
  description: string
  messagesCount: number
  createdAt: string
  order: {
    number: string
    buyer: { name: string }
    supplier: { name: string }
  }
  openedByCompany: { name: string }
}

export default function DisputesPage() {
  const { toast } = useToast()
  const [disputes, setDisputes] = useState<DisputeRow[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/disputes')
      if (res.ok) setDisputes(await res.json())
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

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="relative overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="taf-stripe h-[3px] w-full" aria-hidden />
        <div className="p-6 sm:p-7">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary mb-2">
            <Scale className="h-3.5 w-3.5" /> Disputes
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Order Disputes</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Structured discussion between buyer, supplier, and platform admin. The platform handles no refunds.
          </p>
        </div>
      </div>

      {loading ? (
        [1, 2].map((n) => <Skeleton key={n} height={96} radius={12} />)
      ) : disputes.length === 0 ? (
        <Card>
          <CardContent className="py-14 text-center text-sm text-muted-foreground">
            No disputes found. Open one from an Order page if an issue arises.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {disputes.map((d) => (
            <Card key={d.id}>
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-primary">{d.number}</span>
                    <span className="font-mono text-xs text-muted-foreground">{d.order.number}</span>
                    <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${DISPUTE_STATUS_BADGE[d.status] || 'bg-muted border-border'}`}>
                      {formatLabel(d.status)}
                    </span>
                  </div>
                  <p className="text-sm font-medium line-clamp-1">{d.description}</p>
                  <p className="text-xs text-muted-foreground inline-flex flex-wrap items-center gap-x-3 gap-y-0.5">
                    <span>{d.order.buyer.name} vs {d.order.supplier.name}</span>
                    <span className="inline-flex items-center gap-1"><MessageSquare className="h-3 w-3" /> {d.messagesCount}</span>
                    <span>{new Date(d.createdAt).toLocaleDateString()}</span>
                  </p>
                </div>
                <Link href={`/disputes/${d.id}`} className="no-underline hover:no-underline shrink-0">
                  <Button variant="outline" size="sm" className="gap-1">
                    Open <ArrowUpRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
