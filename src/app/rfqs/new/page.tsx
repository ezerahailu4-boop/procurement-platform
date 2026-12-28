"use client"

import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FileUpload } from '@/components/upload/file-upload'
import { useToast } from '@/components/ui/toaster'
import {
  Plus,
  Trash2,
  AlertTriangle,
  ArrowLeft,
  Send,
  Save,
  Truck,
  Paperclip,
} from 'lucide-react'

interface OptionItem {
  id: string
  name: string
}

interface LineItemForm {
  description: string
  quantity: string
  unitId: string
}

function defaultAddisDeadline(): string {
  const d = new Date(Date.now() + 72 * 60 * 60 * 1000)
  // Format local datetime-local input in Addis Ababa UTC+3
  const eat = new Date(d.getTime() + 3 * 60 * 60 * 1000)
  return eat.toISOString().slice(0, 16)
}

function toAddisIso(localVal: string): string {
  // datetime-local represents Addis Ababa time (+03:00)
  if (!localVal) return ''
  return `${localVal}:00+03:00`
}

function NewRfqFormInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { toast } = useToast()

  const productId = searchParams.get('productId')
  const qtyParam = searchParams.get('qty')
  const copyFrom = searchParams.get('copyFrom')

  const [categories, setCategories] = useState<OptionItem[]>([])
  const [units, setUnits] = useState<OptionItem[]>([])
  const [title, setTitle] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [deadlineLocal, setDeadlineLocal] = useState('')

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setDeadlineLocal(defaultAddisDeadline())
    })
    return () => cancelAnimationFrame(id)
  }, [])
  const [deliveryNeeded, setDeliveryNeeded] = useState(true)
  const [deliveryLocation, setDeliveryLocation] = useState('')
  const [attachmentUrl, setAttachmentUrl] = useState<string | null>(null)
  const [items, setItems] = useState<LineItemForm[]>([{ description: '', quantity: '1', unitId: '' }])
  const [eligibleWarning, setEligibleWarning] = useState<string | null>(null)
  const [eligibleCount, setEligibleCount] = useState<number | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    Promise.all([
      fetch('/api/categories').then((r) => (r.ok ? r.json() : [])),
      fetch('/api/units').then((r) => (r.ok ? r.json() : [])),
    ]).then(([cats, uList]) => {
      setCategories(cats)
      setUnits(uList)
      if (!productId && !copyFrom) {
        if (cats[0]?.id) setCategoryId(cats[0].id)
        if (uList[0]?.id) setItems([{ description: '', quantity: '1', unitId: uList[0].id }])
      }
    })
  }, [productId, copyFrom])

  // Pre-fill from product
  useEffect(() => {
    if (!productId) return
    fetch(`/api/products/${encodeURIComponent(productId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => {
        if (!p) return
        setTitle(`RFQ for ${p.name}`.slice(0, 150))
        setCategoryId(p.categoryId)
        setItems([
          {
            description: p.specification ? `${p.name} — ${p.specification}`.slice(0, 300) : p.name,
            quantity: qtyParam && Number(qtyParam) > 0 ? qtyParam : String(p.minOrderQty || 1),
            unitId: p.unitId,
          },
        ])
      })
      .catch(() => {})
  }, [productId, qtyParam])

  // Pre-fill from copyFrom RFQ (copies title, category, items, attachment, delivery; keeps deadline only if still in future)
  useEffect(() => {
    if (!copyFrom) return
    fetch(`/api/rfqs/${encodeURIComponent(copyFrom)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((r) => {
        if (!r) return
        setTitle(`${r.title} (Copy)`.slice(0, 150))
        setCategoryId(r.category?.id || '')
        setDeliveryNeeded(Boolean(r.deliveryNeeded))
        setDeliveryLocation(r.deliveryLocation || '')
        if (r.attachmentFile) setAttachmentUrl(r.attachmentFile)
        if (r.deadline && new Date(r.deadline).getTime() > Date.now()) {
          const eat = new Date(new Date(r.deadline).getTime() + 3 * 60 * 60 * 1000)
          setDeadlineLocal(eat.toISOString().slice(0, 16))
        }
        setItems(
          (r.items || []).map((it: { description: string; quantity: number; unit: { id: string } }) => ({
            description: it.description,
            quantity: String(it.quantity),
            unitId: it.unit?.id || '',
          }))
        )
      })
      .catch(() => {})
  }, [copyFrom])

  // Live active supplier count warning (< 3 active suppliers)
  useEffect(() => {
    if (!categoryId) {
      const id = requestAnimationFrame(() => {
        setEligibleWarning(null)
        setEligibleCount(null)
      })
      return () => cancelAnimationFrame(id)
    }
    fetch(`/api/rfqs?eligibleCountCategoryId=${encodeURIComponent(categoryId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return
        setEligibleCount(typeof d.count === 'number' ? d.count : null)
        setEligibleWarning(d.warning || null)
      })
      .catch(() => {})
  }, [categoryId])

  const submitRfq = async (sendForSignature: boolean) => {
    if (title.trim().length < 3) {
      toast({ title: 'Title too short', description: 'Enter at least 3 characters.' })
      return
    }
    if (!categoryId) {
      toast({ title: 'Category required', description: 'Select a category.' })
      return
    }
    if (deliveryNeeded && !deliveryLocation.trim()) {
      toast({ title: 'Delivery location required', description: 'Specify where items should be delivered.' })
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/rfqs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          categoryId,
          deadline: toAddisIso(deadlineLocal),
          deliveryNeeded,
          deliveryLocation: deliveryNeeded ? deliveryLocation.trim() : null,
          attachmentUrl,
          sendForSignature,
          items: items.map((it) => ({
            description: it.description.trim(),
            quantity: Number(it.quantity),
            unitId: it.unitId,
          })),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast({ title: 'Unable to create RFQ', description: data.error || 'Check your inputs.' })
        return
      }
      toast({
        title: sendForSignature ? 'Sent for signature' : 'Draft saved',
        description: data.warning || `${data.number} created successfully.`,
      })
      router.push(`/rfqs/${data.id}`)
    } catch {
      toast({ title: 'Error', description: 'Network error. Please try again.' })
    } finally {
      setSubmitting(false)
    }
  }

  const updateItem = (idx: number, patch: Partial<LineItemForm>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)))
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center gap-3">
        <Link href="/rfqs" className="no-underline hover:no-underline">
          <Button variant="outline" size="sm" className="gap-1.5">
            <ArrowLeft className="h-4 w-4" /> Back
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {copyFrom ? 'Copy RFQ' : 'New Request for Quotation'}
          </h1>
          <p className="text-xs text-muted-foreground">
            All times use Addis Ababa time (EAT / UTC+3). Quotes stay strictly sealed until the deadline.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">RFQ Details</CardTitle>
          <CardDescription>Choose one category; every active supplier with a valid licence in that category is invited after final signing.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>RFQ Title *</Label>
              <Input
                minLength={3}
                maxLength={150}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Q1 Office IT Supplies & Printers"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Category *</Label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">Select category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              {eligibleCount !== null && !eligibleWarning && (
                <p className="text-xs text-success font-medium">
                  {eligibleCount} active supplier(s) eligible in this category.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Deadline (Addis Ababa EAT, UTC+3) *</Label>
              <Input
                type="datetime-local"
                value={deadlineLocal}
                onChange={(e) => setDeadlineLocal(e.target.value)}
              />
            </div>
          </div>

          {eligibleWarning && (
            <div className="rounded-xl border border-warning/35 bg-warning/10 p-3.5 flex items-start gap-2.5 text-xs text-foreground">
              <AlertTriangle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
              <span>
                <strong>Low supplier coverage:</strong> {eligibleWarning} You can still create and send this RFQ.
              </span>
            </div>
          )}

          {/* Delivery toggle */}
          <div className="rounded-xl border bg-muted/25 p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Truck className="h-4 w-4 text-primary" /> Delivery Requirement
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setDeliveryNeeded(true)}
                className={`rounded-lg border px-4 py-2 text-xs font-semibold transition-colors ${
                  deliveryNeeded ? 'bg-primary text-primary-foreground border-primary' : 'bg-card text-muted-foreground border-border'
                }`}
              >
                Delivery needed
              </button>
              <button
                type="button"
                onClick={() => setDeliveryNeeded(false)}
                className={`rounded-lg border px-4 py-2 text-xs font-semibold transition-colors ${
                  !deliveryNeeded ? 'bg-primary text-primary-foreground border-primary' : 'bg-card text-muted-foreground border-border'
                }`}
              >
                We will collect
              </button>
            </div>
            {deliveryNeeded && (
              <div className="space-y-1.5">
                <Label className="text-xs">Delivery location (max 250 chars) *</Label>
                <Input
                  maxLength={250}
                  value={deliveryLocation}
                  onChange={(e) => setDeliveryLocation(e.target.value)}
                  placeholder="e.g. Bole Sub-city, Woreda 03, TAF HQ Warehouse Gate 2"
                />
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Item Lines */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="text-base">Item Lines</CardTitle>
            <CardDescription>Suppliers must quote a unit price for every line item.</CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setItems((prev) => [...prev, { description: '', quantity: '1', unitId: units[0]?.id || '' }])
            }
            className="gap-1"
          >
            <Plus className="h-3.5 w-3.5" /> Add line
          </Button>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {items.map((it, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-end rounded-lg border bg-muted/20 p-3">
              <div className="col-span-12 sm:col-span-6 space-y-1">
                <Label className="text-xs">Description *</Label>
                <Input
                  maxLength={300}
                  value={it.description}
                  onChange={(e) => updateItem(idx, { description: e.target.value })}
                  placeholder="Item name, spec, brand preference..."
                />
              </div>
              <div className="col-span-5 sm:col-span-2 space-y-1">
                <Label className="text-xs">Qty *</Label>
                <Input
                  type="number"
                  min="0.01"
                  step="any"
                  value={it.quantity}
                  onChange={(e) => updateItem(idx, { quantity: e.target.value })}
                />
              </div>
              <div className="col-span-6 sm:col-span-3 space-y-1">
                <Label className="text-xs">Unit *</Label>
                <select
                  value={it.unitId}
                  onChange={(e) => updateItem(idx, { unitId: e.target.value })}
                  className="h-10 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                >
                  <option value="">Unit</option>
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>{u.name}</option>
                  ))}
                </select>
              </div>
              <div className="col-span-1 flex justify-end">
                {items.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-10 w-9 p-0 text-muted-foreground hover:text-destructive"
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Attachment */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base inline-flex items-center gap-2">
            <Paperclip className="h-4 w-4 text-primary" /> Attachment (Optional)
          </CardTitle>
          <CardDescription>Attach BOQ, technical drawing, or spec sheet (PDF, JPG, PNG — max 5 MB).</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <FileUpload
            folder="rfqs"
            maxSizeMB={5}
            onUpload={(res) => setAttachmentUrl(res.url)}
          />
          {attachmentUrl && (
            <p className="text-xs text-success font-medium">
              Attached: <a href={attachmentUrl} target="_blank" rel="noreferrer" className="underline">View uploaded file</a>
            </p>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap justify-end gap-2.5 pb-6">
        <Button type="button" variant="outline" disabled={submitting} onClick={() => submitRfq(false)} className="gap-1.5">
          <Save className="h-4 w-4" /> Save Draft
        </Button>
        <Button type="button" variant="brand" disabled={submitting} onClick={() => submitRfq(true)} className="gap-1.5">
          <Send className="h-4 w-4" /> {submitting ? 'Submitting...' : 'Send for Signature'}
        </Button>
      </div>
    </div>
  )
}

export default function NewRfqPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading form...</div>}>
      <NewRfqFormInner />
    </Suspense>
  )
}
