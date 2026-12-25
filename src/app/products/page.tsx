"use client"

import { useEffect, useMemo, useState } from 'react'
import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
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
import { pickPriceTier, formatEtb, deliveryLabel } from '@/lib/stage2-rules'
import {
  Search,
  Package,
  Store,
  AlertTriangle,
  Truck,
  ArrowUpRight,
  Clock,
  Tag,
  CheckCircle2,
  ClipboardPlus,
  ImageOff,
  Maximize2,
  X,
  ArrowUpDown,
} from 'lucide-react'

interface PriceTier {
  id: string
  minQty: number
  unitPrice: number
  deliveryType: string
  deliveryFee: number | null
}

interface ProductItem {
  id: string
  companyId: string
  name: string
  itemCode: string | null
  description: string
  specification: string | null
  currency: string
  vatType: string
  minOrderQty: number
  stock: string
  leadTimeDays: number
  validUntil: string
  priceExpired: boolean
  visible: boolean
  company: { id: string; name: string; city: string; logoUrl: string | null }
  category: { id: string; name: string }
  unit: { id: string; name: string }
  priceTiers: PriceTier[]
  images: { id: string; file: string; position: number }[]
}

interface CategoryItem {
  id: string
  name: string
}

type SortMode = 'newest' | 'price_asc' | 'lead_asc'

const STOCK_BADGE: Record<string, { label: string; cls: string }> = {
  IN_STOCK: { label: 'In stock', cls: 'bg-success/12 text-success border-success/25' },
  ON_ORDER: { label: 'On order', cls: 'bg-warning/15 text-warning border-warning/30' },
  OUT_OF_STOCK: { label: 'Out of stock', cls: 'bg-destructive/12 text-destructive border-destructive/25' },
}

const VAT_LABEL: Record<string, string> = {
  INCLUDED: 'VAT included',
  EXCLUDED: 'VAT excluded',
  EXEMPT: 'VAT exempt',
}

export default function ProductsCatalogPage() {
  const { toast } = useToast()
  const [products, setProducts] = useState<ProductItem[]>([])
  const [categories, setCategories] = useState<CategoryItem[]>([])
  const [knownSuppliers, setKnownSuppliers] = useState<Record<string, string>>({})
  const [companyType, setCompanyType] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [categoryId, setCategoryId] = useState('ALL')
  const [supplierId, setSupplierId] = useState('ALL')
  const [sortBy, setSortBy] = useState<SortMode>('newest')
  const [qtyMap, setQtyMap] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)

  // Detail & image gallery dialog
  const [selectedProduct, setSelectedProduct] = useState<ProductItem | null>(null)
  const [activeImageIdx, setActiveImageIdx] = useState(0)

  useEffect(() => {
    Promise.all([
      fetch('/api/categories').then((r) => (r.ok ? r.json() : [])),
      fetch('/api/auth/me').then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([cats, me]) => {
        setCategories(cats)
        if (me?.company?.type) setCompanyType(me.company.type)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    const trimmed = search.trim()
    if (trimmed.length === 1) return

    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams()
        if (trimmed.length >= 2) params.set('search', trimmed)
        if (categoryId !== 'ALL') params.set('categoryId', categoryId)
        if (supplierId !== 'ALL') params.set('supplierId', supplierId)
        const res = await fetch(`/api/products?${params.toString()}`)
        if (!res.ok) throw new Error()
        const data: ProductItem[] = await res.json()
        setProducts(data)
        setKnownSuppliers((prev) => {
          const next = { ...prev }
          for (const p of data) next[p.company.id] = p.company.name
          return next
        })
      } catch {
        toast({ title: 'Error', description: 'Failed to load products.' })
      } finally {
        setLoading(false)
      }
    }, 180)

    return () => clearTimeout(timer)
  }, [search, categoryId, supplierId, toast])

  const suppliers = useMemo(
    () =>
      Object.entries(knownSuppliers)
        .map(([id, name]) => ({ id, name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [knownSuppliers]
  )

  const sortedProducts = useMemo(() => {
    const list = [...products]
    if (sortBy === 'price_asc') {
      list.sort((a, b) => {
        const ap = a.priceTiers[0]?.unitPrice ?? Number.MAX_SAFE_INTEGER
        const bp = b.priceTiers[0]?.unitPrice ?? Number.MAX_SAFE_INTEGER
        return ap - bp
      })
    } else if (sortBy === 'lead_asc') {
      list.sort((a, b) => a.leadTimeDays - b.leadTimeDays)
    }
    return list
  }, [products, sortBy])

  const hasFilters = Boolean(search.trim() || categoryId !== 'ALL' || supplierId !== 'ALL')

  const openDetails = (p: ProductItem) => {
    setSelectedProduct(p)
    setActiveImageIdx(0)
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="relative overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="taf-stripe h-[3px] w-full" aria-hidden />
        <div className="relative p-6 sm:p-7">
          <div className="absolute inset-0 bg-hero-glow opacity-60 pointer-events-none" />
          <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                <Package className="h-3 w-3" /> Verified Supplier Catalog
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Product Search</h1>
              <p className="text-sm text-muted-foreground">
                Compare volume price tiers from active suppliers, inspect full specs &amp; delivery terms, and launch an RFQ in one click.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {companyType === 'SUPPLIER' && (
                <Link href="/supplier/products" className="no-underline hover:no-underline">
                  <Button variant="outline" size="sm" className="gap-1.5">
                    <Store className="h-4 w-4" /> My Listings
                  </Button>
                </Link>
              )}
              {companyType !== 'SUPPLIER' && (
                <Link href="/rfqs/new" className="no-underline hover:no-underline">
                  <Button variant="brand" size="sm" className="gap-1.5">
                    <ClipboardPlus className="h-4 w-4" /> New RFQ
                  </Button>
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Filters & Sort */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5 relative">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search item name, code, or spec (min 2 chars)..."
                className="pl-9 pr-8"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              {search.trim().length === 1 && (
                <p className="text-[11px] text-muted-foreground mt-1">Type at least 2 characters to search.</p>
              )}
            </div>
            <div className="md:col-span-3">
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="ALL">All categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="ALL">All suppliers</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2 relative">
              <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortMode)}
                className="h-10 w-full rounded-md border border-input bg-background pl-8 pr-2 text-sm"
              >
                <option value="newest">Newest</option>
                <option value="price_asc">Lowest price</option>
                <option value="lead_asc">Fastest lead</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              {loading ? 'Searching catalog...' : `${sortedProducts.length} product(s) found`}
            </span>
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch('')
                  setCategoryId('ALL')
                  setSupplierId('ALL')
                }}
                className="font-semibold text-primary hover:underline"
              >
                Clear all filters
              </button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Results */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="rounded-xl border bg-card overflow-hidden">
              <Skeleton height={176} radius={0} />
              <div className="p-4 space-y-3">
                <Skeleton width="70%" height={18} radius={6} />
                <Skeleton width="45%" height={13} radius={6} />
                <Skeleton height={62} radius={8} />
                <Skeleton height={36} radius={8} />
              </div>
            </div>
          ))}
        </div>
      ) : sortedProducts.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center space-y-3">
            <div className="mx-auto h-12 w-12 rounded-xl bg-muted text-muted-foreground flex items-center justify-center">
              <Package className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-semibold">No products found. You can still send an RFQ.</h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Try clearing your filters or send a custom Request for Quotation directly to verified suppliers in the category.
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-2">
              {hasFilters && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSearch('')
                    setCategoryId('ALL')
                    setSupplierId('ALL')
                  }}
                >
                  Clear filters
                </Button>
              )}
              {companyType !== 'SUPPLIER' && (
                <Link href="/rfqs/new" className="no-underline hover:no-underline">
                  <Button variant="brand" size="sm" className="gap-1.5">
                    <ClipboardPlus className="h-4 w-4" /> Send an RFQ
                  </Button>
                </Link>
              )}
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {sortedProducts.map((p) => {
            const rawQty = qtyMap[p.id] ?? String(p.minOrderQty || 1)
            const qty = Math.max(0.01, parseFloat(rawQty) || p.minOrderQty || 1)
            const activeTier = pickPriceTier(p.priceTiers, qty)
            const estTotal = activeTier ? activeTier.unitPrice * qty : 0
            const stockMeta = STOCK_BADGE[p.stock] || STOCK_BADGE.IN_STOCK
            const cover = p.images[0]?.file

            return (
              <Card key={p.id} className="overflow-hidden flex flex-col taf-card-hover hover:border-primary/35 group">
                {/* Image button opening lightbox */}
                <button
                  type="button"
                  onClick={() => openDetails(p)}
                  className="relative h-48 w-full bg-muted/50 border-b flex items-center justify-center overflow-hidden text-left"
                >
                  {cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={cover}
                      alt={p.name}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1.5 text-muted-foreground">
                      <ImageOff className="h-7 w-7 opacity-50" />
                      <span className="text-[11px]">No image</span>
                    </div>
                  )}
                  <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold backdrop-blur-sm bg-background/90 ${stockMeta.cls}`}>
                      {stockMeta.label}
                    </span>
                    {p.priceExpired && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-destructive/30 bg-destructive/90 text-destructive-foreground px-2 py-0.5 text-[10px] font-semibold">
                        <AlertTriangle className="h-3 w-3" /> Price expired {new Date(p.validUntil).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                  <span className="absolute top-2.5 right-2.5 h-7 w-7 rounded-lg bg-black/55 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <Maximize2 className="h-3.5 w-3.5" />
                  </span>
                  {p.images.length > 1 && (
                    <span className="absolute bottom-2 right-2 rounded-md bg-black/65 text-white px-2 py-0.5 text-[10px] font-semibold">
                      +{p.images.length - 1} photos
                    </span>
                  )}
                </button>

                <CardContent className="p-4 flex-1 flex flex-col gap-3">
                  {/* Title & supplier */}
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openDetails(p)}
                        className="font-semibold text-base leading-snug line-clamp-2 text-left hover:text-primary transition-colors"
                      >
                        {p.name}
                      </button>
                      {p.itemCode && (
                        <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                          {p.itemCode}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Tag className="h-3 w-3" /> {p.category.name}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Store className="h-3 w-3" /> {p.company.name} ({p.company.city})
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">{p.description}</p>

                  {/* Tier preview */}
                  <div className="rounded-lg border bg-muted/30 p-3 space-y-2.5 mt-auto">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-medium text-muted-foreground">
                        Preview qty ({p.unit.name})
                      </label>
                      <input
                        type="number"
                        min={p.minOrderQty || 1}
                        step="any"
                        value={rawQty}
                        onChange={(e) => setQtyMap((prev) => ({ ...prev, [p.id]: e.target.value }))}
                        className="h-7 w-24 rounded-md border border-input bg-background px-2 text-right text-xs font-semibold tabular-nums"
                      />
                    </div>

                    {activeTier && (
                      <div className="space-y-1 pt-1 border-t border-border/60">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs text-muted-foreground">
                            Unit ({activeTier.minQty}+ {p.unit.name})
                          </span>
                          <span className="text-sm font-bold text-foreground tabular-nums">
                            {p.currency} {formatEtb(activeTier.unitPrice)}
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs text-muted-foreground">Est. line total</span>
                          <span className="text-xs font-semibold text-primary tabular-nums">
                            {p.currency} {formatEtb(estTotal)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] pt-0.5">
                          <Truck className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                          {activeTier.deliveryType === 'FREE' ? (
                            <span className="font-bold text-success">Free delivery</span>
                          ) : (
                            <span className="text-muted-foreground">
                              {deliveryLabel(activeTier.deliveryType, activeTier.deliveryFee)}
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Meta line */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3" /> {VAT_LABEL[p.vatType] || p.vatType}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" /> {p.leadTimeDays}d lead • Valid {new Date(p.validUntil).toLocaleDateString()}
                    </span>
                  </div>

                  {/* Actions */}
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => openDetails(p)} className={companyType === 'SUPPLIER' ? 'w-full' : 'shrink-0'}>
                      Details
                    </Button>
                    {companyType !== 'SUPPLIER' && (
                      <Link
                        href={`/rfqs/new?productId=${encodeURIComponent(p.id)}&qty=${encodeURIComponent(String(qty))}`}
                        className="no-underline hover:no-underline flex-1"
                      >
                        <Button variant="brand" size="sm" className="w-full gap-1.5">
                          Create RFQ <ArrowUpRight className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    )}
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Product Detail & Gallery Modal */}
      <Dialog open={Boolean(selectedProduct)} onOpenChange={(open) => !open && setSelectedProduct(null)}>
        {selectedProduct && (() => {
          const p = selectedProduct
          const rawQty = qtyMap[p.id] ?? String(p.minOrderQty || 1)
          const qty = Math.max(0.01, parseFloat(rawQty) || p.minOrderQty || 1)
          const activeTier = pickPriceTier(p.priceTiers, qty)
          const activeImg = p.images[activeImageIdx]?.file
          const stockMeta = STOCK_BADGE[p.stock] || STOCK_BADGE.IN_STOCK

          return (
            <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${stockMeta.cls}`}>
                    {stockMeta.label}
                  </span>
                  <span className="rounded bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                    {p.category.name}
                  </span>
                  {p.priceExpired && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-destructive/30 bg-destructive/10 px-2 py-0.5 text-[10px] font-semibold text-destructive">
                      <AlertTriangle className="h-3 w-3" /> Price expired
                    </span>
                  )}
                </div>
                <DialogTitle className="text-xl">{p.name}</DialogTitle>
                <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <span className="inline-flex items-center gap-1">
                    <Store className="h-3.5 w-3.5" /> {p.company.name} ({p.company.city})
                  </span>
                  {p.itemCode && <span className="font-mono">SKU: {p.itemCode}</span>}
                  <span>MOQ: {p.minOrderQty} {p.unit.name}</span>
                  <span>Lead: {p.leadTimeDays} day(s)</span>
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
                {/* Gallery */}
                <div className="space-y-2.5">
                  <div className="h-60 rounded-xl border bg-muted/40 overflow-hidden flex items-center justify-center">
                    {activeImg ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={activeImg} alt={p.name} className="h-full w-full object-contain bg-background" />
                    ) : (
                      <ImageOff className="h-10 w-10 text-muted-foreground opacity-40" />
                    )}
                  </div>
                  {p.images.length > 1 && (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {p.images.map((img, idx) => (
                        <button
                          key={img.id}
                          type="button"
                          onClick={() => setActiveImageIdx(idx)}
                          className={`h-14 w-14 shrink-0 rounded-lg border-2 overflow-hidden transition-all ${
                            idx === activeImageIdx ? 'border-primary ring-2 ring-primary/20' : 'border-border opacity-75 hover:opacity-100'
                          }`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={img.file} alt={`${p.name} ${idx + 1}`} className="h-full w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Specs + Full Tier Table */}
                <div className="space-y-4">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-foreground">Description</p>
                    <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-line">{p.description}</p>
                  </div>
                  {p.specification && (
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-foreground">Technical Specification</p>
                      <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-line">{p.specification}</p>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-foreground">Volume Price Tiers ({p.currency})</p>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-muted-foreground">Qty:</span>
                        <input
                          type="number"
                          min={p.minOrderQty || 1}
                          step="any"
                          value={rawQty}
                          onChange={(e) => setQtyMap((prev) => ({ ...prev, [p.id]: e.target.value }))}
                          className="h-7 w-20 rounded-md border border-input bg-background px-2 text-right text-xs font-semibold tabular-nums"
                        />
                      </div>
                    </div>
                    <div className="rounded-lg border overflow-hidden text-xs">
                      {p.priceTiers.map((t) => {
                        const isMatch = activeTier?.minQty === t.minQty
                        return (
                          <div
                            key={t.id}
                            className={`flex items-center justify-between gap-2 px-3 py-2 border-b last:border-0 ${
                              isMatch ? 'bg-primary/10 font-semibold' : 'bg-background'
                            }`}
                          >
                            <span className="tabular-nums">{t.minQty}+ {p.unit.name}</span>
                            <span className="tabular-nums">{p.currency} {formatEtb(t.unitPrice)}</span>
                            <span className={t.deliveryType === 'FREE' ? 'font-bold text-success' : 'text-muted-foreground'}>
                              {t.deliveryType === 'FREE' ? 'Free delivery' : deliveryLabel(t.deliveryType, t.deliveryFee)}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {VAT_LABEL[p.vatType] || p.vatType} • Valid until {new Date(p.validUntil).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              </div>

              <DialogFooter className="gap-2 pt-2">
                <Button variant="outline" onClick={() => setSelectedProduct(null)}>Close</Button>
                {companyType !== 'SUPPLIER' && (
                  <Link
                    href={`/rfqs/new?productId=${encodeURIComponent(p.id)}&qty=${encodeURIComponent(String(qty))}`}
                    className="no-underline hover:no-underline"
                  >
                    <Button variant="brand" className="gap-1.5">
                      Create RFQ with this item <ArrowUpRight className="h-4 w-4" />
                    </Button>
                  </Link>
                )}
              </DialogFooter>
            </DialogContent>
          )
        })()}
      </Dialog>
    </div>
  )
}
