"use client"

import { DataTable } from '@/components/ui/data-table'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export default function CategoriesPage() {
  const columns = [
    { key: 'name', label: 'Category Name' },
    { key: 'active', label: 'Active' },
  ]

  const data = [
    { name: 'Food & Beverages', active: true },
    { name: 'Textiles', active: true },
    { name: 'Electronics', active: false },
    { name: 'Construction Materials', active: true },
  ]

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Categories</h1>
          <p className="text-muted-foreground">Manage product categories (soft delete only)</p>
        </div>
        <Button>Add Category</Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Categories & Units</CardTitle>
        </CardHeader>
        <CardContent>
          <DataTable
            columns={columns}
            data={data}
            actions={[
              { label: 'Edit', value: 'edit' },
              { label: 'Deactivate', value: 'deactivate' },
            ]}
            onRowAction={(action, row) => {
              console.log(action, row)
            }}
          />
        </CardContent>
      </Card>
    </div>
  )
}
