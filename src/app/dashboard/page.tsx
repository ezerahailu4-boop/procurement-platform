"use client"

import { useEffect, useState } from 'react'
import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { useSession } from '@/hooks/use-session'
import { useToast } from '@/components/ui/toaster'
import { Users, ShieldCheck, Activity, LayoutDashboard, Building2 } from 'lucide-react'

interface DashboardStats {
  company: { id: string; name: string; status: string; type: string; createdAt: string } | null
  stats: {
    totalUsers: number
    activeUsers: number
    telegramLinked: number
    recentActivity: number
  }
}

interface ActivityLogItem {
  id: string
  action: string
  entity: string
  channel: string
  createdAt: string
  user: { fullName: string; email: string } | null
}

export default function DashboardPage() {
  const { user } = useSession()
  const { toast } = useToast()
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [recentLogs, setRecentLogs] = useState<ActivityLogItem[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const loadDashboard = async () => {
      try {
        const [statsRes, logsRes] = await Promise.all([
          fetch('/api/dashboard/stats'),
          fetch('/api/activity-logs?limit=5'),
        ])

        if (statsRes.ok) {
          setStats(await statsRes.json())
        } else {
          toast({ title: 'Error', description: 'Failed to load dashboard data' })
        }

        if (logsRes.ok) {
          setRecentLogs(await logsRes.json())
        }
      } catch {
        toast({ title: 'Error', description: 'Something went wrong' })
      } finally {
        setLoading(false)
      }
    }

    loadDashboard()
  }, [toast])

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground">Welcome back, {user?.fullName}</p>
        </div>
        <div className="flex flex-col items-center justify-center py-20">
          <div className="h-8 w-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <p className="mt-4 text-muted-foreground">Loading dashboard...</p>
        </div>
      </div>
    )
  }

  if (!stats) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground">Welcome back, {user?.fullName}</p>
        </div>
        <div className="bg-destructive/10 border border-destructive/50 rounded-lg p-4">
          <h3 className="text-sm font-medium text-destructive">Unable to load dashboard</h3>
          <p className="text-sm text-destructive/80 mt-1">
            Please check your connection and try again.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="mt-3 text-sm text-primary underline"
          >
            Refresh page
          </button>
        </div>
      </div>
    )
  }

  const statusColor = (status: string) => {
    switch (status) {
      case 'ACTIVE': return 'bg-green-100 text-green-700'
      case 'PENDING': return 'bg-yellow-100 text-yellow-700'
      case 'REJECTED': return 'bg-red-100 text-red-700'
      case 'SUSPENDED': return 'bg-gray-100 text-gray-700'
      default: return 'bg-gray-100 text-gray-700'
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">
          Welcome back, {user?.fullName}. Here&apos;s what&apos;s happening with{' '}
          {stats.company?.name || 'your company'}.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Company Status</CardTitle>
            <CardDescription>{stats.company?.type || 'COMPANY'}</CardDescription>
          </CardHeader>
          <CardFooter className="flex items-center justify-between">
            <span className="text-sm font-medium">Status</span>
            <span className={`px-2 py-0.5 rounded text-xs font-semibold ${statusColor(stats.company?.status ?? 'PENDING')}`}>
              {stats.company?.status ?? 'PENDING'}
            </span>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Team Members</CardTitle>
            <CardDescription>Users in your company</CardDescription>
          </CardHeader>
          <CardFooter className="flex items-center justify-between">
            <span className="text-sm font-medium">Active / Total</span>
            <span className="text-sm font-semibold">
              {stats.stats.activeUsers} / {stats.stats.totalUsers}
            </span>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Telegram</CardTitle>
            <CardDescription>Bot notifications status</CardDescription>
          </CardHeader>
          <CardFooter className="flex items-center justify-between">
            <span className="text-sm font-medium">Your account</span>
            <span className={`text-sm font-semibold ${user?.telegramLinked ? 'text-green-600' : 'text-muted-foreground'}`}>
              {user?.telegramLinked ? 'Linked' : 'Not linked'}
            </span>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Activity</CardTitle>
            <CardDescription>Recent actions</CardDescription>
          </CardHeader>
          <CardFooter className="flex items-center justify-between">
            <span className="text-sm font-medium">Logged events</span>
            <span className="text-sm font-semibold">{stats.stats.recentActivity}</span>
          </CardFooter>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Link href="/users" className="no-underline hover:no-underline">
                <Button variant="outline" className="w-full h-auto flex flex-col items-center gap-2 px-3 py-4">
                  <Users className="h-5 w-5" />
                  <span className="text-sm font-medium">Manage Users</span>
                </Button>
              </Link>
              <Link href="/companies" className="no-underline hover:no-underline">
                <Button variant="outline" className="w-full h-auto flex flex-col items-center gap-2 px-3 py-4">
                  <Building2 className="h-5 w-5" />
                  <span className="text-sm font-medium">Company Info</span>
                </Button>
              </Link>
              <Link href="/supplier" className="no-underline hover:no-underline">
                <Button variant="outline" className="w-full h-auto flex flex-col items-center gap-2 px-3 py-4">
                  <ShieldCheck className="h-5 w-5" />
                  <span className="text-sm font-medium">Supplier Profile</span>
                </Button>
              </Link>
              <Link href="/categories" className="no-underline hover:no-underline">
                <Button variant="outline" className="w-full h-auto flex flex-col items-center gap-2 px-3 py-4">
                  <LayoutDashboard className="h-5 w-5" />
                  <span className="text-sm font-medium">Categories</span>
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Recent Activity</CardTitle>
              <CardDescription>Latest actions in your company</CardDescription>
            </div>
            <Link href="/notifications" className="text-sm font-medium text-primary">
              View all
            </Link>
          </CardHeader>
          <CardContent>
            {recentLogs.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4">No activity logged yet.</p>
            ) : (
              <div className="space-y-3">
                {recentLogs.map((log) => (
                  <div key={log.id} className="flex items-start gap-3">
                    <Activity className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">{log.action.replaceAll('_', ' ')}</p>
                      <p className="text-xs text-muted-foreground">
                        {log.user?.fullName || 'System'} • {log.channel} •{' '}
                        {new Date(log.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
