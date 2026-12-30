"use client"

import { useEffect, useState } from 'react'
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
import { useToast } from '@/components/ui/toaster'
import { Skeleton } from '@/components/affectui/shimmer-loader'
import { NumberTicker } from '@/components/affectui/number-ticker'
import { formatEtb, deliveryLabel } from '@/lib/stage2-rules'
import {
  Plus,
  Pencil,
  Copy,
  Eye,
  EyeOff,
  Trash2,
  Package,
  AlertTriangle,
  Store,
  ImagePlus,
  X,
  Search,
  ImageOff,
  CheckCircle2,
} from 'lucide-react'

interface TierForm {
  minQty: string
  unitPrice: string
  deliveryType: 'FREE' | 'PAID' | 'NOT_OFFERED'
  deliveryFee: string
}

interface ProductItem {
  id: string
  categoryId: string
  unitId: string
  name: string
  itemCode: string | null
  description: string
  specification: string | null
  currency: string
  vatType: 'INCLUDED' | 'EXCLUDED' | 'EXEMPT'
  minOrderQty: number
  stock: 'IN_STOCK' | 'ON_ORDER' | 'OUT_OF_STOCK'
  leadTimeDays: number
  validUntil: string
  priceExpired: boolean
  visible: boolean
  isLocal?: boolean
  category: { id: string; name: string }
  unit: { id: string; name: string }
  priceTiers: { id: string; minQty: number; unitPrice: number; deliveryType: 'FREE' | 'PAID' | 'NOT_OFFERED'; deliveryFee: number | null }[]
  images: { id: string; file: string; position: number }[]
}

interface OptionItem {
  id: string
  name: string
}

const defaultValidUntil = () => {
  const d = new Date()
  d.setDate(d.getDate() + 30)
  return d.toISOString().slice(0, 10)
}

const emptyTier = (): TierForm => ({
  minQty: '1',
  unitPrice: '',
  deliveryType: 'FREE',
  deliveryFee: '',
})

export default function SupplierProductsPage() {
  const { toast } = useToast()
  const [products, setProducts] = useState<ProductItem[]>([])
  const [categories, setCategories] = useState<OptionItem[]>([])
  const [units, setUnits] = useState<OptionItem[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [listFilter, setListFilter] = useState<'ALL' | 'VISIBLE' | 'HIDDEN' | 'EXPIRED'>('ALL')

  // Form state
  const [name, setName] = useState('')
  const [itemCode, setItemCode] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [unitId, setUnitId] = useState('')
  const [description, setDescription] = useState('')
  const [specification, setSpecification] = useState('')
  const [vatType, setVatType] = useState<'INCLUDED' | 'EXCLUDED' | 'EXEMPT'>('EXCLUDED')
  const [minOrderQty, setMinOrderQty] = useState('1')
  const [stock, setStock] = useState<'IN_STOCK' | 'ON_ORDER' | 'OUT_OF_STOCK'>('IN_STOCK')
  const [leadTimeDays, setLeadTimeDays] = useState('3')
  const [validUntil, setValidUntil] = useState('')
  const [visible, setVisible] = useState(true)
  const [isLocal, setIsLocal] = useState(true)
  const [tiers, setTiers] = useState<TierForm[]>([emptyTier()])
  const [images, setImages] = useState<string[]>([])

  const loadData = async () => {
    setLoading(true)
    try {
      const [prodRes, catRes, unitRes] = await Promise.all([
        fetch('/api/products?mine=true'),
        fetch('/api/categories'),
        fetch('/api/units'),
      ])
      if (prodRes.ok) setProducts(await prodRes.json())
      if (catRes.ok) setCategories(await catRes.json())
      if (unitRes.ok) setUnits(await unitRes.json())
    } catch {
      toast({ title: 'Error', description: 'Failed to load your product listings.' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void loadData()
    })
    return () => cancelAnimationFrame(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const openCreate = () => {
    setEditingId(null)
    setName('')
    setItemCode('')
    setCategoryId(categories[0]?.id || '')
    setUnitId(units[0]?.id || '')
    setDescription('')
    setSpecification('')
    setVatType('EXCLUDED')
    setMinOrderQty('1')
    setStock('IN_STOCK')
    setLeadTimeDays('3')
    setValidUntil(defaultValidUntil())
    setVisible(true)
    setIsLocal(true)
    setTiers([emptyTier()])
    setImages([])
    setDialogOpen(true)
  }

  const openEdit = (p: ProductItem) => {
    setEditingId(p.id)
    setName(p.name)
    setItemCode(p.itemCode || '')
    setCategoryId(p.categoryId)
    setUnitId(p.unitId)
    setDescription(p.description)
    setSpecification(p.specification || '')
    setVatType(p.vatType)
    setMinOrderQty(String(p.minOrderQty))
    setStock(p.stock)
    setLeadTimeDays(String(p.leadTimeDays))
    setValidUntil(p.validUntil.slice(0, 10))
    setVisible(p.visible)
    setIsLocal(p.isLocal !== false)
    setTiers(
      p.priceTiers.length > 0
        ? p.priceTiers.map((t) => ({
            minQty: String(t.minQty),
            unitPrice: String(t.unitPrice),
            deliveryType: t.deliveryType,
            deliveryFee: t.deliveryFee != null ? String(t.deliveryFee) : '',
          }))
        : [emptyTier()]
    )
    setImages(p.images.map((i) => i.file))
    setDialogOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const payload = {
        name: name.trim(),
        itemCode: itemCode.trim() || null,
        categoryId,
        unitId,
        description: description.trim(),
        specification: specification.trim() || null,
        currency: 'ETB',
        vatType,
        minOrderQty: Number(minOrderQty),
        stock,
        leadTimeDays: Number(leadTimeDays),
        validUntil,
        visible,
        isLocal,
        images,
        priceTiers: tiers.map((t) => ({
          minQty: Number(t.minQty),
          unitPrice: Number(t.unitPrice),
          deliveryType: t.deliveryType,
          deliveryFee: t.deliveryType === 'PAID' ? Number(t.deliveryFee || 0) : null,
        })),
      }
      const res = await fetch(editingId ? `/api/products/${editingId}` : '/api/products', {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) {
        toast({ title: 'Unable to save product', description: data.error || 'Please check the form.' })
        return
      }
      toast({
        title: editingId ? 'Product updated' : 'Product published',
        description: editingId ? 'Changes are live.' : 'Buyers can now discover this item.',
      })
      setDialogOpen(false)
      await loadData()
    } catch {
      toast({ title: 'Error', description: 'Network error. Please try again.' })
    } finally {
      setSaving(false)
    }
  }

  const toggleVisibility = async (p: ProductItem) => {
    try {
      const res = await fetch(`/api/products/${p.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visible: !p.visible }),
      })
      if (!res.ok) {
        const d = await res.json()
        toast({ title: 'Error', description: d.error || 'Could not update visibility.' })
        return
      }
      toast({ title: !p.visible ? 'Listing visible' : 'Listing hidden' })
      await loadData()
    } catch {
      toast({ title: 'Error', description: 'Failed to update listing.' })
    }
  }

  const handleCopy = async (p: ProductItem) => {
    try {
      const res = await fetch(`/api/products/${p.id}`, { method: 'POST' })
      if (!res.ok) {
        const d = await res.json()
        toast({ title: 'Error', description: d.error || 'Could not copy listing.' })
        return
      }
      toast({ title: 'Listing copied', description: 'Saved as a hidden draft so you can adjust details.' })
      await loadData()
    } catch {
      toast({ title: 'Error', description: 'Failed to copy listing.' })
    }
  }

  const updateTier = (idx: number, patch: Partial<TierForm>) => {
    setTiers((prev) => prev.map((t, i) => (i === idx ? { ...t, ...patch } : t)))
  }

  const totalCount = products.length
  const visibleCount = products.filter((p) => p.visible).length
  const hiddenCount = products.filter((p) => !p.visible).length
  const expiredCount = products.filter((p) => p.priceExpired).length

  const filteredProducts = products.filter((p) => {
    if (listFilter === 'VISIBLE' && !p.visible) return false
    if (listFilter === 'HIDDEN' && p.visible) return false
    if (listFilter === 'EXPIRED' && !p.priceExpired) return false
    const q = search.trim().toLowerCase()
    if (q) {
      const hay = `${p.name} ${p.itemCode || ''} ${p.category.name}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="taf-stripe h-[3px] w-full" aria-hidden />
        <div className="relative p-6 sm:p-7">
          <div className="absolute inset-0 bg-hero-glow opacity-60 pointer-events-none" />
          <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                <Store className="h-3 w-3" /> Supplier Catalog Manager
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">My Product Listings</h1>
              <p className="text-sm text-muted-foreground">
                Publish tiered quantity prices, delivery terms, stock status, and up to 5 product images. Listing products is optional — you still receive and can quote RFQs in your storefront categories.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link href="/supplier" className="no-underline hover:no-underline">
                <Button variant="outline" size="sm">Storefront Profile</Button>
              </Link>
              <Button variant="brand" size="sm" onClick={openCreate} className="gap-1.5">
                <Plus className="h-4 w-4" /> Add Product
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      {!loading && products.length > 0 && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <Card>
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">Total Listings</p>
                  <p className="font-display text-2xl font-extrabold tabular-nums mt-0.5">
                    <NumberTicker value={totalCount} duration={700} />
                  </p>
                </div>
                <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <Package className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">Live to Buyers</p>
                  <p className="font-display text-2xl font-extrabold tabular-nums mt-0.5 text-success">
                    <NumberTicker value={visibleCount} duration={700} />
                  </p>
                </div>
                <div className="h-9 w-9 rounded-lg bg-success/12 text-success flex items-center justify-center">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">Hidden Drafts</p>
                  <p className="font-display text-2xl font-extrabold tabular-nums mt-0.5">
                    <NumberTicker value={hiddenCount} duration={700} />
                  </p>
                </div>
                <div className="h-9 w-9 rounded-lg bg-muted text-muted-foreground flex items-center justify-center">
                  <EyeOff className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>
            <Card className={expiredCount > 0 ? 'border-destructive/30' : ''}>
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">Expired Prices</p>
                  <p className={`font-display text-2xl font-extrabold tabular-nums mt-0.5 ${expiredCount > 0 ? 'text-destructive' : ''}`}>
                    <NumberTicker value={expiredCount} duration={700} />
                  </p>
                </div>
                <div className={`h-9 w-9 rounded-lg flex items-center justify-center ${expiredCount > 0 ? 'bg-destructive/12 text-destructive' : 'bg-muted text-muted-foreground'}`}>
                  <AlertTriangle className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by name, SKU, or category..."
                className="pl-9 h-9"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(['ALL', 'VISIBLE', 'HIDDEN', 'EXPIRED'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setListFilter(f)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    listFilter === f
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-card text-muted-foreground border-border hover:text-foreground'
                  }`}
                >
                  {f === 'ALL' ? 'All' : f === 'VISIBLE' ? 'Visible' : f === 'HIDDEN' ? 'Hidden' : 'Expired'}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="rounded-xl border bg-card p-5 space-y-3">
              <Skeleton width="65%" height={18} radius={6} />
              <Skeleton width="45%" height={13} radius={6} />
              <Skeleton height={48} radius={8} />
              <Skeleton height={34} radius={8} />
            </div>
          ))}
        </div>
      ) : products.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center space-y-3">
            <div className="mx-auto h-12 w-12 rounded-xl bg-muted text-muted-foreground flex items-center justify-center">
              <Package className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-semibold">No product listings yet</h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Add your first product with volume price tiers so buyers can find you in the catalog and send RFQs.
            </p>
            <Button variant="brand" size="sm" onClick={openCreate} className="gap-1.5 mt-2">
              <Plus className="h-4 w-4" /> Add First Product
            </Button>
          </CardContent>
        </Card>
      ) : filteredProducts.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-2">
            <p className="text-sm font-medium">No listings match your current filter.</p>
            <Button variant="outline" size="sm" onClick={() => { setSearch(''); setListFilter('ALL') }}>
              Clear filters
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredProducts.map((p) => (
            <Card key={p.id} className={`overflow-hidden flex flex-col taf-card-hover hover:border-primary/35 ${!p.visible ? 'opacity-85 border-dashed' : ''}`}>
              <div className="relative h-36 bg-muted/40 border-b flex items-center justify-center overflow-hidden">
                {p.images[0]?.file ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.images[0].file} alt={p.name} className="h-full w-full object-cover" />
                ) : (
                  <ImageOff className="h-7 w-7 text-muted-foreground opacity-40" />
                )}
                <span
                  className={`absolute top-2.5 right-2.5 rounded-full border px-2 py-0.5 text-xs font-semibold backdrop-blur-sm bg-background/90 ${
                    p.visible
                      ? 'text-success border-success/30'
                      : 'text-muted-foreground border-border'
                  }`}
                >
                  {p.visible ? 'Visible' : 'Hidden'}
                </span>
                {p.priceExpired && (
                  <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-destructive text-destructive-foreground px-2 py-0.5 text-xs font-semibold">
                    <AlertTriangle className="h-3 w-3" /> Expired
                  </span>
                )}
              </div>
              <CardHeader className="pb-2.5 pt-4">
                <div className="min-w-0">
                  <CardTitle className="text-base truncate">{p.name}</CardTitle>
                  <CardDescription className="text-xs mt-0.5">
                    {p.category.name} • {p.unit.name}
                    {p.itemCode ? ` • ${p.itemCode}` : ''}
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 flex-1 flex flex-col">
                <div className="rounded-lg border bg-muted/30 p-3 space-y-1.5 text-xs">
                  {p.priceTiers.map((t) => (
                    <div key={t.id} className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground tabular-nums">{t.minQty}+ {p.unit.name}</span>
                      <span className="font-semibold tabular-nums">
                        ETB {formatEtb(t.unitPrice)}
                      </span>
                      <span className={`text-xs ${t.deliveryType === 'FREE' ? 'font-bold text-success' : 'text-muted-foreground'}`}>
                        {t.deliveryType === 'FREE' ? 'Free delivery' : deliveryLabel(t.deliveryType, t.deliveryFee)}
                      </span>
                    </div>
                  ))}
                </div>

                <p className="text-xs text-muted-foreground">
                  MOQ: {p.minOrderQty} {p.unit.name} • Lead: {p.leadTimeDays}d • {p.images.length}/5 images • Valid until{' '}
                  {new Date(p.validUntil).toLocaleDateString()}
                </p>

                <div className="mt-auto pt-2 flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => openEdit(p)} className="flex-1 gap-1.5">
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => toggleVisibility(p)} className="gap-1">
                    {p.visible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {p.visible ? 'Hide' : 'Show'}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => handleCopy(p)} title="Copy as hidden draft">
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Edit Product Listing' : 'New Product Listing'}</DialogTitle>
            <DialogDescription>
              Set tiered prices by minimum quantity, delivery options per tier, and up to 5 JPG/PNG images (2 MB each).
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Item name *</Label>
                <Input required minLength={2} maxLength={150} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Portland Cement OPC 42.5N (50kg)" />
              </div>

              <div className="space-y-1.5">
                <Label>Category *</Label>
                <select
                  required
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">Select category</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label>Unit *</Label>
                <select
                  required
                  value={unitId}
                  onChange={(e) => setUnitId(e.target.value)}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">Select unit</option>
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>{u.name}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label>Item code / SKU (optional)</Label>
                <Input maxLength={60} value={itemCode} onChange={(e) => setItemCode(e.target.value)} placeholder="e.g. CEM-50-OPC" />
              </div>

              <div className="space-y-1.5">
                <Label>VAT treatment *</Label>
                <select
                  value={vatType}
                  onChange={(e) => setVatType(e.target.value as 'INCLUDED' | 'EXCLUDED' | 'EXEMPT')}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="EXCLUDED">VAT Excluded</option>
                  <option value="INCLUDED">VAT Included</option>
                  <option value="EXEMPT">VAT Exempt</option>
                </select>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label>Description *</Label>
                <textarea
                  required
                  maxLength={1000}
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  placeholder="Describe the item quality, packaging, origin, etc."
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label>Technical specification (optional)</Label>
                <textarea
                  maxLength={1000}
                  rows={2}
                  value={specification}
                  onChange={(e) => setSpecification(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  placeholder="Dimensions, grade, compliance standard..."
                />
              </div>

              <div className="space-y-1.5">
                <Label>Minimum order qty *</Label>
                <Input required type="number" min="0.01" step="any" value={minOrderQty} onChange={(e) => setMinOrderQty(e.target.value)} />
              </div>

              <div className="space-y-1.5">
                <Label>Stock status *</Label>
                <select
                  value={stock}
                  onChange={(e) => setStock(e.target.value as 'IN_STOCK' | 'ON_ORDER' | 'OUT_OF_STOCK')}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="IN_STOCK">In stock</option>
                  <option value="ON_ORDER">On order</option>
                  <option value="OUT_OF_STOCK">Out of stock</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label>Lead time (days) *</Label>
                <Input required type="number" min="0" value={leadTimeDays} onChange={(e) => setLeadTimeDays(e.target.value)} />
              </div>

              <div className="space-y-1.5">
                <Label>Price valid until *</Label>
                <Input required type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
              </div>
            </div>

            {/* Price Tiers */}
            <div className="space-y-2.5 pt-2 border-t">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-semibold">Quantity Price Tiers (ETB) *</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setTiers((prev) => [...prev, emptyTier()])}
                  className="gap-1 h-8 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" /> Add tier
                </Button>
              </div>

              <div className="space-y-2">
                {tiers.map((t, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-end rounded-lg border bg-muted/25 p-3">
                    <div className="col-span-6 sm:col-span-2 space-y-1">
                      <Label className="text-xs">Min qty</Label>
                      <Input
                        required
                        type="number"
                        min="0.01"
                        step="any"
                        value={t.minQty}
                        onChange={(e) => updateTier(idx, { minQty: e.target.value })}
                      />
                    </div>
                    <div className="col-span-6 sm:col-span-3 space-y-1">
                      <Label className="text-xs">Unit price</Label>
                      <Input
                        required
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={t.unitPrice}
                        onChange={(e) => updateTier(idx, { unitPrice: e.target.value })}
                        placeholder="0.00"
                      />
                    </div>
                    <div className="col-span-6 sm:col-span-3 space-y-1">
                      <Label className="text-xs">Delivery</Label>
                      <select
                        value={t.deliveryType}
                        onChange={(e) =>
                          updateTier(idx, {
                            deliveryType: e.target.value as 'FREE' | 'PAID' | 'NOT_OFFERED',
                          })
                        }
                        className="h-10 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        <option value="FREE">Free delivery</option>
                        <option value="PAID">Paid delivery</option>
                        <option value="NOT_OFFERED">No delivery</option>
                      </select>
                    </div>
                    <div className="col-span-5 sm:col-span-3 space-y-1">
                      <Label className="text-xs">Fee (ETB)</Label>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        disabled={t.deliveryType !== 'PAID'}
                        required={t.deliveryType === 'PAID'}
                        value={t.deliveryType === 'PAID' ? t.deliveryFee : ''}
                        onChange={(e) => updateTier(idx, { deliveryFee: e.target.value })}
                        placeholder={t.deliveryType === 'PAID' ? '0.00' : '—'}
                      />
                    </div>
                    <div className="col-span-1 flex justify-end">
                      {tiers.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-10 w-9 p-0 text-muted-foreground hover:text-destructive"
                          onClick={() => setTiers((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Images */}
            <div className="space-y-2.5 pt-2 border-t">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-semibold inline-flex items-center gap-1.5">
                  <ImagePlus className="h-4 w-4" /> Product Images ({images.length}/5)
                </Label>
              </div>
              {images.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {images.map((url, idx) => (
                    <div key={`${url}-${idx}`} className="relative h-16 w-16 rounded-lg border overflow-hidden group">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt={`Product ${idx + 1}`} className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute top-0.5 right-0.5 h-5 w-5 rounded-full bg-black/70 text-white flex items-center justify-center opacity-90 hover:opacity-100"
                        aria-label="Remove image"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {images.length < 5 && (
                <FileUpload
                  folder="products"
                  imageOnly
                  maxSizeMB={2}
                  multiple
                  onUpload={(res) =>
                    setImages((prev) => (prev.length < 5 ? [...prev, res.url] : prev))
                  }
                />
              )}
            </div>

            <div className="flex flex-wrap gap-x-6 gap-y-2 pt-1">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={visible}
                  onChange={(e) => setVisible(e.target.checked)}
                  className="rounded border-input"
                />
                Visible to buyers immediately
              </label>
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={isLocal}
                  onChange={(e) => setIsLocal(e.target.checked)}
                  className="rounded border-input"
                />
                Locally produced product
              </label>
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="brand" disabled={saving}>
                {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Publish Product'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
