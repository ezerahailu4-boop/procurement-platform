"use client"

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useSession } from '@/hooks/use-session'
import { useToast } from '@/components/ui/toaster'
import { FileUpload } from '@/components/upload/file-upload'
import { CheckCircle2, AlertTriangle } from 'lucide-react'

interface Category {
  id: string
  name: string
  active: boolean
}

export default function SupplierPage() {
  const { user } = useSession()
  const { toast } = useToast()
  const [isSupplier, setIsSupplier] = useState<boolean | null>(null)
  const [profile, setProfile] = useState<any>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [logoUrl, setLogoUrl] = useState('')

  const [formData, setFormData] = useState({
    categoryIds: [] as string[],
    proformaPrefix: 'PI' as 'PI' | 'PF' | 'PFI' | 'QT' | 'QUO',
    deliveryOffered: false,
    freeDeliveryAbove: '',
    deliveryFee: '',
    paymentTerm: 'BEFORE_DELIVERY' as 'BEFORE_DELIVERY' | 'AFTER_DELIVERY',
  })

  useEffect(() => {
    fetchProfile()
    fetchCategories()
  }, [])

  const fetchProfile = async () => {
    try {
      const res = await fetch('/api/supplier')
      if (res.status === 403) {
        setIsSupplier(false)
        return
      }
      if (res.ok) {
        setIsSupplier(true)
        const data = await res.json()
        setProfile(data)
        if (data) {
          setFormData({
            categoryIds: data.categories ? data.categories.split(',').filter(Boolean) : [],
            proformaPrefix: data.proformaPrefix,
            deliveryOffered: data.deliveryOffered,
            freeDeliveryAbove: data.freeDeliveryAbove?.toString() || '',
            deliveryFee: data.deliveryFee?.toString() || '',
            paymentTerm: data.paymentTerm,
          })
          setLogoUrl(data.logoUrl || '')
        }
      }
    } catch {
      toast({ title: 'Error', description: 'Failed to load supplier profile' })
    } finally {
      setLoading(false)
    }
  }

  const fetchCategories = async () => {
    try {
      const res = await fetch('/api/categories')
      if (res.ok) {
        const data = await res.json()
        setCategories(data)
      }
    } catch {
      toast({ title: 'Error', description: 'Failed to load categories' })
    }
  }

  const handleSave = async () => {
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
        toast({ title: 'Success', description: result.message })
        setProfile(result.profile)
      } else {
        const err = await res.json()
        toast({ title: 'Error', description: err.error || 'Failed to save profile' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong' })
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 rounded-full border-2 border-primary border-t-transparent animate-spin"></div>
          <p className="text-muted-foreground">Loading supplier profile...</p>
        </div>
      </div>
    )
  }

  if (isSupplier === false) {
    return (
      <div className="flex min-h-[380px] items-center justify-center px-4">
        <Card className="w-full max-w-md text-center">
          <CardHeader>
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-warning/15 text-warning">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <CardTitle>Not a Supplier Account</CardTitle>
            <CardDescription>
              This page is only available for supplier companies. Your company is registered as a buyer.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" onClick={() => window.location.href = '/dashboard'}>
              Back to Dashboard
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Supplier Profile</h1>
          <p className="text-muted-foreground">
            Complete your supplier profile so buyers can find and contact you.
          </p>
        </div>
        <Button onClick={handleSave}>
          <CheckCircle2 className="h-4 w-4 mr-2" />
          Save Profile
        </Button>
      </div>

      <Card className="w-full max-w-2xl">
        <CardHeader>
          <CardTitle>Company Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label>Logo</Label>
            <FileUpload
              accept=".png,.jpg,.jpeg"
              maxSizeMB={2}
              imageOnly={true}
              folder="logos"
              onUpload={(result) => setLogoUrl(result.url)}
            />
            {logoUrl && (
              <div className="mt-3 flex items-center gap-3">
                <img
                  src={logoUrl}
                  alt="Logo preview"
                  className="h-12 w-12 rounded object-cover border"
                />
                <span className="text-xs text-muted-foreground">Logo uploaded</span>
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              PNG or JPG, max 2 MB. Shown at first log-in after approval and in Settings.
            </p>
          </div>

          <div className="space-y-2">
            <Label>Categories*</Label>
            <div className="grid grid-cols-2 gap-2">
              {categories.map((cat) => (
                <button
                  type="button"
                  key={cat.id}
                  onClick={() => {
                    const isSelected = formData.categoryIds.includes(cat.id)
                    setFormData({
                      ...formData,
                      categoryIds: isSelected
                        ? formData.categoryIds.filter((cid) => cid !== cat.id)
                        : [...formData.categoryIds, cat.id],
                    })
                  }}
                  className={`flex items-center justify-between p-3 rounded-xl border text-sm font-medium transition-all ${
                    formData.categoryIds.includes(cat.id)
                      ? 'bg-primary text-primary-foreground border-primary shadow-sm'
                      : 'bg-background text-muted-foreground border-input hover:border-foreground/25 hover:bg-accent/50 hover:text-foreground'
                  }`}
                >
                  <span>{cat.name}</span>
                  {formData.categoryIds.includes(cat.id) && (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Select one or more categories you supply.
            </p>
          </div>

          <div className="space-y-2">
            <Label>Proforma invoice prefix</Label>
            <Select
              value={formData.proformaPrefix}
              onValueChange={(val) => setFormData({ ...formData, proformaPrefix: val as any })}
            >
              <SelectTrigger>
                <SelectValue placeholder="PI" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="PI">PI</SelectItem>
                <SelectItem value="PF">PF</SelectItem>
                <SelectItem value="PFI">PFI</SelectItem>
                <SelectItem value="QT">QT</SelectItem>
                <SelectItem value="QUO">QUO</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Choose from list, no typing. Max 15 characters. Default: PI.
            </p>
          </div>

          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              Delivery offered
              <input
                type="checkbox"
                checked={formData.deliveryOffered}
                onChange={(e) =>
                  setFormData({ ...formData, deliveryOffered: e.target.checked })
                }
                className="rounded border-primary"
              />
            </Label>
            {formData.deliveryOffered && (
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Free delivery above (ETB)</Label>
                  <Input
                    type="number"
                    value={formData.freeDeliveryAbove}
                    onChange={(e) =>
                      setFormData({ ...formData, freeDeliveryAbove: e.target.value })
                    }
                    placeholder="0"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Delivery fee (ETB)</Label>
                  <Input
                    type="number"
                    value={formData.deliveryFee}
                    onChange={(e) =>
                      setFormData({ ...formData, deliveryFee: e.target.value })
                    }
                    placeholder="0"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label>Payment term*</Label>
            <Select
              value={formData.paymentTerm}
              onValueChange={(val) => setFormData({ ...formData, paymentTerm: val as any })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select payment term" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="BEFORE_DELIVERY">Before delivery</SelectItem>
                <SelectItem value="AFTER_DELIVERY">After delivery</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {profile && (
        <Card>
          <CardHeader>
            <CardTitle>Current Profile Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-muted-foreground">Categories</p>
                <p className="font-medium">
                  {profile.categories ? profile.categories.split(',').join(', ') : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Proforma prefix</p>
                <p className="font-medium">{profile.proformaPrefix}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Payment term</p>
                <p className="font-medium">{profile.paymentTerm}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Delivery</p>
                <p className="font-medium">
                  {profile.deliveryOffered ? 'Yes' : 'No'}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
