"use client"

import { useCallback, useEffect, useState } from 'react'
import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/affectui/shimmer-loader'
import { useToast } from '@/components/ui/toaster'
import { formatEtb } from '@/lib/stage2-rules'
import {
  DELIVERY_STATUS_BADGE,
  ORDER_STATUS_BADGE,
  PAYMENT_STATUS_BADGE,
  formatLabel,
} from '@/lib/stage3-rules'
import { ArrowUpRight, PackageCheck, RefreshCw } from 'lucide-react'

interface OrderRow {
  id: string
  number: string
  status: string
  deliveryStatus: string
  paymentTerm: string
  paymentStatus: string | null
  total: number
  createdAt: string
  buyer: { name: string }
  supplier: { name: string }
  rfq: { number: string; title: string }
  viewerSide: 'BUYER' | 'SUPPLIER' | 'ADMIN'
}

export default function OrdersPage() {
  const { toast } = useToast()
  const [orders, setOrders] = useState<OrderRow[]>([])
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState('ALL')
  const [search, setSearch] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams()
      if (status !== 'ALL') qs.set('status', status)
      if (search.trim()) qs.set('search', search.trim())
      if (from) qs.set('from', from)
      if (to) qs.set('to', to)
      const res = await fetch(`/api/orders?${qs}`)
      const json = await res.json()
      if (!res.ok) {
        toast({ title: 'Error', description: json.error || 'Could not load orders.' })
        return
      }
      setOrders(json)
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    } finally {
      setLoading(false)
    }
  }, [status, search, from, to, toast])

  useEffect(() => {
    const raf = requestAnimationFrame(() => void load())
    return () => cancelAnimationFrame(raf)
  }, [load])

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="taf-stripe h-[3px] w-full" aria-hidden />
        <div className="p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
              <PackageCheck className="h-3.5 w-3.5" /> Order Tracking
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Orders</h1>
            <p className="text-sm text-muted-foreground">
              Track locked awarded prices, delivery steps, advance payment references, and receipts.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => void load()} className="gap-1.5 shrink-0">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Filters</CardTitle>
          <CardDescription>{orders.length} order(s)</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Search</Label>
              <Input
                placeholder="Order #, company, RFQ..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Status</Label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="ALL">All statuses</option>
                <option value="OPEN">Open</option>
                <option value="CLOSED">Closed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">From date</Label>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">To date</Label>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
          </div>

          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((n) => <Skeleton key={n} height={54} radius={10} />)}
            </div>
          ) : orders.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">No orders yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50 text-xs">
                    <th className="p-3 text-left font-medium">Order</th>
                    <th className="p-3 text-left font-medium">Counterparty</th>
                    <th className="p-3 text-right font-medium">Total</th>
                    <th className="p-3 text-left font-medium">Status</th>
                    <th className="p-3 text-left font-medium">Delivery</th>
                    <th className="p-3 text-left font-medium">Payment</th>
                    <th className="p-3 text-left font-medium">Date</th>
                    <th className="p-3 text-right font-medium">Open</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o.id} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="p-3">
                        <div className="font-mono text-xs font-bold text-primary">{o.number}</div>
                        <div className="text-xs text-muted-foreground truncate max-w-[180px]">{o.rfq.title}</div>
                      </td>
                      <td className="p-3 text-xs font-medium">
                        {o.viewerSide === 'BUYER'
                          ? o.supplier.name
                          : o.viewerSide === 'SUPPLIER'
                            ? o.buyer.name
                            : `${o.buyer.name} → ${o.supplier.name}`}
                      </td>
                      <td className="p-3 text-right text-xs font-bold tabular-nums">
                        ETB {formatEtb(o.total)}
                      </td>
                      <td className="p-3">
                        <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${ORDER_STATUS_BADGE[o.status] || 'bg-muted border-border'}`}>
                          {formatLabel(o.status)}
                        </span>
                      </td>
                      <td className="p-3">
                        <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${DELIVERY_STATUS_BADGE[o.deliveryStatus] || 'bg-muted border-border'}`}>
                          {formatLabel(o.deliveryStatus)}
                        </span>
                      </td>
                      <td className="p-3">
                        {o.paymentTerm === 'BEFORE_DELIVERY' && o.paymentStatus ? (
                          <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${PAYMENT_STATUS_BADGE[o.paymentStatus] || 'bg-muted border-border'}`}>
                            {formatLabel(o.paymentStatus)}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">Pay after delivery</span>
                        )}
                      </td>
                      <td className="p-3 text-xs text-muted-foreground">
                        {new Date(o.createdAt).toLocaleDateString()}
                      </td>
                      <td className="p-3 text-right">
                        <Link href={`/orders/${o.id}`} className="no-underline hover:no-underline">
                          <Button variant="ghost" size="sm" className="h-8 gap-1 text-xs">
                            View <ArrowUpRight className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
