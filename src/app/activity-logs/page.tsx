"use client"

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/affectui/shimmer-loader'
import { useToast } from '@/components/ui/toaster'
import { formatAddisDateTime } from '@/lib/stage2-rules'
import { Download, Flag, RefreshCw, ShieldCheck } from 'lucide-react'

interface LogRow {
  id: string
  action: string
  entity: string
  entityId: string | null
  recordNumber: string | null
  flagged: boolean
  oldValue: string | null
  newValue: string | null
  channel: string
  createdAt: string
  user: { fullName: string; email: string } | null
  company: { name: string; type: string } | null
}

export default function ActivityLogsPage() {
  const { toast } = useToast()
  const [logs, setLogs] = useState<LogRow[]>([])
  const [loading, setLoading] = useState(true)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [action, setAction] = useState('')
  const [recordNumber, setRecordNumber] = useState('')
  const [flagged, setFlagged] = useState(false)

  const buildQs = useCallback(() => {
    const qs = new URLSearchParams({ limit: '200' })
    if (from) qs.set('from', from)
    if (to) qs.set('to', to)
    if (action.trim()) qs.set('action', action.trim())
    if (recordNumber.trim()) qs.set('recordNumber', recordNumber.trim())
    if (flagged) qs.set('flagged', 'true')
    return qs
  }, [from, to, action, recordNumber, flagged])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/activity-logs?${buildQs()}`)
      if (res.ok) setLogs(await res.json())
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    } finally {
      setLoading(false)
    }
  }, [buildQs, toast])

  useEffect(() => {
    const raf = requestAnimationFrame(() => void load())
    return () => cancelAnimationFrame(raf)
  }, [load])

  const exportCsv = () => {
    const qs = buildQs()
    qs.set('format', 'csv')
    window.open(`/api/activity-logs?${qs}`, '_blank')
  }

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="taf-stripe h-[3px] w-full" aria-hidden />
        <div className="p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
              <ShieldCheck className="h-3.5 w-3.5" /> Immutable Audit Trail
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Activity Logs</h1>
            <p className="text-sm text-muted-foreground">
              Read-only record of all platform actions. Nobody can edit or delete entries.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => void load()} className="gap-1.5">
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
            <Button variant="brand" size="sm" onClick={exportCsv} className="gap-1.5">
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
          </div>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Filters</CardTitle>
          <CardDescription>{logs.length} entry(ies)</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
            <div className="space-y-1">
              <Label className="text-xs">From date</Label>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">To date</Label>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Action contains</Label>
              <Input placeholder="AWARD, ORDER, RFQ..." value={action} onChange={(e) => setAction(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Record number</Label>
              <Input placeholder="RFQ-..., ORD-..." value={recordNumber} onChange={(e) => setRecordNumber(e.target.value)} />
            </div>
            <label className="flex items-center gap-2 h-10 text-xs font-medium px-2 rounded-md border bg-muted/30 cursor-pointer">
              <input type="checkbox" checked={flagged} onChange={(e) => setFlagged(e.target.checked)} />
              Flagged only
            </label>
          </div>

          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((n) => <Skeleton key={n} height={46} radius={8} />)}
            </div>
          ) : logs.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">No matching activity logs.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="p-2.5 text-left">Time (EAT)</th>
                    <th className="p-2.5 text-left">Company</th>
                    <th className="p-2.5 text-left">User</th>
                    <th className="p-2.5 text-left">Action</th>
                    <th className="p-2.5 text-left">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((l) => (
                    <tr key={l.id} className="border-b last:border-0 hover:bg-muted/25">
                      <td className="p-2.5 whitespace-nowrap text-muted-foreground">{formatAddisDateTime(l.createdAt)}</td>
                      <td className="p-2.5 font-medium">{l.company?.name || '—'}</td>
                      <td className="p-2.5">{l.user?.fullName || l.user?.email || '—'}</td>
                      <td className="p-2.5">
                        <span className="inline-flex items-center gap-1 font-mono font-semibold">
                          {l.flagged && <Flag className="h-3 w-3 text-warning" />}
                          {l.action}
                        </span>
                      </td>
                      <td className="p-2.5 text-muted-foreground max-w-[320px] truncate" title={l.newValue || ''}>
                        {l.newValue || l.entityId || '—'}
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
