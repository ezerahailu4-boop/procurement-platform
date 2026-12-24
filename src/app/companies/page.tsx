"use client"

import { DataTable } from '@/components/ui/data-table'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useSession } from '@/hooks/use-session'

export default function CompaniesPage() {
  const { user } = useSession()

  const columns = [
    { key: 'name', label: 'Company Name' },
    { key: 'type', label: 'Type' },
    { key: 'email', label: 'Email' },
    { key: 'status', label: 'Status' },
  ]

  const data = [
    { name: 'Acme Trading LLC', type: 'BUYER', email: 'admin@acme.com', status: 'ACTIVE' },
    { name: 'Best Manufacturing', type: 'SUPPLIER', email: 'ops@bestmfg.com', status: 'PENDING' },
    { name: 'Global Wholesale', type: 'SUPPLIER', email: 'sales@globalw.com', status: 'SUSPENDED' },
  ]

  const isAdmin = user?.role === 'COMPANY_ADMIN'

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Companies</h1>
          <p className="text-muted-foreground">Manage company registrations and verification</p>
        </div>
        {isAdmin && (
          <Button>Register Company</Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Company Directory</CardTitle>
        </CardHeader>
        <CardContent>
          <DataTable
            columns={columns}
            data={data}
            actions={[
              { label: 'View', value: 'view' },
              ...(isAdmin ? [{ label: 'Verify', value: 'verify' }] : []),
              { label: 'Suspend', value: 'suspend' },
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
