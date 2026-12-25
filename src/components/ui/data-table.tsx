"use client"

import { useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Button } from '@/components/ui/button'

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

  const toggleSort = (key: string) => {
    setSortedBy((prev) =>
      prev?.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'asc' }
    )
  }

  const sortedData = [...data].sort((a, b) => {
    if (!sortedBy) return 0
    const aVal = a[sortedBy.key] as string | number | null | undefined
    const bVal = b[sortedBy.key] as string | number | null | undefined
    if (aVal == null && bVal == null) return 0
    if (aVal == null) return 1
    if (bVal == null) return -1
    if (aVal < bVal) return sortedBy.dir === 'asc' ? -1 : 1
    if (aVal > bVal) return sortedBy.dir === 'asc' ? 1 : -1
    return 0
  })

  if (data.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed py-10 text-center text-sm text-muted-foreground">
        {emptyMessage}
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {columns.map((col) => {
              const isActive = sortedBy?.key === col.key
              const SortIcon = !isActive
                ? ArrowUpDown
                : sortedBy.dir === 'asc'
                  ? ArrowUp
                  : ArrowDown
              return (
                <TableHead key={col.key}>
                  <button
                    type="button"
                    onClick={() => toggleSort(col.key)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground transition-colors hover:text-foreground"
                  >
                    <span>{col.label}</span>
                    <SortIcon className={`h-3.5 w-3.5 ${isActive ? 'text-primary' : 'opacity-50'}`} />
                  </button>
                </TableHead>
              )
            })}
            {actions && <TableHead className="text-right">Actions</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {sortedData.map((row, i) => (
            <TableRow key={i}>
              {columns.map((col) => (
                <TableCell key={col.key} className="tabular-nums">
                  {String(row[col.key] ?? '')}
                </TableCell>
              ))}
              {actions && (
                <TableCell>
                  <div className="flex justify-end gap-1.5">
                    {actions.map((action) => (
                      <Button
                        key={action.value}
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 rounded-lg px-2.5 text-xs"
                        onClick={() => onRowAction?.(action.value, row)}
                      >
                        {action.label}
                      </Button>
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
