"use client"

import { Suspense, useCallback, useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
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
import { FileUpload } from '@/components/upload/file-upload'
import { CopyButton } from '@/components/ui/copy-button'
import { Skeleton } from '@/components/affectui/shimmer-loader'
import { useToast } from '@/components/ui/toaster'
import { formatAddisDateTime, formatEtb } from '@/lib/stage2-rules'
import {
  DELIVERY_STATUS_BADGE,
  DISPUTE_STATUS_BADGE,
  ORDER_STATUS_BADGE,
  PAYMENT_STATUS_BADGE,
  formatLabel,
  nextDeliveryStatus,
} from '@/lib/stage3-rules'
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Scale,
  Star,
  Truck,
  XCircle,
  CreditCard,
  ShieldAlert,
} from 'lucide-react'

interface OrderDetail {
  id: string
  number: string
  status: string
  subtotal: number
  vatTotal: number
  deliveryType: string
  deliveryFee: number
  estimatedTransportCost: number | null
  total: number
  leadTimeDays: number
  paymentTerm: 'BEFORE_DELIVERY' | 'AFTER_DELIVERY'
  deliveryNeeded: boolean
  deliveryLocation: string | null
  deliveryStatus: string
  expectedDeliveryDate: string | null
  goodsReceivedAt: string | null
  goodsReceivedByName: string | null
  paymentStatus: string | null
  paymentReference: string | null
  paymentAttachmentUrl: string | null
  paymentNote: string | null
  cancelReason: string | null
  closeReason: string | null
  createdAt: string
  buyer: { name: string; city: string; phone: string }
  supplier: { name: string; city: string; phone: string }
  rfq: { id: string; number: string; title: string }
  quotation: { number: string; notes: string | null }
  items: { id: string; description: string; quantity: number; unitName: string; unitPrice: number; vatType: string; lineTotal: number }[]
  events: { id: string; actorName: string | null; type: string; note: string | null; createdAt: string }[]
  disputes: { id: string; number: string; status: string; description: string; createdAt: string }[]
  review: { id: string; stars: number; comment: string | null } | null
  viewerSide: 'BUYER' | 'SUPPLIER' | 'ADMIN'
  permissions: {
    canPay: boolean
    canReceive: boolean
    canCancel: boolean
    canReview: boolean
    canDeliver: boolean
    canConfirmPayment: boolean
    isAdmin: boolean
  }
}

function OrderDetailInner() {
  const params = useParams<{ id: string }>()
  const { toast } = useToast()
  const id = params?.id

  const [order, setOrder] = useState<OrderDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  const [expectedDate, setExpectedDate] = useState('')
  const [paymentRef, setPaymentRef] = useState('')
  const [paymentUrl, setPaymentUrl] = useState('')
  const [paymentNote, setPaymentNote] = useState('')

  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [adminCloseOpen, setAdminCloseOpen] = useState(false)
  const [adminCloseReason, setAdminCloseReason] = useState('')

  const [disputeOpen, setDisputeOpen] = useState(false)
  const [disputeDesc, setDisputeDesc] = useState('')
  const [disputeUrl, setDisputeUrl] = useState('')

  const [stars, setStars] = useState(5)
  const [comment, setComment] = useState('')

  const load = useCallback(async () => {
    if (!id) return
    setLoading(true)
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(id)}`)
      const json = await res.json()
      if (!res.ok) {
        toast({ title: 'Error', description: json.error || 'Unable to load order.' })
        return
      }
      setOrder(json)
      setPaymentRef(json.paymentReference || '')
      setPaymentUrl(json.paymentAttachmentUrl || '')
      setExpectedDate(json.expectedDeliveryDate ? json.expectedDeliveryDate.slice(0, 10) : '')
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

  const patchOrder = async (payload: Record<string, unknown>, onSuccess?: () => void) => {
    if (!id) return
    setBusy(true)
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (!res.ok) {
        toast({ title: 'Action blocked', description: json.error || 'Something went wrong. Try again.' })
        return
      }
      toast({ title: 'Updated', description: json.message, variant: 'success' })
      onSuccess?.()
      await load()
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    } finally {
      setBusy(false)
    }
  }

  const openDispute = async () => {
    if (!order || disputeDesc.trim().length < 10) return
    setBusy(true)
    try {
      const res = await fetch('/api/disputes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: order.id,
          description: disputeDesc.trim(),
          attachmentUrl: disputeUrl || undefined,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast({ title: 'Error', description: json.error || 'Could not open dispute.' })
        return
      }
      toast({ title: 'Dispute opened', description: json.message, variant: 'success' })
      setDisputeOpen(false)
      setDisputeDesc('')
      setDisputeUrl('')
      await load()
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    } finally {
      setBusy(false)
    }
  }

  const submitReview = async () => {
    if (!order) return
    setBusy(true)
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: order.id, stars, comment: comment.trim() || undefined }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast({ title: 'Error', description: json.error || 'Could not submit review.' })
        return
      }
      toast({ title: 'Review submitted', description: 'Thank you for rating this supplier.', variant: 'success' })
      await load()
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    } finally {
      setBusy(false)
    }
  }

  if (loading || !order) {
    return (
      <div className="space-y-4">
        <Skeleton height={120} radius={12} />
        <Skeleton height={220} radius={12} />
      </div>
    )
  }

  const nextDeliv = nextDeliveryStatus(order.deliveryStatus)
  const canReviewNow =
    order.permissions.canReview &&
    !order.review &&
    (Boolean(order.goodsReceivedAt) || order.status === 'CANCELLED')

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/orders" className="no-underline hover:no-underline">
          <Button variant="outline" size="sm" className="gap-1.5">
            <ArrowLeft className="h-4 w-4" /> Back to Orders
          </Button>
        </Link>
        <div className="flex flex-wrap gap-2">
          {order.viewerSide !== 'ADMIN' && (
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setDisputeOpen(true)}>
              <Scale className="h-3.5 w-3.5" /> Open Dispute
            </Button>
          )}
          {order.status === 'OPEN' && order.permissions.canCancel && order.deliveryStatus !== 'DELIVERED' && (
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
              onClick={() => setCancelOpen(true)}
            >
              <XCircle className="h-3.5 w-3.5" /> Cancel Order
            </Button>
          )}
          {order.status === 'OPEN' && order.permissions.isAdmin && (
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setAdminCloseOpen(true)}>
              <ShieldAlert className="h-3.5 w-3.5" /> Admin Close
            </Button>
          )}
        </div>
      </div>

      {/* Header */}
      <Card className="overflow-hidden">
        <div className="taf-stripe h-[3px] w-full" aria-hidden />
        <CardContent className="p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-bold text-primary">{order.number}</span>
            <CopyButton value={order.number} label="Copy #" className="h-7 px-2" />
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${ORDER_STATUS_BADGE[order.status] || 'bg-muted border-border'}`}>
              {formatLabel(order.status)}
            </span>
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${DELIVERY_STATUS_BADGE[order.deliveryStatus] || 'bg-muted border-border'}`}>
              Delivery: {formatLabel(order.deliveryStatus)}
            </span>
            {order.paymentTerm === 'BEFORE_DELIVERY' && order.paymentStatus && (
              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${PAYMENT_STATUS_BADGE[order.paymentStatus] || 'bg-muted border-border'}`}>
                Payment: {formatLabel(order.paymentStatus)}
              </span>
            )}
          </div>

          <h1 className="text-2xl font-bold tracking-tight">{order.rfq.title}</h1>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-lg border bg-muted/30 p-3">
              <p className="text-muted-foreground">Buyer</p>
              <p className="font-semibold text-sm">{order.buyer.name}</p>
              <p className="text-muted-foreground">{order.buyer.city} • {order.buyer.phone}</p>
            </div>
            <div className="rounded-lg border bg-muted/30 p-3">
              <p className="text-muted-foreground">Supplier</p>
              <p className="font-semibold text-sm">{order.supplier.name}</p>
              <p className="text-muted-foreground">{order.supplier.city} • {order.supplier.phone}</p>
            </div>
            <div className="rounded-lg border bg-muted/30 p-3 tabular-nums">
              <p className="text-muted-foreground">Locked Order Total ({formatLabel(order.paymentTerm)})</p>
              <p className="font-extrabold text-lg text-primary">ETB {formatEtb(order.total)}</p>
              <p className="text-muted-foreground">{order.rfq.number} • {order.quotation.number}</p>
            </div>
          </div>
          {order.cancelReason && (
            <p className="text-xs text-destructive font-medium">Cancelled: {order.cancelReason}</p>
          )}
          {order.closeReason && (
            <p className="text-xs text-muted-foreground">Admin close reason: {order.closeReason}</p>
          )}
        </CardContent>
      </Card>

      {/* Action Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Payment (pay-before orders ONLY per Stage 3 spec p.5) */}
        {order.paymentTerm === 'BEFORE_DELIVERY' && order.paymentStatus && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base inline-flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-primary" /> Pay-Before Payment Reference
              </CardTitle>
              <CardDescription>
                The platform only records payment references and never holds money.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {order.paymentReference && (
                <div className="rounded-lg border bg-muted/30 p-3 space-y-1">
                  <p>Reference: <strong className="font-mono">{order.paymentReference}</strong></p>
                  {order.paymentAttachmentUrl && (
                    <a href={order.paymentAttachmentUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
                      View attachment <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {order.paymentNote && <p className="text-destructive">Supplier note: {order.paymentNote}</p>}
                </div>
              )}

              {order.status === 'OPEN' && order.permissions.canPay && (order.paymentStatus === 'UNPAID' || order.paymentStatus === 'NOT_FOUND') && (
                <div className="space-y-3 pt-2 border-t">
                  <div className="space-y-1">
                    <Label className="text-xs">Payment reference (optional, max 100)</Label>
                    <Input value={paymentRef} maxLength={100} onChange={(e) => setPaymentRef(e.target.value)} placeholder="Bank ref / transaction #..." />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Receipt PDF or image (max 5 MB)</Label>
                    <FileUpload accept=".pdf,.jpg,.jpeg,.png" maxSizeMB={5} imageOnly={false} folder="payments" onUpload={(r) => setPaymentUrl(r.url)} />
                  </div>
                  <Button
                    variant="brand"
                    size="sm"
                    disabled={busy || (!paymentRef.trim() && !paymentUrl)}
                    onClick={() => void patchOrder({ action: 'payment_submit', paymentReference: paymentRef.trim() || null, paymentAttachmentUrl: paymentUrl || null })}
                    className="gap-1.5"
                  >
                    {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Send Payment Reference
                  </Button>
                </div>
              )}

              {order.status === 'OPEN' && order.permissions.canConfirmPayment && order.paymentStatus === 'SUBMITTED' && (
                <div className="space-y-2.5 pt-2 border-t">
                  <textarea
                    rows={2}
                    value={paymentNote}
                    onChange={(e) => setPaymentNote(e.target.value)}
                    placeholder="Note (10–500 chars required if marking Not Found)..."
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="brand"
                      size="sm"
                      disabled={busy}
                      onClick={() => void patchOrder({ action: 'payment_confirm', result: 'CONFIRMED', note: paymentNote.trim() || null })}
                    >
                      Confirm Received
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-destructive border-destructive/30"
                      disabled={busy || paymentNote.trim().length < 10}
                      onClick={() => void patchOrder({ action: 'payment_confirm', result: 'NOT_FOUND', note: paymentNote.trim() })}
                    >
                      Mark Not Found
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Delivery & Goods Received */}
        <Card className={order.paymentTerm === 'AFTER_DELIVERY' ? 'lg:col-span-2' : ''}>
          <CardHeader>
            <CardTitle className="text-base inline-flex items-center gap-2">
              <Truck className="h-4 w-4 text-primary" /> Delivery &amp; Receipt
            </CardTitle>
            <CardDescription>
              {order.deliveryNeeded ? `Deliver to ${order.deliveryLocation || 'buyer location'}` : 'Buyer will collect'}
              {order.expectedDeliveryDate ? ` • Expected: ${new Date(order.expectedDeliveryDate).toLocaleDateString()}` : ''}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Step progress */}
            <div className="grid grid-cols-4 gap-2 text-xs">
              {['NOT_STARTED', 'PROCESSING', 'OUT_FOR_DELIVERY', 'DELIVERED'].map((step, i) => {
                const active = ['NOT_STARTED', 'PROCESSING', 'OUT_FOR_DELIVERY', 'DELIVERED'].indexOf(order.deliveryStatus) >= i
                return (
                  <div key={step} className="space-y-1">
                    <div className={`h-1.5 rounded-full ${active ? 'bg-success' : 'bg-muted'}`} />
                    <p className={`text-xs ${active ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>
                      {formatLabel(step)}
                    </p>
                  </div>
                )
              })}
            </div>

            {order.status === 'OPEN' && order.permissions.canDeliver && nextDeliv && (
              <div className="flex flex-col sm:flex-row sm:items-end gap-3 pt-2 border-t">
                <div className="space-y-1 flex-1">
                  <Label className="text-xs">Expected delivery date (optional, today or later)</Label>
                  <Input type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} />
                </div>
                <Button
                  variant="brand"
                  size="sm"
                  disabled={busy}
                  onClick={() => void patchOrder({ action: 'delivery', deliveryStatus: nextDeliv, expectedDeliveryDate: expectedDate || null })}
                  className="gap-1.5"
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Mark {formatLabel(nextDeliv)}
                </Button>
              </div>
            )}

            {order.goodsReceivedAt ? (
              <div className="rounded-lg border border-success/30 bg-success/10 p-3 text-xs flex items-center gap-2 text-success font-medium">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                Goods confirmed received by {order.goodsReceivedByName} on {formatAddisDateTime(order.goodsReceivedAt)} EAT.
              </div>
            ) : (
              order.status === 'OPEN' &&
              order.permissions.canReceive &&
              order.deliveryStatus === 'DELIVERED' && (
                <div className="pt-2 border-t">
                  <Button
                    variant="brand"
                    size="sm"
                    disabled={busy}
                    onClick={() => void patchOrder({ action: 'goods_received' })}
                    className="gap-1.5"
                  >
                    <CheckCircle2 className="h-4 w-4" /> Confirm Goods Received
                  </Button>
                </div>
              )
            )}
          </CardContent>
        </Card>
      </div>

      {/* Items table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Locked Awarded Items</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b bg-muted/40">
                  <th className="p-2.5 text-left">Item</th>
                  <th className="p-2.5 text-right">Qty</th>
                  <th className="p-2.5 text-right">Unit Price</th>
                  <th className="p-2.5 text-right">VAT</th>
                  <th className="p-2.5 text-right">Line Total</th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((it) => (
                  <tr key={it.id} className="border-b last:border-0">
                    <td className="p-2.5 font-medium">{it.description}</td>
                    <td className="p-2.5 text-right tabular-nums">{it.quantity} {it.unitName}</td>
                    <td className="p-2.5 text-right tabular-nums">ETB {formatEtb(it.unitPrice)}</td>
                    <td className="p-2.5 text-right">{formatLabel(it.vatType)}</td>
                    <td className="p-2.5 text-right font-bold tabular-nums">ETB {formatEtb(it.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 pt-3 border-t flex flex-col items-end gap-1 text-xs tabular-nums">
            <div>Subtotal: <strong>ETB {formatEtb(order.subtotal)}</strong></div>
            <div>VAT: <strong>ETB {formatEtb(order.vatTotal)}</strong></div>
            <div>Delivery: <strong>{order.deliveryType === 'FREE' ? 'Free delivery' : `ETB ${formatEtb(order.deliveryFee)}`}</strong></div>
            <div className="text-sm font-extrabold text-primary">Total: ETB {formatEtb(order.total)}</div>
          </div>
        </CardContent>
      </Card>

      {/* Review & Disputes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {(order.review || canReviewNow) && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base inline-flex items-center gap-2">
                <Star className="h-4 w-4 text-warning" /> Supplier Review
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {order.review ? (
                <div className="space-y-1 text-xs">
                  <div className="flex gap-0.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star key={n} className={`h-4 w-4 ${n <= order.review!.stars ? 'text-warning fill-warning' : 'text-muted-foreground/30'}`} />
                    ))}
                  </div>
                  {order.review.comment && <p className="text-foreground">{order.review.comment}</p>}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} type="button" onClick={() => setStars(n)} aria-label={`${n} stars`}>
                        <Star className={`h-6 w-6 transition-colors ${n <= stars ? 'text-warning fill-warning' : 'text-muted-foreground/30'}`} />
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Optional feedback (max 500 chars)..."
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
                  />
                  <Button variant="brand" size="sm" disabled={busy} onClick={() => void submitReview()}>
                    Submit Review
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base inline-flex items-center gap-2">
              <Scale className="h-4 w-4 text-primary" /> Disputes ({order.disputes.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {order.disputes.length === 0 ? (
              <p className="text-xs text-muted-foreground">No disputes opened on this order.</p>
            ) : (
              order.disputes.map((d) => (
                <Link key={d.id} href={`/disputes/${d.id}`} className="block rounded-lg border p-3 hover:bg-muted/40 no-underline hover:no-underline">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-bold text-primary">{d.number}</span>
                    <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${DISPUTE_STATUS_BADGE[d.status] || 'bg-muted border-border'}`}>
                      {formatLabel(d.status)}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2 mt-1">{d.description}</p>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* History timeline */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Order Timeline</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {order.events.map((e) => (
            <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/20 px-3 py-2 text-xs">
              <div>
                <span className="font-semibold">{formatLabel(e.type)}</span>
                {e.actorName && <span className="text-muted-foreground"> • {e.actorName}</span>}
                {e.note && <p className="text-muted-foreground mt-0.5">{e.note}</p>}
              </div>
              <span className="text-muted-foreground">{formatAddisDateTime(e.createdAt)} EAT</span>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Cancel Order Modal */}
      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel Order {order.number}</DialogTitle>
            <DialogDescription>
              Reason (10–500 chars). Supplier cancellations and paid-order cancellations go to admin review.
            </DialogDescription>
          </DialogHeader>
          <textarea
            rows={3}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            placeholder="Explain why this order must be cancelled..."
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelOpen(false)}>Keep Order</Button>
            <Button
              variant="destructive"
              disabled={busy || cancelReason.trim().length < 10}
              onClick={() => void patchOrder({ action: 'cancel', reason: cancelReason.trim() }, () => setCancelOpen(false))}
            >
              Confirm Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Admin Close Modal */}
      <Dialog open={adminCloseOpen} onOpenChange={setAdminCloseOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Admin Close Order {order.number}</DialogTitle>
            <DialogDescription>Record the reason for closing this stuck order.</DialogDescription>
          </DialogHeader>
          <textarea
            rows={3}
            value={adminCloseReason}
            onChange={(e) => setAdminCloseReason(e.target.value)}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            placeholder="Recorded closure reason (10–500 chars)..."
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setAdminCloseOpen(false)}>Cancel</Button>
            <Button
              variant="brand"
              disabled={busy || adminCloseReason.trim().length < 10}
              onClick={() => void patchOrder({ action: 'admin_close', reason: adminCloseReason.trim() }, () => setAdminCloseOpen(false))}
            >
              Close Order
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Open Dispute Modal */}
      <Dialog open={disputeOpen} onOpenChange={setDisputeOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Open Dispute</DialogTitle>
            <DialogDescription>Describe the issue (10–1,000 chars). The platform handles no refunds.</DialogDescription>
          </DialogHeader>
          <textarea
            rows={4}
            maxLength={1000}
            value={disputeDesc}
            onChange={(e) => setDisputeDesc(e.target.value)}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            placeholder="Explain the issue clearly..."
          />
          <FileUpload accept=".pdf,.jpg,.jpeg,.png" maxSizeMB={5} imageOnly={false} folder="disputes" onUpload={(r) => setDisputeUrl(r.url)} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDisputeOpen(false)}>Cancel</Button>
            <Button variant="brand" disabled={busy || disputeDesc.trim().length < 10} onClick={() => void openDispute()}>
              Submit Dispute
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default function OrderDetailPage() {
  return (
    <Suspense fallback={<div className="space-y-4"><Skeleton height={120} radius={12} /><Skeleton height={220} radius={12} /></div>}>
      <OrderDetailInner />
    </Suspense>
  )
}
