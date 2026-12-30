"use client"

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/affectui/shimmer-loader'
import { useToast } from '@/components/ui/toaster'
import { formatEtb } from '@/lib/stage2-rules'
import { formatLabel } from '@/lib/stage3-rules'
import { Plus, Trash2, TrendingDown, Upload } from 'lucide-react'

interface Baseline {
  id: string
  item: string
  unitPrice: number
  vatType: string
  priceDate: string
  usualDays: number
  unit: { id: string; name: string }
}

interface UnitOpt { id: string; name: string }

export default function BaselinesPage() {
  const { toast } = useToast()
  const [items, setItems] = useState<Baseline[]>([])
  const [units, setUnits] = useState<UnitOpt[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [item, setItem] = useState('')
  const [unitId, setUnitId] = useState('')
  const [unitPrice, setUnitPrice] = useState('')
  const [vatType, setVatType] = useState('EXCLUDED')
  const [priceDate, setPriceDate] = useState('')
  const [usualDays, setUsualDays] = useState('14')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [bRes, uRes] = await Promise.all([fetch('/api/baselines'), fetch('/api/units')])
      if (bRes.ok) setItems(await bRes.json())
      if (uRes.ok) {
        const uList: UnitOpt[] = await uRes.json()
        setUnits(uList)
        setUnitId((prev) => prev || uList[0]?.id || '')
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const raf = requestAnimationFrame(() => void load())
    return () => cancelAnimationFrame(raf)
  }, [load])

  const addOne = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch('/api/baselines', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          item: item.trim(),
          unitId,
          unitPrice: Number(unitPrice),
          vatType,
          priceDate,
          usualDays: Number(usualDays || 0),
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast({ title: 'Error', description: json.error || 'Could not add baseline.' })
        return
      }
      toast({ title: 'Added', description: json.message, variant: 'success' })
      setItem('')
      setUnitPrice('')
      await load()
    } finally {
      setSaving(false)
    }
  }

  const removeOne = async (id: string) => {
    const res = await fetch(`/api/baselines?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
    if (res.ok) {
      toast({ title: 'Deleted', description: 'Baseline removed.' })
      await load()
    }
  }

  const handleCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const text = await file.text()
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    if (lines.length < 2) {
      toast({ title: 'Empty CSV', description: 'Provide a header row plus at least one data row.' })
      return
    }
    const rows = lines.slice(1).map((line) => {
      const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''))
      return {
        item: cols[0],
        unit: cols[1],
        unitPrice: Number(cols[2]),
        vatType: cols[3] || 'EXCLUDED',
        priceDate: cols[4],
        usualDays: Number(cols[5] || 0),
      }
    })
    const res = await fetch('/api/baselines', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: rows }),
    })
    const json = await res.json()
    toast({ title: res.ok ? 'CSV imported' : 'Import failed', description: json.message || json.error })
    await load()
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="relative overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="taf-stripe h-[3px] w-full" aria-hidden />
        <div className="p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary mb-2">
              <TrendingDown className="h-3.5 w-3.5" /> Savings Benchmarks
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Baseline Prices</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Record pre-platform prices so Buyer Reports can measure true savings on matching unit &amp; VAT items.
            </p>
          </div>
          <label className="inline-flex items-center gap-1.5 cursor-pointer rounded-md border border-input bg-background px-3 py-2 text-xs font-semibold hover:bg-muted">
            <Upload className="h-3.5 w-3.5" /> Import CSV
            <input type="file" accept=".csv,text/csv" onChange={(e) => void handleCsvFile(e)} className="hidden" />
          </label>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Add Baseline Item</CardTitle>
          <CardDescription>CSV format: item,unit,unitPrice,vatType,priceDate(YYYY-MM-DD),usualDays</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={addOne} className="grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
            <div className="space-y-1 sm:col-span-2">
              <Label className="text-xs">Item *</Label>
              <Input value={item} onChange={(e) => setItem(e.target.value)} placeholder="Deformed bar 12 mm" required />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Unit *</Label>
              <select value={unitId} onChange={(e) => setUnitId(e.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-2 text-xs">
                {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Unit Price *</Label>
              <Input type="number" step="0.01" min="0.01" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} placeholder="990.00" required />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">VAT *</Label>
              <select value={vatType} onChange={(e) => setVatType(e.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-2 text-xs">
                <option value="EXCLUDED">Excluded</option>
                <option value="INCLUDED">Included</option>
                <option value="EXEMPT">Exempt</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Price Date *</Label>
              <Input type="date" value={priceDate} onChange={(e) => setPriceDate(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Usual days</Label>
              <Input type="number" min="0" value={usualDays} onChange={(e) => setUsualDays(e.target.value)} />
            </div>
            <Button type="submit" variant="brand" disabled={saving} className="gap-1.5 sm:col-span-2">
              <Plus className="h-4 w-4" /> Add Baseline
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Saved Baselines ({items.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton height={120} radius={10} />
          ) : items.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No baseline prices recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="p-2.5 text-left">Item</th>
                    <th className="p-2.5 text-left">Unit</th>
                    <th className="p-2.5 text-right">Unit Price</th>
                    <th className="p-2.5 text-left">VAT</th>
                    <th className="p-2.5 text-left">Price Date</th>
                    <th className="p-2.5 text-right">Usual Days</th>
                    <th className="p-2.5 text-right">Delete</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((b) => (
                    <tr key={b.id} className="border-b last:border-0">
                      <td className="p-2.5 font-medium">{b.item}</td>
                      <td className="p-2.5">{b.unit.name}</td>
                      <td className="p-2.5 text-right font-semibold tabular-nums">ETB {formatEtb(b.unitPrice)}</td>
                      <td className="p-2.5">{formatLabel(b.vatType)}</td>
                      <td className="p-2.5">{b.priceDate.slice(0, 10)}</td>
                      <td className="p-2.5 text-right tabular-nums">{b.usualDays}d</td>
                      <td className="p-2.5 text-right">
                        <Button variant="ghost" size="sm" className="h-7 px-2 text-destructive" onClick={() => void removeOne(b.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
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
