"use client"

import { useState } from 'react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

export interface DataTableProps<T> {
  columns: { key: string; label: string }[]
  data: T[]
  onRowAction?: (action: string, row: T) => void
  actions?: { label: string; value: string }[]
  emptyMessage?: string
}

export function DataTable<T extends Record<string, unknown>>({
  columns,
  data,
  onRowAction,
  actions,
  emptyMessage = 'No records found',
}: DataTableProps<T>) {
  const [sortedBy, setSortedBy] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(null)

  const sortedData = [...data].sort((a, b) => {
    if (!sortedBy) return 0
    const aVal = a[sortedBy.key] as unknown as string | number
    const bVal = b[sortedBy.key] as unknown as string | number
    if (aVal < bVal) return sortedBy.dir === 'asc' ? -1 : 1
    if (aVal > bVal) return sortedBy.dir === 'asc' ? 1 : -1
    return 0
  })

  if (data.length === 0) {
    return <div className="text-center py-4 text-muted-foreground">{emptyMessage}</div>
  }

  return (
    <div className="rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map((col) => (
              <TableHead key={col.key} className="cursor-pointer hover:bg-accent" onClick={() => {
                if (sortedBy?.key === col.key) {
                  setSortedBy({ key: col.key, dir: sortedBy.dir === 'asc' ? 'desc' : 'asc' })
                } else {
                  setSortedBy({ key: col.key, dir: 'asc' })
                }
              }}>
                {col.label}
              </TableHead>
            ))}
            {actions && <TableHead>Actions</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {sortedData.map((row, i) => (
            <TableRow key={i}>
              {columns.map((col) => (
                <TableCell key={col.key}>
                  {String(row[col.key] ?? '')}
                </TableCell>
              ))}
              {actions && (
                <TableCell>
                  <div className="flex gap-2">
                    {actions.map((action) => (
                      <button
                        key={action.value}
                        onClick={() => onRowAction?.(action.value, row)}
                        className="text-xs px-2 py-1 rounded border border-input hover:bg-accent"
                      >
                        {action.label}
                      </button>
                    ))}
                  </div>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
