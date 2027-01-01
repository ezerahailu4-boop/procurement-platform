"use client"

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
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
import { Skeleton } from '@/components/affectui/shimmer-loader'
import { BorderBeamFrame } from '@/components/ui/border-beam-frame'
import { CopyButton } from '@/components/ui/copy-button'
import { PinOtpInput } from '@/components/ui/pin-otp-input'
import { FileUpload } from '@/components/upload/file-upload'
import { useToast } from '@/components/ui/toaster'
import {
  RFQ_STATUS_BADGE,
  QUOTATION_STATUS_BADGE,
  computeQuotationTotals,
  formatAddisDateTime,
  formatEtb,
  type DeliveryType,
  type VatType,
} from '@/lib/stage2-rules'
import {
  ArrowLeft,
  FileDown,
  Copy,
  Clock,
  Truck,
  Paperclip,
  Lock,
  ShieldCheck,
  Users,
  Send,
  Save,
  XCircle,
  CalendarClock,
  Pencil,
  AlertTriangle,
  Plus,
  Trash2,
} from 'lucide-react'

interface RfqDetail {
  id: string
  number: string
  title: string
  status: string
  round: number
  deliveryNeeded: boolean
  deliveryLocation: string | null
  attachmentFile: string | null
  deadline: string
  deadlinePassed: boolean
  signaturesNeeded: number
  rejectionReason: string | null
  cancelReason: string | null
  createdAt: string
  updatedAt: string
  vatRate: number
  quotesSealed: boolean
  quoteCount: number | null
  viewer: 'BUYER' | 'ADMIN' | 'SUPPLIER'
  company: { id: string; name: string; tin: string; city: string }
  category: { id: string; name: string }
  creator: { id: string; fullName: string; email: string }
  items: { id: string; description: string; quantity: number; unit: { id: string; name: string } }[]
  signatures: {
    id: string
    decision: string
    reason: string | null
    signedAt: string
    user: { id: string; fullName: string; role: string }
  }[]
  recipients: {
    id: string
    round: number
    notifiedAt: string | null
    supplier: { id: string; name: string; city: string; status: string }
  }[]
  supplierDiagnostics?: {
    eligibleCount: number
    expiredCount: number
    suspendedCount: number
    pendingOrRejectedCount: number
  } | null
  myQuotation: {
    id: string
    number: string
    status: string
    currency: string
    subtotal: number
    vatTotal: number
    deliveryType: DeliveryType
    deliveryFee: number
    total: number
    leadTimeDays: number
    paymentTerm: 'BEFORE_DELIVERY' | 'AFTER_DELIVERY'
    validUntil: string
    notes: string | null
    submittedAt: string | null
    items: { rfqItemId: string; unitPrice: number; vatType: VatType; vatRate: number; lineTotal: number }[]
  } | null
}

interface OptionItem {
  id: string
  name: string
}

function toLocalEatInput(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const eat = new Date(d.getTime() + 3 * 60 * 60 * 1000)
  return eat.toISOString().slice(0, 16)
}

function defaultValidUntilAfter(deadlineIso: string): string {
  const d = new Date(deadlineIso)
  d.setDate(d.getDate() + 14)
  return d.toISOString().slice(0, 10)
}

function RfqDetailInner() {
  const params = useParams<{ id: string }>()
  const id = params?.id
  const { toast } = useToast()

  const [rfq, setRfq] = useState<RfqDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // Buyer dialogs
  const [deadlineOpen, setDeadlineOpen] = useState(false)
  const [newDeadlineLocal, setNewDeadlineLocal] = useState('')
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [editOpen, setEditOpen] = useState(false)
  const [categories, setCategories] = useState<OptionItem[]>([])
  const [units, setUnits] = useState<OptionItem[]>([])
  const [editTitle, setEditTitle] = useState('')
  const [editCategoryId, setEditCategoryId] = useState('')
  const [editDeadlineLocal, setEditDeadlineLocal] = useState('')
  const [editDeliveryNeeded, setEditDeliveryNeeded] = useState(true)
  const [editDeliveryLocation, setEditDeliveryLocation] = useState('')
  const [editAttachmentUrl, setEditAttachmentUrl] = useState('')
  const [editItems, setEditItems] = useState<{ description: string; quantity: string; unitId: string }[]>([])
  const [busyAction, setBusyAction] = useState(false)

  // Supplier quotation composer
  const [unitPrices, setUnitPrices] = useState<Record<string, string>>({})
  const [vatType, setVatType] = useState<VatType>('EXCLUDED')
  const [deliveryType, setDeliveryType] = useState<DeliveryType>('FREE')
  const [deliveryFee, setDeliveryFee] = useState('')
  const [leadTimeDays, setLeadTimeDays] = useState('5')
  const [paymentTerm, setPaymentTerm] = useState<'BEFORE_DELIVERY' | 'AFTER_DELIVERY'>('AFTER_DELIVERY')
  const [validUntil, setValidUntil] = useState('')
  const [notes, setNotes] = useState('')
  const [pin, setPin] = useState('')
  const [quotePinError, setQuotePinError] = useState(false)
  const [quoteBusy, setQuoteBusy] = useState(false)

  const loadRfq = useCallback(async () => {
    if (!id) return
    setLoading(true)
    setErrorMsg(null)
    try {
      const res = await fetch(`/api/rfqs/${encodeURIComponent(id)}`)
      const data = await res.json()
      if (!res.ok) {
        setErrorMsg(data.error || 'Unable to load RFQ.')
        return
      }
      setRfq(data)
      setNewDeadlineLocal(toLocalEatInput(data.deadline))

      // Populate quotation composer defaults from existing quote or fresh defaults
      if (data.myQuotation) {
        const q = data.myQuotation
        const priceMap: Record<string, string> = {}
        for (const it of q.items) priceMap[it.rfqItemId] = String(it.unitPrice)
        setUnitPrices(priceMap)
        setVatType((q.items[0]?.vatType as VatType) || 'EXCLUDED')
        setDeliveryType(q.deliveryType || 'FREE')
        setDeliveryFee(q.deliveryFee > 0 ? String(q.deliveryFee) : '')
        setLeadTimeDays(String(q.leadTimeDays ?? 5))
        setPaymentTerm(q.paymentTerm || 'AFTER_DELIVERY')
        setValidUntil(q.validUntil?.slice(0, 10) || defaultValidUntilAfter(data.deadline))
        setNotes(q.notes || '')
      } else {
        const priceMap: Record<string, string> = {}
        for (const it of data.items || []) priceMap[it.id] = ''
        setUnitPrices(priceMap)
        setValidUntil(defaultValidUntilAfter(data.deadline))
        setDeliveryType(data.deliveryNeeded ? 'FREE' : 'NOT_OFFERED')
      }
    } catch {
      setErrorMsg('Network error while loading RFQ.')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      void loadRfq()
    })
    return () => cancelAnimationFrame(raf)
  }, [loadRfq])

  const openEditDialog = async () => {
    if (!rfq) return
    if (categories.length === 0) {
      const [c, u] = await Promise.all([
        fetch('/api/categories').then((r) => (r.ok ? r.json() : [])),
        fetch('/api/units').then((r) => (r.ok ? r.json() : [])),
      ])
      setCategories(c)
      setUnits(u)
    }
    setEditTitle(rfq.title)
    setEditCategoryId(rfq.category.id)
    setEditDeadlineLocal(toLocalEatInput(rfq.deadline))
    setEditDeliveryNeeded(rfq.deliveryNeeded)
    setEditDeliveryLocation(rfq.deliveryLocation || '')
    setEditAttachmentUrl(rfq.attachmentFile || '')
    setEditItems(
      rfq.items.map((it) => ({
        description: it.description,
        quantity: String(it.quantity),
        unitId: it.unit.id,
      }))
    )
    setEditOpen(true)
  }

  const buyerPatch = async (payload: Record<string, unknown>, onSuccess?: () => void) => {
    if (!rfq) return
    setBusyAction(true)
    try {
      const res = await fetch(`/api/rfqs/${encodeURIComponent(rfq.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) {
        toast({ title: 'Action failed', description: data.error || 'Could not update RFQ.' })
        return
      }
      toast({ title: 'Updated', description: data.message || 'Changes saved.' })
      onSuccess?.()
      await loadRfq()
    } catch {
      toast({ title: 'Error', description: 'Network error. Please try again.' })
    } finally {
      setBusyAction(false)
    }
  }

  const quotePreview = useMemo(() => {
    if (!rfq) return null
    const lines = rfq.items.map((it) => ({
      quantity: it.quantity,
      unitPrice: Math.max(0, parseFloat(unitPrices[it.id] || '0') || 0),
      vatType,
      vatRate: rfq.vatRate,
    }))
    return computeQuotationTotals({
      lines,
      deliveryNeeded: rfq.deliveryNeeded,
      deliveryType,
      deliveryFee: deliveryType === 'PAID' ? parseFloat(deliveryFee || '0') || 0 : 0,
    })
  }, [rfq, unitPrices, vatType, deliveryType, deliveryFee])

  const submitQuotation = async (action: 'DRAFT' | 'SUBMIT' | 'WITHDRAW') => {
    if (!rfq) return
    if (action === 'SUBMIT' && !/^\d{6}$/.test(pin)) {
      setQuotePinError(true)
      toast({ title: '6-digit PIN required', description: 'Enter your signing PIN to submit this quotation.' })
      return
    }
    if (action !== 'WITHDRAW') {
      for (const it of rfq.items) {
        const up = parseFloat(unitPrices[it.id] || '0')
        if (!Number.isFinite(up) || up <= 0) {
          toast({ title: 'Price missing', description: `Enter a positive unit price for "${it.description}".` })
          return
        }
      }
    }

    setQuoteBusy(true)
    try {
      const res = await fetch('/api/quotations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rfqId: rfq.id,
          action,
          pin: action === 'SUBMIT' ? pin : undefined,
          vatType,
          deliveryType: rfq.deliveryNeeded ? deliveryType : undefined,
          deliveryFee: rfq.deliveryNeeded && deliveryType === 'PAID' ? Number(deliveryFee || 0) : null,
          leadTimeDays: Number(leadTimeDays),
          paymentTerm,
          validUntil,
          notes: notes.trim() || null,
          items: rfq.items.map((it) => ({
            rfqItemId: it.id,
            unitPrice: Math.max(0.01, parseFloat(unitPrices[it.id] || '0') || 0),
          })),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        if (action === 'SUBMIT' && (res.status === 401 || res.status === 423)) {
          setQuotePinError(false)
          requestAnimationFrame(() => setQuotePinError(true))
        }
        toast({ title: 'Quotation error', description: data.error || 'Could not save quotation.' })
        return
      }
      setPin('')
      setQuotePinError(false)
      toast({ title: action === 'SUBMIT' ? 'Quotation submitted' : action === 'WITHDRAW' ? 'Quotation withdrawn' : 'Draft saved', description: data.message })
      await loadRfq()
    } catch {
      toast({ title: 'Error', description: 'Network error. Please try again.' })
    } finally {
      setQuoteBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton height={110} radius={12} />
        <Skeleton height={220} radius={12} />
      </div>
    )
  }

  if (errorMsg || !rfq) {
    return (
      <Card>
        <CardContent className="py-16 text-center space-y-3">
          <AlertTriangle className="h-8 w-8 mx-auto text-destructive" />
          <p className="font-semibold">{errorMsg || 'RFQ not found'}</p>
          <Link href="/rfqs" className="no-underline hover:no-underline inline-block">
            <Button variant="outline" size="sm">Back to RFQs</Button>
          </Link>
        </CardContent>
      </Card>
    )
  }

  const isBuyerOrAdmin = rfq.viewer === 'BUYER' || rfq.viewer === 'ADMIN'
  const signedCount = rfq.signatures.filter((s) => s.decision === 'SIGNED').length
  const canEdit = isBuyerOrAdmin && !['CANCELLED', 'EVALUATING'].includes(rfq.status) && !(rfq.status === 'OPEN' && rfq.deadlinePassed)
  const canChangeDeadline = isBuyerOrAdmin && !['CANCELLED', 'EVALUATING'].includes(rfq.status)
  const canCancel = isBuyerOrAdmin && rfq.status !== 'CANCELLED'
  const canQuote = rfq.viewer === 'SUPPLIER' && rfq.status === 'OPEN' && !rfq.deadlinePassed

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/rfqs" className="no-underline hover:no-underline">
          <Button variant="outline" size="sm" className="gap-1.5">
            <ArrowLeft className="h-4 w-4" /> Back to RFQs
          </Button>
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <a href={`/api/rfqs/${rfq.id}/pdf`} target="_blank" rel="noreferrer" className="no-underline hover:no-underline">
            <Button variant="outline" size="sm" className="gap-1.5">
              <FileDown className="h-4 w-4" /> Signed RFQ PDF
            </Button>
          </a>
          {isBuyerOrAdmin && (
            <>
              {rfq.deadlinePassed && ['OPEN', 'EVALUATING', 'AWAITING_SUPPLIER', 'AWARDED', 'NO_QUOTES'].includes(rfq.status) && (
                <Link href={`/rfqs/${rfq.id}/compare`} className="no-underline hover:no-underline">
                  <Button variant="brand" size="sm" className="gap-1.5">
                    <ShieldCheck className="h-4 w-4" /> Compare &amp; Award
                  </Button>
                </Link>
              )}
              <Link href={`/rfqs/new?copyFrom=${encodeURIComponent(rfq.id)}`} className="no-underline hover:no-underline">
                <Button variant="outline" size="sm" className="gap-1.5">
                  <Copy className="h-4 w-4" /> Copy
                </Button>
              </Link>
              {canEdit && (
                <Button variant="outline" size="sm" onClick={openEditDialog} className="gap-1.5">
                  <Pencil className="h-4 w-4" /> Edit
                </Button>
              )}
              {canChangeDeadline && (
                <Button variant="outline" size="sm" onClick={() => setDeadlineOpen(true)} className="gap-1.5">
                  <CalendarClock className="h-4 w-4" /> Set Deadline
                </Button>
              )}
              {rfq.status === 'DRAFT' && (
                <Button variant="brand" size="sm" disabled={busyAction} onClick={() => buyerPatch({ action: 'send_for_signature' })} className="gap-1.5">
                  <Send className="h-4 w-4" /> Send for Signature
                </Button>
              )}
              {rfq.status === 'REJECTED' && (
                <Button variant="brand" size="sm" onClick={openEditDialog} className="gap-1.5">
                  <Pencil className="h-4 w-4" /> Revise as Draft
                </Button>
              )}
              {rfq.status === 'WAITING_SIGNATURE' && (
                <Link href="/rfqs/sign" className="no-underline hover:no-underline">
                  <Button variant="brand" size="sm" className="gap-1.5">
                    <ShieldCheck className="h-4 w-4" /> Open Sign Queue
                  </Button>
                </Link>
              )}
              {canCancel && (
                <Button variant="outline" size="sm" onClick={() => setCancelOpen(true)} className="gap-1.5 text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive">
                  <XCircle className="h-4 w-4" /> Cancel
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Header Card */}
      <Card className="overflow-hidden">
        <div className="taf-stripe h-[3px] w-full" aria-hidden />
        <CardContent className="p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-bold text-primary">{rfq.number}</span>
            <CopyButton value={rfq.number} label="Copy #" className="h-7 px-2" />
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${RFQ_STATUS_BADGE[rfq.status] || 'bg-muted border-border'}`}>
              {rfq.status.replaceAll('_', ' ')}
            </span>
            <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
              {rfq.category.name}
            </span>
          </div>

          <h1 className="text-2xl font-bold tracking-tight">{rfq.title}</h1>

          {/* Visual Lifecycle Stepper */}
          {!['CANCELLED', 'REJECTED'].includes(rfq.status) && (() => {
            const steps = [
              { key: 'DRAFT', label: 'Draft' },
              { key: 'WAITING_SIGNATURE', label: 'Signing' },
              { key: 'OPEN', label: 'Open for Quotes' },
              { key: 'EVALUATING', label: rfq.status === 'NO_QUOTES' ? 'No Quotes' : 'Closed' },
            ]
            const activeIdx =
              rfq.status === 'DRAFT' ? 0
                : rfq.status === 'WAITING_SIGNATURE' ? 1
                  : rfq.status === 'OPEN' ? 2
                    : 3
            return (
              <div className="grid grid-cols-4 gap-2 pt-1">
                {steps.map((st, idx) => {
                  const done = idx < activeIdx
                  const current = idx === activeIdx
                  return (
                    <div key={st.key} className="space-y-1.5">
                      <div
                        className={`h-1.5 rounded-full transition-colors ${
                          done ? 'bg-success' : current ? 'bg-primary' : 'bg-muted'
                        }`}
                      />
                      <p
                        className={`text-xs truncate ${
                          current
                            ? 'font-semibold text-primary'
                            : done
                              ? 'font-medium text-success'
                              : 'text-muted-foreground'
                        }`}
                      >
                        {idx + 1}. {st.label}
                      </p>
                    </div>
                  )
                })}
              </div>
            )
          })()}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="rounded-lg border bg-muted/25 p-3 space-y-0.5">
              <p className="text-muted-foreground">Buyer Company</p>
              <p className="font-semibold text-foreground">{rfq.company.name}</p>
              <p className="text-muted-foreground">{rfq.company.city} • TIN {rfq.company.tin}</p>
            </div>
            <div className="rounded-lg border bg-muted/25 p-3 space-y-0.5">
              <p className="text-muted-foreground inline-flex items-center gap-1"><Clock className="h-3 w-3" /> Deadline (EAT)</p>
              <p className="font-semibold text-foreground tabular-nums">{formatAddisDateTime(rfq.deadline)}</p>
              <p className={rfq.deadlinePassed ? 'text-destructive font-medium' : 'text-success font-medium'}>
                {rfq.deadlinePassed ? 'Deadline passed' : 'Accepting responses'}
              </p>
            </div>
            <div className="rounded-lg border bg-muted/25 p-3 space-y-0.5">
              <p className="text-muted-foreground inline-flex items-center gap-1"><Truck className="h-3 w-3" /> Delivery</p>
              <p className="font-semibold text-foreground">
                {rfq.deliveryNeeded ? 'Delivery needed' : 'We will collect'}
              </p>
              <p className="text-muted-foreground truncate">
                {rfq.deliveryNeeded ? rfq.deliveryLocation || 'Location specified' : 'Buyer pickup'}
              </p>
            </div>
            <div className="rounded-lg border bg-muted/25 p-3 space-y-0.5">
              <p className="text-muted-foreground inline-flex items-center gap-1"><ShieldCheck className="h-3 w-3" /> Signatures</p>
              <p className="font-semibold text-foreground">{signedCount} / {rfq.signaturesNeeded} signed</p>
              {rfq.attachmentFile ? (
                <a href={rfq.attachmentFile} target="_blank" rel="noreferrer" className="text-primary underline inline-flex items-center gap-1">
                  <Paperclip className="h-3 w-3" /> View attachment
                </a>
              ) : (
                <p className="text-muted-foreground">No attachment</p>
              )}
            </div>
          </div>

          {rfq.rejectionReason && (
            <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3.5 text-xs text-destructive">
              <strong>Rejection reason:</strong> {rfq.rejectionReason}
            </div>
          )}
          {rfq.cancelReason && (
            <div className="rounded-xl border border-border bg-muted/60 p-3.5 text-xs text-muted-foreground">
              <strong>Cancellation reason:</strong> {rfq.cancelReason}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Requested Item Lines */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Requested Items ({rfq.items.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">#</th>
                  <th className="py-2 pr-3 font-medium">Description</th>
                  <th className="py-2 pr-3 font-medium text-right">Quantity</th>
                  <th className="py-2 font-medium">Unit</th>
                </tr>
              </thead>
              <tbody>
                {rfq.items.map((it, idx) => (
                  <tr key={it.id} className="border-b last:border-0">
                    <td className="py-2.5 pr-3 text-muted-foreground tabular-nums">{idx + 1}</td>
                    <td className="py-2.5 pr-3 font-medium">{it.description}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{it.quantity}</td>
                    <td className="py-2.5 text-muted-foreground">{it.unit.name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Buyer / Admin: Sealed Quotes Notice + Invited Suppliers */}
      {isBuyerOrAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Card className={rfq.quotesSealed ? 'border-info/30 bg-info/10' : 'border-success/30 bg-success/5'}>
            <CardHeader>
              <CardTitle className="text-base inline-flex items-center gap-2">
                <Lock className="h-4 w-4" />
                {rfq.quotesSealed ? 'Quotations Are Sealed' : 'Deadline Passed'}
              </CardTitle>
              <CardDescription>
                {rfq.quotesSealed
                  ? 'Per Stage 2 sealed-bid rules, quotation prices, PDFs, and submission counts stay strictly hidden from buyers and platform admins until the deadline passes.'
                  : `${rfq.quoteCount ?? 0} submitted quotation(s) received. Full comparison & award arrive in Stage 3.`}
              </CardDescription>
            </CardHeader>
            {!rfq.quotesSealed && (
              <CardContent>
                <Link href="/quotations" className="no-underline hover:no-underline">
                  <Button variant="outline" size="sm">View Closed RFQ Summary</Button>
                </Link>
              </CardContent>
            )}
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base inline-flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" /> Invited Suppliers ({rfq.recipients.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {rfq.recipients.length === 0 ? (
                <div className="space-y-2 text-xs">
                  {['OPEN', 'EVALUATING', 'NO_QUOTES', 'CANCELLED'].includes(rfq.status) ? (
                    <p className="text-muted-foreground">
                      No suppliers were invited for {rfq.category.name}.
                    </p>
                  ) : (
                    <p className="text-muted-foreground">
                      Eligible active suppliers in {rfq.category.name} will be invited automatically once the final signature is applied.
                    </p>
                  )}
                  {rfq.supplierDiagnostics &&
                    (rfq.supplierDiagnostics.expiredCount > 0 ||
                      rfq.supplierDiagnostics.suspendedCount > 0 ||
                      rfq.supplierDiagnostics.pendingOrRejectedCount > 0) && (
                      <div className="rounded-lg border border-warning/35 bg-warning/10 p-2.5 flex items-start gap-2 text-foreground">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-warning" />
                        <span>
                          Skipped suppliers in this category:{' '}
                          {[
                            rfq.supplierDiagnostics.expiredCount > 0 &&
                              `${rfq.supplierDiagnostics.expiredCount} with expired trade licence`,
                            rfq.supplierDiagnostics.suspendedCount > 0 &&
                              `${rfq.supplierDiagnostics.suspendedCount} suspended`,
                            rfq.supplierDiagnostics.pendingOrRejectedCount > 0 &&
                              `${rfq.supplierDiagnostics.pendingOrRejectedCount} pending/rejected`,
                          ]
                            .filter(Boolean)
                            .join(', ')}
                          .
                        </span>
                      </div>
                    )}
                </div>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {rfq.recipients.map((rec) => (
                    <div key={rec.id} className="flex items-center justify-between gap-2 rounded-lg border bg-background/70 px-3 py-2 text-xs">
                      <span className="font-medium">{rec.supplier.name}</span>
                      <span className="text-muted-foreground">{rec.supplier.city}</span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Signatures History */}
      {rfq.signatures.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Signature History</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {rfq.signatures.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-background/70 px-3.5 py-2.5 text-xs">
                <div>
                  <span className="font-semibold">{s.user.fullName}</span>{' '}
                  <span className="text-muted-foreground">({s.user.role.replaceAll('_', ' ')})</span>
                  {s.reason && <p className="text-destructive mt-0.5">{s.reason}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${
                      s.decision === 'SIGNED'
                        ? 'bg-success/12 text-success border-success/25'
                        : 'bg-destructive/12 text-destructive border-destructive/25'
                    }`}
                  >
                    {s.decision}
                  </span>
                  <span className="text-muted-foreground tabular-nums">{formatAddisDateTime(s.signedAt)} EAT</span>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* SUPPLIER QUOTATION COMPOSER */}
      {rfq.viewer === 'SUPPLIER' && (
        <Card className="border-primary/30">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-lg">
                  {rfq.myQuotation ? `Quotation ${rfq.myQuotation.number}` : 'Submit Your Quotation'}
                </CardTitle>
                <CardDescription>
                  Sealed until {formatAddisDateTime(rfq.deadline)} EAT. Line total = qty × unit price; VAT ({rfq.vatRate}%) added only if Excluded.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                {rfq.myQuotation && (
                  <>
                    <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${QUOTATION_STATUS_BADGE[rfq.myQuotation.status] || 'bg-muted border-border'}`}>
                      {rfq.myQuotation.status}
                    </span>
                    <a href={`/api/quotations/${rfq.myQuotation.id}/pdf`} target="_blank" rel="noreferrer" className="no-underline hover:no-underline">
                      <Button variant="outline" size="sm" className="gap-1.5">
                        <FileDown className="h-3.5 w-3.5" /> Preview PDF
                      </Button>
                    </a>
                  </>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            {!canQuote && (
              <div className="rounded-xl border border-warning/35 bg-warning/10 p-3.5 text-xs">
                {rfq.deadlinePassed
                  ? 'The deadline has passed. Late submissions, edits, and withdrawals are refused.'
                  : `This RFQ is currently ${rfq.status} and not accepting quotations.`}
              </div>
            )}

            {/* Line item unit prices */}
            <div className="space-y-2">
              <Label className="text-sm font-semibold">Unit Prices (ETB) — Quote Every Line</Label>
              <div className="space-y-2">
                {rfq.items.map((it, idx) => {
                  const lt = quotePreview?.lineTotals[idx] ?? 0
                  return (
                    <div key={it.id} className="grid grid-cols-12 gap-3 items-center rounded-lg border bg-muted/20 p-3">
                      <div className="col-span-12 sm:col-span-6">
                        <p className="text-sm font-medium">{it.description}</p>
                        <p className="text-xs text-muted-foreground">Qty: {it.quantity} {it.unit.name}</p>
                      </div>
                      <div className="col-span-7 sm:col-span-3 space-y-1">
                        <Label className="text-xs text-muted-foreground">Unit price (ETB)</Label>
                        <Input
                          type="number"
                          min="0.01"
                          step="0.01"
                          disabled={!canQuote}
                          value={unitPrices[it.id] ?? ''}
                          onChange={(e) => setUnitPrices((prev) => ({ ...prev, [it.id]: e.target.value }))}
                          placeholder="0.00"
                        />
                      </div>
                      <div className="col-span-5 sm:col-span-3 text-right">
                        <p className="text-xs text-muted-foreground">Line total</p>
                        <p className="text-sm font-bold tabular-nums">ETB {formatEtb(lt)}</p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Terms & Delivery */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label>VAT Treatment *</Label>
                <select
                  disabled={!canQuote}
                  value={vatType}
                  onChange={(e) => setVatType(e.target.value as VatType)}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="EXCLUDED">VAT Excluded (+{rfq.vatRate}%)</option>
                  <option value="INCLUDED">VAT Included</option>
                  <option value="EXEMPT">VAT Exempt</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Lead time (days) *</Label>
                <Input
                  type="number"
                  min="0"
                  disabled={!canQuote}
                  value={leadTimeDays}
                  onChange={(e) => setLeadTimeDays(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Payment term *</Label>
                <select
                  disabled={!canQuote}
                  value={paymentTerm}
                  onChange={(e) => setPaymentTerm(e.target.value as 'BEFORE_DELIVERY' | 'AFTER_DELIVERY')}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="AFTER_DELIVERY">After delivery</option>
                  <option value="BEFORE_DELIVERY">Before delivery</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Valid until (after deadline) *</Label>
                <Input
                  type="date"
                  disabled={!canQuote}
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                />
              </div>

              {rfq.deliveryNeeded ? (
                <>
                  <div className="space-y-1.5">
                    <Label>Delivery option *</Label>
                    <select
                      disabled={!canQuote}
                      value={deliveryType}
                      onChange={(e) => setDeliveryType(e.target.value as DeliveryType)}
                      className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    >
                      <option value="FREE">Free delivery</option>
                      <option value="PAID">Paid delivery (separate line)</option>
                      <option value="NOT_OFFERED">No delivery service</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Delivery fee (ETB)</Label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      disabled={!canQuote || deliveryType !== 'PAID'}
                      value={deliveryType === 'PAID' ? deliveryFee : ''}
                      onChange={(e) => setDeliveryFee(e.target.value)}
                      placeholder={deliveryType === 'PAID' ? '0.00' : 'Not charged'}
                    />
                  </div>
                </>
              ) : (
                <div className="sm:col-span-2 rounded-lg border border-dashed bg-muted/25 p-3 text-xs text-muted-foreground flex items-center gap-2">
                  <Truck className="h-4 w-4 shrink-0" />
                  Buyer selected <strong>We will collect</strong> — no delivery status or fee is required.
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Notes (optional)</Label>
              <textarea
                rows={2}
                maxLength={1000}
                disabled={!canQuote}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Warranty, packaging details, delivery conditions..."
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>

            {/* Live totals summary */}
            {quotePreview && (
              <BorderBeamFrame colorVariant="sunset" borderRadius={12} duration={9} strength={0.5}>
                <div className="rounded-xl bg-muted/40 p-4 space-y-1.5 text-sm tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Subtotal (items)</span>
                    <span>ETB {formatEtb(quotePreview.subtotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">VAT ({vatType === 'EXCLUDED' ? `${rfq.vatRate}%` : vatType.toLowerCase()})</span>
                    <span>ETB {formatEtb(quotePreview.vatTotal)}</span>
                  </div>
                  {rfq.deliveryNeeded && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Delivery (separate line)</span>
                      {deliveryType === 'FREE' ? (
                        <span className="font-bold text-success">Free delivery</span>
                      ) : (
                        <span>ETB {formatEtb(quotePreview.deliveryFee)}</span>
                      )}
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t text-base font-extrabold">
                    <span>Grand Total</span>
                    <span className="text-primary">ETB {formatEtb(quotePreview.total)}</span>
                  </div>
                </div>
              </BorderBeamFrame>
            )}

            {/* Submit / Draft / Withdraw controls */}
            {canQuote && (
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pt-3 border-t">
                <div className="w-full md:w-72">
                  <PinOtpInput
                    value={pin}
                    onChange={(next) => {
                      setPin(next)
                      if (quotePinError) setQuotePinError(false)
                    }}
                    masked
                    allowReveal
                    disabled={quoteBusy}
                    error={quotePinError}
                    label="6-digit PIN (required to submit)"
                    idPrefix="quote-pin"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {rfq.myQuotation?.status === 'SUBMITTED' && (
                    <Button
                      variant="outline"
                      disabled={quoteBusy}
                      onClick={() => submitQuotation('WITHDRAW')}
                      className="text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
                    >
                      Withdraw
                    </Button>
                  )}
                  <Button variant="outline" disabled={quoteBusy} onClick={() => submitQuotation('DRAFT')} className="gap-1.5">
                    <Save className="h-4 w-4" /> Save Draft
                  </Button>
                  <Button variant="brand" disabled={quoteBusy || pin.length !== 6} onClick={() => submitQuotation('SUBMIT')} className="gap-1.5">
                    <Send className="h-4 w-4" />
                    {quoteBusy ? 'Submitting...' : rfq.myQuotation?.status === 'SUBMITTED' ? 'Update & Re-Sign' : 'Submit Quote'}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Set Deadline Dialog */}
      <Dialog open={deadlineOpen} onOpenChange={setDeadlineOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Set New Deadline</DialogTitle>
            <DialogDescription>
              Updating only the deadline keeps existing signatures intact (Addis Ababa EAT / UTC+3).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label>New deadline (EAT)</Label>
            <Input type="datetime-local" value={newDeadlineLocal} onChange={(e) => setNewDeadlineLocal(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeadlineOpen(false)}>Cancel</Button>
            <Button
              variant="brand"
              disabled={busyAction || !newDeadlineLocal}
              onClick={() =>
                buyerPatch({ action: 'set_deadline', deadline: `${newDeadlineLocal}:00+03:00` }, () => setDeadlineOpen(false))
              }
            >
              Update Deadline
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel RFQ Dialog */}
      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel {rfq.number}?</DialogTitle>
            <DialogDescription>
              Provide a cancellation reason (at least 5 characters). Invited suppliers will be notified if the RFQ is open.
            </DialogDescription>
          </DialogHeader>
          <textarea
            rows={3}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Reason for cancellation..."
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelOpen(false)}>Keep RFQ</Button>
            <Button
              variant="destructive"
              disabled={busyAction || cancelReason.trim().length < 5}
              onClick={() =>
                buyerPatch({ action: 'cancel', reason: cancelReason.trim() }, () => {
                  setCancelOpen(false)
                  setCancelReason('')
                })
              }
            >
              Cancel RFQ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit RFQ Dialog (warns signatures will be cleared!) */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit {rfq.number}</DialogTitle>
            <DialogDescription>
              Editing content returns the RFQ to Draft and clears any previous signatures. Use &quot;Set Deadline&quot; instead if you only want to extend the deadline.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1 sm:col-span-2">
                <Label>Title</Label>
                <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Category</Label>
                <select
                  value={editCategoryId}
                  onChange={(e) => setEditCategoryId(e.target.value)}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Deadline (EAT)</Label>
                <Input type="datetime-local" value={editDeadlineLocal} onChange={(e) => setEditDeadlineLocal(e.target.value)} />
              </div>
            </div>

            <div className="flex items-center gap-3">
              <label className="text-xs font-medium inline-flex items-center gap-2">
                <input type="checkbox" checked={editDeliveryNeeded} onChange={(e) => setEditDeliveryNeeded(e.target.checked)} />
                Delivery needed
              </label>
              {editDeliveryNeeded && (
                <Input
                  value={editDeliveryLocation}
                  onChange={(e) => setEditDeliveryLocation(e.target.value)}
                  placeholder="Delivery location"
                  className="flex-1"
                />
              )}
            </div>

            {/* Attachment / Photo add, preview, replace or remove */}
            <div className="space-y-2 pt-2 border-t">
              <Label>Attachment / Photo (optional — PDF, JPG, PNG, max 5 MB)</Label>
              {editAttachmentUrl && (
                <div className="flex items-center justify-between gap-3 rounded-xl border bg-muted/35 p-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {/\.(?:jpg|jpeg|png)$/i.test(editAttachmentUrl) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={editAttachmentUrl}
                        alt="RFQ attachment preview"
                        className="h-11 w-11 rounded-lg object-cover border bg-background shrink-0"
                      />
                    ) : (
                      <div className="h-11 w-11 rounded-lg border bg-background flex items-center justify-center shrink-0">
                        <Paperclip className="h-4 w-4 text-primary" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-foreground truncate">
                        {editAttachmentUrl === rfq.attachmentFile ? 'Current attachment' : 'New attachment staged'}
                      </p>
                      <a
                        href={editAttachmentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-semibold text-primary hover:underline"
                      >
                        View file
                      </a>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 text-xs text-destructive hover:text-destructive hover:bg-destructive/10 shrink-0"
                    onClick={() => setEditAttachmentUrl('')}
                  >
                    Remove
                  </Button>
                </div>
              )}
              <FileUpload
                key={`rfq-attach-${rfq.id}`}
                accept=".pdf,.jpg,.jpeg,.png"
                maxSizeMB={5}
                imageOnly={false}
                folder="rfqs"
                onUpload={(r) => setEditAttachmentUrl(r.url)}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Items</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs gap-1"
                  onClick={() => setEditItems((prev) => [...prev, { description: '', quantity: '1', unitId: units[0]?.id || '' }])}
                >
                  <Plus className="h-3 w-3" /> Add line
                </Button>
              </div>
              {editItems.map((it, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2">
                  <Input
                    className="col-span-6"
                    value={it.description}
                    onChange={(e) =>
                      setEditItems((prev) => prev.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)))
                    }
                  />
                  <Input
                    className="col-span-2"
                    type="number"
                    min="0.01"
                    step="any"
                    value={it.quantity}
                    onChange={(e) =>
                      setEditItems((prev) => prev.map((x, i) => (i === idx ? { ...x, quantity: e.target.value } : x)))
                    }
                  />
                  <select
                    className="col-span-3 h-10 rounded-md border border-input bg-background px-2 text-xs"
                    value={it.unitId}
                    onChange={(e) =>
                      setEditItems((prev) => prev.map((x, i) => (i === idx ? { ...x, unitId: e.target.value } : x)))
                    }
                  >
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>{u.name}</option>
                    ))}
                  </select>
                  {editItems.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="col-span-1 p-0"
                      onClick={() => setEditItems((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button
              variant="brand"
              disabled={busyAction}
              onClick={() =>
                buyerPatch(
                  {
                    action: 'edit',
                    title: editTitle.trim(),
                    categoryId: editCategoryId,
                    deadline: `${editDeadlineLocal}:00+03:00`,
                    deliveryNeeded: editDeliveryNeeded,
                    deliveryLocation: editDeliveryNeeded ? editDeliveryLocation.trim() : null,
                    attachmentUrl: editAttachmentUrl ? editAttachmentUrl : null,
                    sendForSignature: false,
                    items: editItems.map((it) => ({
                      description: it.description.trim(),
                      quantity: Number(it.quantity),
                      unitId: it.unitId,
                    })),
                  },
                  () => setEditOpen(false)
                )
              }
            >
              Save & Clear Signatures
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default function RfqDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton height={110} radius={12} />
          <Skeleton height={220} radius={12} />
        </div>
      }
    >
      <RfqDetailInner />
    </Suspense>
  )
}
