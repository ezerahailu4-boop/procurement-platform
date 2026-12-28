"use client"

import { useCallback, useEffect, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useToast } from '@/components/ui/toaster'
import { Bell, Clock, Globe, Send, Mail, CheckCheck, RefreshCw, Activity } from 'lucide-react'

interface NotificationItem {
  id: string
  type: string
  title: string
  message: string
  read: boolean
  telegramSent: boolean
  telegramStatus: string
  telegramAttempts: number
  createdAt: string
}

interface ActivityLog {
  id: string
  action: string
  entity: string
  entityId: string | null
  oldValue: string | null
  newValue: string | null
  channel: string
  ipAddress: string | null
  createdAt: string
  user: { fullName: string; email: string } | null
}

const CHANNEL_LABELS: Record<string, { label: string; icon: React.ElementType }> = {
  WEBSITE: { label: 'Website', icon: Globe },
  TELEGRAM: { label: 'Telegram', icon: Send },
  API: { label: 'API', icon: Mail },
}

export default function NotificationsPage() {
  const { toast } = useToast()
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [logs, setLogs] = useState<ActivityLog[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all')
  const [selectedLog, setSelectedLog] = useState<ActivityLog | null>(null)

  const fetchAll = useCallback(async () => {
    setLoading(true)
    try {
      const [notifRes, logRes] = await Promise.all([
        fetch('/api/notifications'),
        fetch('/api/activity-logs?limit=100'),
      ])
      if (notifRes.ok) {
        const data = await notifRes.json()
        setNotifications(data.notifications || [])
        setUnreadCount(data.unreadCount || 0)
      }
      if (logRes.ok) {
        setLogs(await logRes.json())
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void fetchAll()
    })
    return () => cancelAnimationFrame(id)
  }, [fetchAll])

  const markRead = async (id?: string) => {
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(id ? { id } : { markAll: true }),
      })
      if (res.ok) fetchAll()
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    }
  }

  const filteredLogs = filter === 'all' ? logs : logs.filter((l) => l.channel === filter)

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Notifications &amp; Activity</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Platform alerts (with Telegram 3× retry status) and 60-day immutable audit trail.
          </p>
        </div>
        <Button variant="outline" onClick={fetchAll} className="rounded-xl gap-2">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      <Tabs defaultValue="notifications" className="space-y-4">
        <TabsList className="rounded-xl">
          <TabsTrigger value="notifications" className="rounded-lg gap-2">
            <Bell className="h-4 w-4" />
            Notifications
            {unreadCount > 0 && (
              <span className="rounded-full bg-primary text-primary-foreground px-1.5 py-0.5 text-xs font-bold">
                {unreadCount}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="activity" className="rounded-lg gap-2">
            <Activity className="h-4 w-4" />
            Activity Log
          </TabsTrigger>
        </TabsList>

        <TabsContent value="notifications">
          <Card className="rounded-2xl shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="text-lg">Inbox</CardTitle>
                <CardDescription>
                  Registrations, approvals, rejections, and suspensions
                </CardDescription>
              </div>
              {unreadCount > 0 && (
                <Button size="sm" variant="outline" onClick={() => markRead()} className="rounded-xl gap-1.5">
                  <CheckCheck className="h-4 w-4" />
                  Mark all read
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-2.5">
              {notifications.length === 0 ? (
                <div className="py-12 text-center text-muted-foreground">
                  <Bell className="h-10 w-10 opacity-40 mx-auto mb-2" />
                  <p className="text-sm">No notifications yet</p>
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 transition-colors ${
                      n.read ? 'bg-background' : 'bg-primary/5 border-primary/25'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        {!n.read && <span className="h-2 w-2 rounded-full bg-primary shrink-0" />}
                        <p className="font-semibold text-sm">{n.title}</p>
                        <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-semibold">
                          {n.type}
                        </span>
                        {n.telegramStatus !== 'SKIPPED' && (
                          <span
                            className={`rounded-md border px-2 py-0.5 text-xs font-semibold tabular-nums ${
                              n.telegramStatus === 'SENT'
                                ? 'bg-success/12 text-success border-success/25'
                                : 'bg-destructive/12 text-destructive border-destructive/25'
                            }`}
                          >
                            TG: {n.telegramStatus} ({n.telegramAttempts} try)
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground">{n.message}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(n.createdAt).toLocaleString()}
                      </p>
                    </div>
                    {!n.read && (
                      <Button size="sm" variant="ghost" onClick={() => markRead(n.id)} className="shrink-0">
                        Mark read
                      </Button>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="activity" className="space-y-4">
          <div className="flex gap-2">
            {['all', 'WEBSITE', 'TELEGRAM', 'API'].map((ch) => (
              <Button
                key={ch}
                size="sm"
                variant={filter === ch ? 'default' : 'outline'}
                className="rounded-xl"
                onClick={() => setFilter(ch)}
              >
                {ch === 'all' ? 'All' : CHANNEL_LABELS[ch]?.label || ch}
              </Button>
            ))}
          </div>

          <Card className="rounded-2xl shadow-sm">
            <CardContent className="p-0">
              {filteredLogs.length === 0 ? (
                <div className="py-12 text-center text-muted-foreground">
                  <Clock className="h-10 w-10 opacity-40 mx-auto mb-2" />
                  <p className="text-sm">No activity recorded</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/60">
                        <th className="text-left p-3.5 font-medium">Time</th>
                        <th className="text-left p-3.5 font-medium">Action</th>
                        <th className="text-left p-3.5 font-medium">User</th>
                        <th className="text-left p-3.5 font-medium">Channel</th>
                        <th className="text-left p-3.5 font-medium">IP</th>
                        <th className="text-right p-3.5 font-medium">Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredLogs.map((log) => {
                        const ChannelIcon = CHANNEL_LABELS[log.channel]?.icon || Globe
                        return (
                          <tr key={log.id} className="border-b last:border-0 hover:bg-muted/40">
                            <td className="p-3.5 whitespace-nowrap tabular-nums">
                              <div className="font-medium text-xs">
                                {new Date(log.createdAt).toLocaleDateString()}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {new Date(log.createdAt).toLocaleTimeString()}
                              </div>
                            </td>
                            <td className="p-3.5">
                              <span className="font-medium">{log.action.replaceAll('_', ' ')}</span>
                              <div className="text-xs text-muted-foreground">{log.entity}</div>
                            </td>
                            <td className="p-3.5">{log.user?.fullName || 'System'}</td>
                            <td className="p-3.5">
                              <span className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-0.5 text-xs">
                                <ChannelIcon className="h-3 w-3" />
                                {CHANNEL_LABELS[log.channel]?.label || log.channel}
                              </span>
                            </td>
                            <td className="p-3.5 font-mono text-xs">{log.ipAddress || '—'}</td>
                            <td className="p-3.5 text-right">
                              {log.oldValue || log.newValue ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="rounded-lg h-8"
                                  onClick={() => setSelectedLog(log)}
                                >
                                  View
                                </Button>
                              ) : (
                                <span className="text-xs text-muted-foreground">—</span>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={!!selectedLog} onOpenChange={(open) => !open && setSelectedLog(null)}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>{selectedLog?.action.replaceAll('_', ' ')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            {selectedLog?.oldValue && (
              <div>
                <p className="text-xs font-semibold text-muted-foreground mb-1">Old Value</p>
                <pre className="rounded-xl bg-muted p-3 text-xs overflow-x-auto whitespace-pre-wrap break-all">
                  {selectedLog.oldValue}
                </pre>
              </div>
            )}
            {selectedLog?.newValue && (
              <div>
                <p className="text-xs font-semibold text-muted-foreground mb-1">New Value</p>
                <pre className="rounded-xl bg-muted p-3 text-xs overflow-x-auto whitespace-pre-wrap break-all">
                  {selectedLog.newValue}
                </pre>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
