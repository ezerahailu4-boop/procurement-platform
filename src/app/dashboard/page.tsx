"use client"

import { useSession } from '@/hooks/use-session'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'

export default function DashboardPage() {
  const { user } = useSession()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">
          Welcome back, {user?.fullName}. Here's what's happening with {user?.companyId ? 'your company' : ''}.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Company Status</CardTitle>
            <CardDescription>Verification and registration overview</CardDescription>
          </CardHeader>
          <CardFooter className="flex items-center justify-between">
            <span className="text-sm font-medium">Status</span>
            <span className="text-sm font-semibold">Active</span>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Team Members</CardTitle>
            <CardDescription>Users in your company</CardDescription>
          </CardHeader>
          <CardFooter className="flex items-center justify-between">
            <span className="text-sm font-medium">Active users</span>
            <span className="text-sm font-semibold">—</span>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Telegram</CardTitle>
            <CardDescription>Bot notifications status</CardDescription>
          </CardHeader>
          <CardFooter className="flex items-center justify-between">
            <span className="text-sm font-medium">Linked</span>
            <span className="text-sm font-semibold">{user?.telegramLinked ? 'Yes' : 'No'}</span>
          </CardFooter>
        </Card>
      </div>
    </div>
  )
}
