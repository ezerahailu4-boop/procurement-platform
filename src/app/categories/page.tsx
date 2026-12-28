"use client"

import { useState, useEffect, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useSession } from '@/hooks/use-session'
import { useToast } from '@/components/ui/toaster'
import { Plus, Pencil } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

interface CatalogItem {
  id: string
  name: string
  active: boolean
  createdAt: string
}

export default function CategoriesPage() {
  const { user } = useSession()
  const { toast } = useToast()

  const [categories, setCategories] = useState<CatalogItem[]>([])
  const [units, setUnits] = useState<CatalogItem[]>([])
  const [search, setSearch] = useState('')

  const [openDialog, setOpenDialog] = useState(false)
  const [dialogEntity, setDialogEntity] = useState<'category' | 'unit'>('category')
  const [dialogMode, setDialogMode] = useState<'create' | 'edit'>('create')
  const [selectedItem, setSelectedItem] = useState<CatalogItem | null>(null)
  const [formName, setFormName] = useState('')

  const isPlatformAdmin = user?.role === 'PLATFORM_ADMIN'

  const fetchAll = useCallback(async () => {
    const suffix = isPlatformAdmin ? '?includeInactive=true' : ''
    try {
      const [catRes, unitRes] = await Promise.all([
        fetch(`/api/categories${suffix}`),
        fetch(`/api/units${suffix}`),
      ])
      if (catRes.ok) setCategories(await catRes.json())
      if (unitRes.ok) setUnits(await unitRes.json())
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    }
  }, [isPlatformAdmin, toast])

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void fetchAll()
    })
    return () => cancelAnimationFrame(id)
  }, [fetchAll])

  const openCreate = (entity: 'category' | 'unit') => {
    setDialogEntity(entity)
    setDialogMode('create')
    setSelectedItem(null)
    setFormName('')
    setOpenDialog(true)
  }

  const openEdit = (entity: 'category' | 'unit', item: CatalogItem) => {
    setDialogEntity(entity)
    setDialogMode('edit')
    setSelectedItem(item)
    setFormName(item.name)
    setOpenDialog(true)
  }

  const handleSave = async () => {
    if (!formName.trim()) return
    const endpoint = dialogEntity === 'category' ? '/api/categories' : '/api/units'
    try {
      const res =
        dialogMode === 'create'
          ? await fetch(endpoint, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ name: formName.trim(), active: true }),
            })
          : await fetch(`${endpoint}?action=update&id=${selectedItem?.id}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ name: formName.trim() }),
            })

      if (res.ok) {
        toast({
          title: 'Success',
          description: `${dialogEntity === 'category' ? 'Category' : 'Unit'} ${
            dialogMode === 'create' ? 'created' : 'updated'
          }`,
        })
        setOpenDialog(false)
        setFormName('')
        fetchAll()
      } else {
        const err = await res.json()
        toast({ title: 'Error', description: err.error || 'Something went wrong. Try again.' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    }
  }

  const handleToggle = async (entity: 'category' | 'unit', item: CatalogItem) => {
    const endpoint = entity === 'category' ? '/api/categories' : '/api/units'
    const action = item.active ? 'deactivate' : 'reactivate'
    try {
      const res = await fetch(`${endpoint}?action=${action}&id=${item.id}`, { method: 'PATCH' })
      if (res.ok) {
        toast({ title: 'Success', description: `${entity === 'category' ? 'Category' : 'Unit'} ${action}d` })
        fetchAll()
      } else {
        const err = await res.json()
        toast({ title: 'Error', description: err.error || 'Something went wrong. Try again.' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    }
  }

  const filteredCategories = categories.filter((c) =>
    c.name.toLowerCase().includes(search.toLowerCase())
  )
  const filteredUnits = units.filter((u) =>
    u.name.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Categories &amp; Units</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Unique names, active yes/no — deactivated items are kept for history and never deleted.
          </p>
        </div>
        {isPlatformAdmin && (
          <div className="flex items-center gap-2">
            <Button onClick={() => openCreate('category')} className="rounded-xl">
              <Plus className="h-4 w-4 mr-1.5" />
              Add Category
            </Button>
            <Button variant="outline" onClick={() => openCreate('unit')} className="rounded-xl">
              <Plus className="h-4 w-4 mr-1.5" />
              Add Unit
            </Button>
          </div>
        )}
      </div>

      <div className="max-w-md">
        <Input
          placeholder="Search categories or units..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="rounded-xl"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="rounded-2xl shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg">Categories</CardTitle>
            <CardDescription>{filteredCategories.length} items</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {filteredCategories.map((cat) => (
              <ItemRow
                key={cat.id}
                item={cat}
                isAdmin={isPlatformAdmin}
                onToggle={() => handleToggle('category', cat)}
                onEdit={() => openEdit('category', cat)}
              />
            ))}
            {filteredCategories.length === 0 && (
              <p className="text-center text-sm text-muted-foreground py-6">No categories found</p>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg">Units</CardTitle>
            <CardDescription>{filteredUnits.length} items</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {filteredUnits.map((unit) => (
              <ItemRow
                key={unit.id}
                item={unit}
                isAdmin={isPlatformAdmin}
                onToggle={() => handleToggle('unit', unit)}
                onEdit={() => openEdit('unit', unit)}
              />
            ))}
            {filteredUnits.length === 0 && (
              <p className="text-center text-sm text-muted-foreground py-6">No units found</p>
            )}
          </CardContent>
        </Card>
      </div>

      {isPlatformAdmin && (
        <Dialog open={openDialog} onOpenChange={setOpenDialog}>
          <DialogContent className="rounded-2xl">
            <DialogHeader>
              <DialogTitle>
                {dialogMode === 'create' ? 'Add' : 'Edit'}{' '}
                {dialogEntity === 'category' ? 'Category' : 'Unit'}
              </DialogTitle>
              <DialogDescription>
                Names must be unique. Items are never hard deleted — use deactivate instead.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label>{dialogEntity === 'category' ? 'Category name*' : 'Unit name*'}</Label>
              <Input
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder={dialogEntity === 'category' ? 'e.g. Electronics' : 'e.g. Ton'}
                className="rounded-xl"
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpenDialog(false)} className="rounded-xl">
                Cancel
              </Button>
              <Button onClick={handleSave} disabled={!formName.trim()} className="rounded-xl">
                {dialogMode === 'create' ? 'Create' : 'Save'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}

function ItemRow({
  item,
  isAdmin,
  onToggle,
  onEdit,
}: {
  item: CatalogItem
  isAdmin: boolean
  onToggle: () => void
  onEdit: () => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 rounded-xl border bg-background px-3.5 py-2.5">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className={`h-2 w-2 rounded-full shrink-0 ${item.active ? 'bg-success' : 'bg-muted-foreground/40'}`} />
        <span className={`text-sm font-medium truncate ${!item.active ? 'text-muted-foreground line-through' : ''}`}>
          {item.name}
        </span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <span
          className={`text-xs px-2 py-0.5 rounded-full border font-semibold ${
            item.active
              ? 'bg-success/12 text-success border-success/25'
              : 'bg-muted text-muted-foreground border-border'
          }`}
        >
          {item.active ? 'Active' : 'Inactive'}
        </span>
        {isAdmin && (
          <>
            <Button size="sm" variant="outline" onClick={onToggle} className="h-8 rounded-lg text-xs">
              {item.active ? 'Deactivate' : 'Reactivate'}
            </Button>
            <Button size="sm" variant="ghost" aria-label={`Edit ${item.name}`} onClick={onEdit} className="h-8 w-8 p-0">
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
