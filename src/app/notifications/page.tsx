"use client"

import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useToast } from '@/components/ui/toaster'
import { Bell, Clock, CheckCircle2, X, Globe, Phone, Mail } from 'lucide-react'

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
  TELEGRAM: { label: 'Telegram', icon: Phone },
  API: { label: 'API', icon: Mail },
}

export default function NotificationsPage() {
  const { toast } = useToast()
  const [logs, setLogs] = useState<ActivityLog[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all')

  useEffect(() => {
    fetchLogs()
  }, [])

  const fetchLogs = async () => {
    try {
      const res = await fetch('/api/activity-logs')
      if (res.ok) {
        const data = await res.json()
        setLogs(data)
      }
    } catch {
      toast({ title: 'Error', description: 'Failed to load notifications' })
    } finally {
      setLoading(false)
    }
  }

  const filtered = filter === 'all' ? logs : logs.filter((l) => l.channel === filter)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Activity Log</h1>
          <p className="text-muted-foreground">
            View all system activity, log-ins, and verification decisions
          </p>
        </div>
        <Button onClick={fetchLogs}>
          <Clock className="h-4 w-4 mr-2" />
          Refresh
        </Button>
      </div>

      <div className="flex gap-2">
        <Button
          variant={filter === 'all' ? 'default' : 'outline'}
          onClick={() => setFilter('all')}
        >
          All
        </Button>
        <Button
          variant={filter === 'WEBSITE' ? 'default' : 'outline'}
          onClick={() => setFilter('WEBSITE')}
        >
          Website
        </Button>
        <Button
          variant={filter === 'TELEGRAM' ? 'default' : 'outline'}
          onClick={() => setFilter('TELEGRAM')}
        >
          Telegram
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Activity Log</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex flex-col items-center justify-center py-8">
              <div className="h-8 w-8 rounded-full border-2 border-primary border-t-transparent animate-spin"></div>
              <p className="mt-2 text-muted-foreground">Loading activity...</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
              <Bell className="h-12 w-12 opacity-50 mb-3" />
              <p>No activity recorded</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted">
                    <th className="text-left p-3 font-medium">Time</th>
                    <th className="text-left p-3 font-medium">Action</th>
                    <th className="text-left p-3 font-medium">Entity</th>
                    <th className="text-left p-3 font-medium">User</th>
                    <th className="text-left p-3 font-medium">Channel</th>
                    <th className="text-left p-3 font-medium">IP Address</th>
                    <th className="text-right p-3 font-medium">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((log) => {
                    const ChannelIcon = CHANNEL_LABELS[log.channel]?.icon || Globe
                    return (
                      <tr key={log.id} className="border-b hover:bg-muted/50">
                        <td className="p-3">
                          <div className="text-sm font-medium">{new Date(log.createdAt).toLocaleDateString()}</div>
                          <div className="text-xs text-muted-foreground">{new Date(log.createdAt).toLocaleTimeString()}</div>
                        </td>
                        <td className="p-3">{log.action}</td>
                        <td className="p-3">{log.entity}</td>
                        <td className="p-3">{log.user?.fullName || 'System'}</td>
                        <td className="p-3 flex items-center gap-2">
                          <ChannelIcon className="h-4 w-4" />
                          <span className="text-xs">{CHANNEL_LABELS[log.channel]?.label || log.channel}</span>
                        </td>
                        <td className="p-3 font-mono text-xs">{log.ipAddress || '—'}</td>
                        <td className="p-3 text-right">
                          {log.oldValue || log.newValue ? (
                            <Button size="sm" variant="outline" onClick={() => {}}>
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

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Log Retention</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground text-sm">
              Activity logs are automatically deleted after 60 days per security policy.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Privacy</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground text-sm">
              Passwords, PINs, and verification codes are never logged.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Security</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground text-sm">
              All actions are recorded with user, timestamp, channel, and IP address.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
