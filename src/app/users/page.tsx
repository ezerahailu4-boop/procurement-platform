"use client"

import { DataTable } from '@/components/ui/data-table'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export default function UsersPage() {
  const columns = [
    { key: 'fullName', label: 'Full Name' },
    { key: 'email', label: 'Email' },
    { key: 'role', label: 'Role' },
    { key: 'status', label: 'Status' },
  ]

  const data = [
    { fullName: 'John Doe', email: 'john@acme.com', role: 'COMPANY_ADMIN', status: 'ACTIVE' },
    { fullName: 'Jane Smith', email: 'jane@acme.com', role: 'PURCHASER', status: 'ACTIVE' },
    { fullName: 'Bob Wilson', email: 'bob@acme.com', role: 'SIGNER', status: 'INVITED' },
  ]

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Users</h1>
          <p className="text-muted-foreground">Manage team members and permissions</p>
        </div>
        <Button>Invite User</Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Team Members</CardTitle>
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
