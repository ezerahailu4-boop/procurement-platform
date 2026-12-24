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

interface Category {
  id: string
  name: string
  active: boolean
  createdAt: string
}

export default function CategoriesPage() {
  const { user } = useSession()
  const { toast } = useToast()
  const [categories, setCategories] = useState<Category[]>([])
  const [search, setSearch] = useState('')
  const [openDialog, setOpenDialog] = useState(false)
  const [dialogMode, setDialogMode] = useState<'create' | 'edit'>('create')
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null)
  const [formName, setFormName] = useState('')

  const isPlatformAdmin = user?.role === 'PLATFORM_ADMIN'

  const fetchCategories = useCallback(async () => {
    try {
      const url = isPlatformAdmin ? '/api/categories?includeInactive=true' : '/api/categories'
      const res = await fetch(url)
      if (res.ok) {
        setCategories(await res.json())
      }
    } catch {
      toast({ title: 'Error', description: 'Failed to load categories' })
    }
  }, [isPlatformAdmin, toast])

  useEffect(() => {
    fetchCategories()
  }, [fetchCategories])

  const handleSave = async () => {
    if (!formName.trim()) return
    try {
      if (dialogMode === 'create') {
        const res = await fetch('/api/categories', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: formName.trim(), active: true }),
        })
        if (res.ok) {
          toast({ title: 'Success', description: 'Category created' })
          setOpenDialog(false)
          setFormName('')
          fetchCategories()
        } else {
          const err = await res.json()
          toast({ title: 'Error', description: err.error || 'Failed to create category' })
        }
      } else if (selectedCategory) {
        const res = await fetch(
          `/api/categories?action=update&id=${selectedCategory.id}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: formName.trim() }),
          }
        )
        if (res.ok) {
          toast({ title: 'Success', description: 'Category updated' })
          setOpenDialog(false)
          setFormName('')
          fetchCategories()
        } else {
          const err = await res.json()
          toast({ title: 'Error', description: err.error || 'Failed to update category' })
        }
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong' })
    }
  }

  const handleToggle = async (category: Category) => {
    try {
      const action = category.active ? 'deactivate' : 'reactivate'
      const res = await fetch(
        `/api/categories?action=${action}&id=${category.id}`,
        { method: 'PATCH' }
      )
      if (res.ok) {
        toast({ title: 'Success', description: `Category ${action}d` })
        fetchCategories()
      } else {
        const err = await res.json()
        toast({ title: 'Error', description: err.error || 'Failed to update category' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong' })
    }
  }

  const filtered = categories.filter((c) =>
    c.name.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Categories & Units</h1>
          <p className="text-muted-foreground">
            Product categories and measurement units (soft delete only — never hard delete)
          </p>
        </div>
        {isPlatformAdmin && (
          <Button
            onClick={() => {
              setDialogMode('create')
              setSelectedCategory(null)
              setFormName('')
              setOpenDialog(true)
            }}
          >
            <Plus className="h-4 w-4 mr-2" />
            Add Category
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Categories</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Search</Label>
              <Input
                placeholder="Search categories..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              {filtered.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between p-3 rounded border bg-background"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-muted-foreground">{cat.active ? '●' : '○'}</span>
                    <span className={`font-medium ${!cat.active ? 'text-muted-foreground line-through' : ''}`}>
                      {cat.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge active={cat.active} />
                    {isPlatformAdmin && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleToggle(cat)}
                        >
                          {cat.active ? 'Deactivate' : 'Reactivate'}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          aria-label={`Edit ${cat.name}`}
                          onClick={() => {
                            setSelectedCategory(cat)
                            setFormName(cat.name)
                            setDialogMode('edit')
                            setOpenDialog(true)
                          }}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
              {filtered.length === 0 && (
                <p className="text-center text-muted-foreground py-4">
                  No categories found
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Units</CardTitle>
            <CardDescription>Measurement units for products</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {[
                { name: 'Kilogram', abbr: 'kg', active: true },
                { name: 'Gram', abbr: 'g', active: true },
                { name: 'Piece', abbr: 'pcs', active: true },
                { name: 'Meter', abbr: 'm', active: true },
                { name: 'Liter', abbr: 'L', active: true },
                { name: 'Box', abbr: 'box', active: false },
              ].map((unit) => (
                <div
                  key={unit.name}
                  className="flex items-center justify-between p-3 rounded border bg-background"
                >
                  <div className="flex items-center gap-3">
                    <span className={`text-xs font-medium ${unit.active ? 'text-green-600' : 'text-muted-foreground'}`}>
                      {unit.active ? '●' : '○'}
                    </span>
                    <div>
                      <div className="text-sm font-medium">{unit.name}</div>
                      <div className="text-xs text-muted-foreground">{unit.abbr}</div>
                    </div>
                  </div>
                  <span className={`text-xs px-2 py-1 rounded ${
                    unit.active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'
                  }`}>
                    {unit.active ? 'Active' : 'Inactive'}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {isPlatformAdmin && (
        <Dialog open={openDialog} onOpenChange={setOpenDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {dialogMode === 'create' ? 'Create Category' : 'Edit Category'}
              </DialogTitle>
              <DialogDescription>
                Category names must be unique. Categories are never deleted — only deactivated.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Category name*</Label>
                <Input
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Electronics"
                />
              </div>
            </div>
            <DialogFooter>
              <Button onClick={() => setOpenDialog(false)} variant="outline">
                Cancel
              </Button>
              <Button onClick={handleSave} disabled={!formName.trim()}>
                {dialogMode === 'create' ? 'Create' : 'Save'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}

function Badge({ active }: { active: boolean }) {
  return (
    <span className={`text-xs px-2 py-1 rounded font-medium ${
      active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'
    }`}>
      {active ? 'Active' : 'Inactive'}
    </span>
  )
}
