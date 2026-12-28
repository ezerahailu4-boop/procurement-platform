"use client"

import { useState, useEffect, useMemo, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { BorderBeamFrame } from '@/components/ui/border-beam-frame'
import { NumberTicker } from '@/components/affectui/number-ticker'
import { Skeleton } from '@/components/affectui/shimmer-loader'
import { useToast } from '@/components/ui/toaster'
import { FileUpload } from '@/components/upload/file-upload'
import { getStatusBadgeClass } from '@/lib/status'
import {
  CheckCircle2,
  AlertTriangle,
  Truck,
  FileText,
  CreditCard,
  Tag,
  Image as ImageIcon,
  Save,
  Loader2,
  Building2,
  Check,
  Search,
  Eye,
  Sparkles,
  ArrowLeft,
} from 'lucide-react'

interface Category {
  id: string
  name: string
  active: boolean
}

interface CompanySummary {
  id: string
  name: string
  type: string
  status: string
}

interface SupplierProfileRecord {
  id: string
  categories: string
  logoUrl: string | null
  proformaPrefix: 'PI' | 'PF' | 'PFI' | 'QT' | 'QUO'
  deliveryOffered: boolean
  freeDeliveryAbove: number | null
  deliveryFee: number | null
  paymentTerm: 'BEFORE_DELIVERY' | 'AFTER_DELIVERY'
}

const PREFIX_OPTIONS: { value: 'PI' | 'PF' | 'PFI' | 'QT' | 'QUO'; label: string }[] = [
  { value: 'PI', label: 'Proforma Invoice' },
  { value: 'PF', label: 'Proforma' },
  { value: 'PFI', label: 'Proforma Inv.' },
  { value: 'QT', label: 'Quotation' },
  { value: 'QUO', label: 'Quote' },
]

function getInitials(name?: string): string {
  if (!name) return 'SP'
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')
}

function formatEtb(value: string | number | null | undefined): string {
  const num = typeof value === 'string' ? parseFloat(value) : value
  if (num == null || Number.isNaN(num)) return '0'
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(num)
}

export default function SupplierPage() {
  const router = useRouter()
  const { toast } = useToast()
  const [isSupplier, setIsSupplier] = useState<boolean | null>(null)
  const [needsOnboarding, setNeedsOnboarding] = useState(false)
  const [company, setCompany] = useState<CompanySummary | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [catQuery, setCatQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [logoUrl, setLogoUrl] = useState('')

  const [formData, setFormData] = useState({
    categoryIds: [] as string[],
    proformaPrefix: 'PI' as 'PI' | 'PF' | 'PFI' | 'QT' | 'QUO',
    deliveryOffered: false,
    freeDeliveryAbove: '',
    deliveryFee: '',
    paymentTerm: 'BEFORE_DELIVERY' as 'BEFORE_DELIVERY' | 'AFTER_DELIVERY',
  })

  const fetchAll = useCallback(async () => {
    try {
      const [profileRes, catRes, meRes] = await Promise.all([
        fetch('/api/supplier'),
        fetch('/api/categories'),
        fetch('/api/auth/me'),
      ])

      if (meRes.ok) {
        const me = await meRes.json()
        if (me.company) setCompany(me.company)
        if (me.company?.type === 'SUPPLIER' && me.supplierProfileComplete === false) {
          setNeedsOnboarding(true)
        }
      }

      if (catRes.ok) {
        setCategories(await catRes.json())
      }

      if (profileRes.status === 403) {
        setIsSupplier(false)
        return
      }

      if (profileRes.ok) {
        setIsSupplier(true)
        const data: SupplierProfileRecord | null = await profileRes.json()
        if (data) {
          setFormData({
            categoryIds: data.categories ? data.categories.split(',').filter(Boolean) : [],
            proformaPrefix: data.proformaPrefix || 'PI',
            deliveryOffered: Boolean(data.deliveryOffered),
            freeDeliveryAbove: data.freeDeliveryAbove?.toString() || '',
            deliveryFee: data.deliveryFee?.toString() || '',
            paymentTerm: data.paymentTerm || 'BEFORE_DELIVERY',
          })
          setLogoUrl(data.logoUrl || '')
        }
      }
    } catch {
      toast({ title: 'Error', description: 'Failed to load supplier profile' })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void fetchAll()
    })
    return () => cancelAnimationFrame(id)
  }, [fetchAll])

  const selectedCategoryNames = useMemo(() => {
    const map = new Map(categories.map((c) => [c.id, c.name]))
    return formData.categoryIds.map((id) => map.get(id)).filter((n): n is string => Boolean(n))
  }, [categories, formData.categoryIds])

  const filteredCategories = useMemo(() => {
    const q = catQuery.trim().toLowerCase()
    if (!q) return categories
    return categories.filter((c) => c.name.toLowerCase().includes(q))
  }, [categories, catQuery])

  const checklist = useMemo(() => {
    const deliveryReady =
      !formData.deliveryOffered ||
      (formData.freeDeliveryAbove.trim() !== '' && formData.deliveryFee.trim() !== '')
    return [
      { label: 'Company verified', done: company?.status === 'ACTIVE' },
      { label: 'Brand logo uploaded', done: Boolean(logoUrl) },
      { label: 'At least one category', done: formData.categoryIds.length > 0 },
      { label: 'Proforma prefix selected', done: Boolean(formData.proformaPrefix) },
      { label: 'Payment & delivery terms set', done: deliveryReady && Boolean(formData.paymentTerm) },
    ]
  }, [company?.status, logoUrl, formData])

  const completionPct = useMemo(() => {
    const doneCount = checklist.filter((i) => i.done).length
    return Math.round((doneCount / checklist.length) * 100)
  }, [checklist])

  const toggleCategory = (id: string) => {
    setFormData((prev) => ({
      ...prev,
      categoryIds: prev.categoryIds.includes(id)
        ? prev.categoryIds.filter((cid) => cid !== id)
        : [...prev.categoryIds, id],
    }))
  }

  const handleSave = async () => {
    if (formData.categoryIds.length === 0) {
      toast({
        title: 'Select a category',
        description: 'Choose at least one product category you supply.',
        variant: 'warning',
      })
      return
    }
    if (formData.deliveryOffered) {
      if (!formData.freeDeliveryAbove || Number.isNaN(parseFloat(formData.freeDeliveryAbove))) {
        toast({
          title: 'Missing delivery threshold',
          description: 'Enter the order amount (ETB) for free delivery.',
          variant: 'warning',
        })
        return
      }
      if (!formData.deliveryFee || Number.isNaN(parseFloat(formData.deliveryFee))) {
        toast({
          title: 'Missing delivery fee',
          description: 'Enter the standard delivery fee (ETB).',
          variant: 'warning',
        })
        return
      }
    }

    setSaving(true)
    try {
      const res = await fetch('/api/supplier', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          logoUrl: logoUrl || undefined,
        }),
      })

      if (res.ok) {
        const result = await res.json()
        const wasOnboarding = needsOnboarding
        setNeedsOnboarding(false)
        toast({
          title: wasOnboarding ? 'Storefront Complete!' : 'Storefront Saved',
          description: wasOnboarding
            ? 'Your workspace is now unlocked. Welcome aboard!'
            : result.message || 'Your supplier profile is now live.',
          variant: 'success',
        })
        if (wasOnboarding) {
          router.push('/dashboard')
          router.refresh()
        }
      } else {
        const err = await res.json()
        const fieldMsg = err.details
          ? Object.values(err.details as Record<string, string[] | undefined>)
              .flat()
              .filter(Boolean)
              .join(' • ')
          : ''
        toast({
          title: 'Error',
          description: fieldMsg || err.error || 'Failed to save supplier profile',
        })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="rounded-xl border bg-card p-6 space-y-3">
          <Skeleton width={160} height={16} radius={999} />
          <Skeleton width="38%" height={32} radius={8} />
          <Skeleton width="55%" height={14} radius={6} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-5">
            <Skeleton height={180} radius={16} />
            <Skeleton height={220} radius={16} />
            <Skeleton height={190} radius={16} />
          </div>
          <div className="lg:col-span-4">
            <Skeleton height={380} radius={16} />
          </div>
        </div>
      </div>
    )
  }

  if (isSupplier === false) {
    return (
      <div className="flex min-h-[380px] items-center justify-center px-4">
        <Card className="w-full max-w-md text-center">
          <CardHeader>
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-warning/15 text-warning">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <CardTitle>Supplier Accounts Only</CardTitle>
            <CardDescription>
              This storefront editor is only available for supplier and manufacturer companies.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/dashboard" className="no-underline hover:no-underline">
              <Button variant="outline" className="gap-2">
                <ArrowLeft className="h-4 w-4" />
                Back to Dashboard
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    )
  }

  const year = new Date().getFullYear()

  return (
    <div className="space-y-6">
      {needsOnboarding && (
        <div className="rounded-xl border border-warning/40 bg-warning/12 p-4 sm:p-5 flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-warning text-warning-foreground">
            <AlertTriangle className="h-4 w-4" />
          </div>
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-foreground">
              Required step: Complete your supplier storefront to unlock your workspace
            </p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Select at least one product category, confirm your proforma prefix, payment term, and delivery settings, then click <strong>Save Storefront</strong> to continue to your dashboard.
            </p>
          </div>
        </div>
      )}

      {/* Executive Storefront Header */}
      <div className="relative overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="taf-stripe h-[3px] w-full" aria-hidden />
        <div className="relative p-6 sm:p-7">
          <div className="absolute inset-0 bg-hero-glow opacity-75 pointer-events-none" />
          <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="flex items-center gap-4 min-w-0">
              {logoUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={logoUrl}
                  alt={company?.name || 'Supplier logo'}
                  className="h-14 w-14 rounded-xl object-cover border bg-white shadow-sm shrink-0"
                />
              ) : (
                <div className="h-14 w-14 rounded-xl bg-brand-gradient text-white font-display text-lg font-extrabold flex items-center justify-center shadow-sm shrink-0">
                  {getInitials(company?.name)}
                </div>
              )}
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide ${getStatusBadgeClass(company?.status)}`}
                  >
                    {company?.status || 'PENDING'}
                  </span>
                  <span className="rounded-full border bg-background px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Supplier Storefront
                  </span>
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight truncate">
                  {company?.name || 'Supplier Profile'}
                </h1>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  Configure how buyers see your brand, product categories, invoicing prefix, and delivery terms.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
              <div className="sm:text-right sm:pr-2 sm:border-r sm:border-border/80">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Readiness
                </p>
                <p className="font-display text-lg sm:text-xl font-extrabold text-primary tabular-nums leading-tight">
                  <NumberTicker value={completionPct} duration={700} />%
                </p>
              </div>
              <Button variant="brand" onClick={handleSave} disabled={saving} className="gap-2 h-10 px-5 font-semibold">
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    Save Storefront
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Slim completion bar */}
          <div className="relative mt-5 h-1.5 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full bg-brand-gradient transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{ width: `${completionPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Main 2-Column Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Editor Column */}
        <div className="lg:col-span-8 space-y-6">
          {/* 1. Brand Logo */}
          <Card>
            <CardHeader className="pb-4">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <ImageIcon className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-base">Brand Identity &amp; Logo</CardTitle>
                  <CardDescription className="text-xs">
                    Displayed to buyers on your vendor card, quotations, and proforma invoices.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <FileUpload
                accept=".png,.jpg,.jpeg"
                maxSizeMB={2}
                imageOnly
                folder="logos"
                onUpload={(result) => setLogoUrl(result.url)}
              />
              {logoUrl && (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-success/25 bg-success/10 px-3.5 py-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={logoUrl}
                      alt="Uploaded logo"
                      className="h-10 w-10 rounded-lg object-cover border bg-white shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground">Logo attached</p>
                      <p className="text-xs text-muted-foreground">Click Save Storefront to persist changes</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLogoUrl('')}
                    className="text-xs font-medium text-muted-foreground hover:text-destructive shrink-0"
                  >
                    Remove
                  </button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* 2. Product Categories */}
          <Card>
            <CardHeader className="pb-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                    <Tag className="h-4 w-4" />
                  </div>
                  <div>
                    <CardTitle className="text-base">Product Categories*</CardTitle>
                    <CardDescription className="text-xs">
                      Select every category you supply so buyers can match RFQs to your business.
                    </CardDescription>
                  </div>
                </div>
                <span className="inline-flex w-fit items-center rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-xs font-bold text-primary tabular-nums">
                  {formData.categoryIds.length} selected
                </span>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="relative">
                <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  value={catQuery}
                  onChange={(e) => setCatQuery(e.target.value)}
                  placeholder="Filter categories..."
                  className="pl-9 h-9"
                />
              </div>

              {categories.length === 0 ? (
                <div className="rounded-lg border border-dashed py-8 text-center text-xs text-muted-foreground">
                  No active categories available yet. Ask a platform admin to add categories.
                </div>
              ) : filteredCategories.length === 0 ? (
                <div className="rounded-lg border border-dashed py-6 text-center text-xs text-muted-foreground">
                  No categories match &ldquo;{catQuery}&rdquo;.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {filteredCategories.map((cat) => {
                    const active = formData.categoryIds.includes(cat.id)
                    return (
                      <button
                        type="button"
                        key={cat.id}
                        onClick={() => toggleCategory(cat.id)}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-left text-sm font-medium transition-all ${
                          active
                            ? 'border-primary bg-primary/10 text-primary shadow-sm'
                            : 'border-border bg-background text-foreground hover:border-foreground/25 hover:bg-muted/50'
                        }`}
                      >
                        <span className="truncate">{cat.name}</span>
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                            active
                              ? 'border-primary bg-primary text-primary-foreground'
                              : 'border-border bg-card'
                          }`}
                        >
                          {active && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* 3. Proforma Prefix & Payment Terms */}
          <Card>
            <CardHeader className="pb-4">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <FileText className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-base">Invoicing &amp; Payment Terms</CardTitle>
                  <CardDescription className="text-xs">
                    Standardize how your proforma invoices are numbered and when payment is due.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label>Proforma invoice prefix</Label>
                  <span className="text-xs text-muted-foreground">
                    Sample:{' '}
                    <code className="rounded bg-muted px-1.5 py-0.5 font-mono font-semibold text-foreground tabular-nums">
                      {formData.proformaPrefix}-{year}-0001
                    </code>
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {PREFIX_OPTIONS.map((opt) => {
                    const active = formData.proformaPrefix === opt.value
                    return (
                      <button
                        type="button"
                        key={opt.value}
                        onClick={() => setFormData((p) => ({ ...p, proformaPrefix: opt.value }))}
                        className={`rounded-lg border px-3 py-2.5 text-center transition-all ${
                          active
                            ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                            : 'border-border bg-background hover:border-foreground/25 hover:bg-muted/50'
                        }`}
                      >
                        <span className="block font-mono text-sm font-bold">{opt.value}</span>
                        <span
                          className={`block text-xs mt-0.5 truncate ${
                            active ? 'text-primary-foreground/85' : 'text-muted-foreground'
                          }`}
                        >
                          {opt.label}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-border/70">
                <Label className="inline-flex items-center gap-1.5 pt-2">
                  <CreditCard className="h-3.5 w-3.5 text-muted-foreground" />
                  Payment term*
                </Label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    {
                      value: 'BEFORE_DELIVERY' as const,
                      title: 'Before delivery',
                      desc: 'Buyers attach payment confirmation prior to dispatch.',
                    },
                    {
                      value: 'AFTER_DELIVERY' as const,
                      title: 'After delivery',
                      desc: 'Payment settled after goods are received and confirmed.',
                    },
                  ].map((opt) => {
                    const active = formData.paymentTerm === opt.value
                    return (
                      <button
                        type="button"
                        key={opt.value}
                        onClick={() => setFormData((p) => ({ ...p, paymentTerm: opt.value }))}
                        className={`rounded-xl border p-4 text-left transition-all ${
                          active
                            ? 'border-primary bg-primary/8 shadow-sm'
                            : 'border-border bg-background hover:border-foreground/25 hover:bg-muted/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-foreground">{opt.title}</span>
                          <span
                            className={`h-4 w-4 rounded-full border-2 flex items-center justify-center ${
                              active ? 'border-primary' : 'border-muted-foreground/40'
                            }`}
                          >
                            {active && <span className="h-2 w-2 rounded-full bg-primary" />}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                          {opt.desc}
                        </p>
                      </button>
                    )
                  })}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 4. Delivery & Logistics */}
          <Card>
            <CardHeader className="pb-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-lg bg-info/12 text-info flex items-center justify-center">
                    <Truck className="h-4 w-4" />
                  </div>
                  <div>
                    <CardTitle className="text-base">Delivery &amp; Logistics</CardTitle>
                    <CardDescription className="text-xs">
                      Let buyers know if you deliver orders and when shipping becomes free.
                    </CardDescription>
                  </div>
                </div>

                {/* Tactile toggle switch */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={formData.deliveryOffered}
                  onClick={() =>
                    setFormData((p) => ({ ...p, deliveryOffered: !p.deliveryOffered }))
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    formData.deliveryOffered ? 'bg-primary' : 'bg-muted-foreground/30'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      formData.deliveryOffered ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </CardHeader>

            <CardContent>
              {formData.deliveryOffered ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 taf-page-enter">
                  <div className="space-y-1.5">
                    <Label htmlFor="freeDeliveryAbove">Free delivery above (ETB)*</Label>
                    <div className="relative">
                      <Input
                        id="freeDeliveryAbove"
                        type="number"
                        min="0"
                        value={formData.freeDeliveryAbove}
                        onChange={(e) =>
                          setFormData((p) => ({ ...p, freeDeliveryAbove: e.target.value }))
                        }
                        placeholder="e.g. 50000"
                        className="pr-12 tabular-nums"
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground">
                        ETB
                      </span>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="deliveryFee">Standard delivery fee (ETB)*</Label>
                    <div className="relative">
                      <Input
                        id="deliveryFee"
                        type="number"
                        min="0"
                        value={formData.deliveryFee}
                        onChange={(e) =>
                          setFormData((p) => ({ ...p, deliveryFee: e.target.value }))
                        }
                        placeholder="e.g. 1500"
                        className="pr-12 tabular-nums"
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground">
                        ETB
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-dashed bg-muted/25 px-4 py-3.5 text-xs text-muted-foreground">
                  Delivery is currently <strong>disabled</strong> (buyers will arrange pickup). Toggle on above to configure delivery fees.
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button variant="brand" size="lg" onClick={handleSave} disabled={saving} className="w-full sm:w-auto gap-2 font-semibold px-8">
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving storefront...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  Save Storefront
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Right Sticky Live Buyer Preview + Readiness Checklist */}
        <div className="lg:col-span-4 space-y-5 lg:sticky lg:top-24">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground px-0.5">
            <Eye className="h-3.5 w-3.5 text-primary" />
            Live Buyer Card Preview
          </div>

          <BorderBeamFrame colorVariant="sunset" size="md" duration={7} strength={0.75}>
            <Card className="overflow-hidden shadow-md">
              <div className="taf-stripe h-[3px] w-full" aria-hidden />
              <CardContent className="p-5 space-y-4">
                <div className="flex items-center gap-3">
                  {logoUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={logoUrl}
                      alt="Preview logo"
                      className="h-12 w-12 rounded-xl object-cover border bg-white shrink-0"
                    />
                  ) : (
                    <div className="h-12 w-12 rounded-xl bg-brand-gradient text-white font-display font-bold flex items-center justify-center shrink-0">
                      {getInitials(company?.name)}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-display font-bold text-base truncate">
                      {company?.name || 'Your Company'}
                    </p>
                    <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-semibold mt-0.5 ${getStatusBadgeClass(company?.status)}`}>
                      Verified Supplier
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Categories Supplied
                  </p>
                  {selectedCategoryNames.length === 0 ? (
                    <p className="text-xs italic text-muted-foreground">No categories selected yet</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedCategoryNames.map((name) => (
                        <span
                          key={name}
                          className="rounded-md border border-border bg-muted/60 px-2 py-0.5 text-xs font-medium"
                        >
                          {name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-border/70 text-xs">
                  <div>
                    <span className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Proforma
                    </span>
                    <span className="font-mono font-bold text-foreground tabular-nums">
                      {formData.proformaPrefix}-{year}-0001
                    </span>
                  </div>
                  <div>
                    <span className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Payment
                    </span>
                    <span className="font-semibold text-foreground">
                      {formData.paymentTerm === 'BEFORE_DELIVERY' ? 'Before delivery' : 'After delivery'}
                    </span>
                  </div>
                </div>

                <div className="rounded-lg border border-border/70 bg-muted/35 px-3 py-2.5 text-xs flex items-center gap-2">
                  <Truck className={`h-4 w-4 shrink-0 ${formData.deliveryOffered ? 'text-success' : 'text-muted-foreground'}`} />
                  {formData.deliveryOffered ? (
                    <span className="tabular-nums">
                      <strong>{formatEtb(formData.deliveryFee)} ETB</strong> fee · free above{' '}
                      <strong>{formatEtb(formData.freeDeliveryAbove)} ETB</strong>
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Buyer pickup (no delivery offered)</span>
                  )}
                </div>
              </CardContent>
            </Card>
          </BorderBeamFrame>

          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-bold flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  Storefront Checklist
                </CardTitle>
                <span className="text-xs font-bold text-primary tabular-nums">{completionPct}%</span>
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {checklist.map((item) => (
                <div key={item.label} className="flex items-center gap-2.5 text-xs">
                  {item.done ? (
                    <CheckCircle2 className="h-4 w-4 text-success shrink-0" />
                  ) : (
                    <span className="h-4 w-4 rounded-full border-2 border-muted-foreground/35 shrink-0" />
                  )}
                  <span className={item.done ? 'text-foreground font-medium' : 'text-muted-foreground'}>
                    {item.label}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="bg-muted/30 border-dashed">
            <CardContent className="p-4 flex items-start gap-2.5 text-xs text-muted-foreground">
              <Building2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              <span>
                Need to update your TIN, address, or trade licence? Edit those in{' '}
                <Link href="/companies" className="text-primary font-semibold">
                  My Company
                </Link>
                .
              </span>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
