"use client"

import { useState, useEffect, useCallback } from 'react'
import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useSession } from '@/hooks/use-session'
import { useToast } from '@/components/ui/toaster'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Plus, RefreshCw } from 'lucide-react'

interface Company {
  id: string
  name: string
  type: string
  email: string
  tin: string
  status: string
  verificationDecision: string | null
  _count?: { users: number }
  createdAt: string
}

export default function CompaniesPage() {
  const { user } = useSession()
  const { toast } = useToast()
  const [companies, setCompanies] = useState<Company[]>([])
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [openDialog, setOpenDialog] = useState(false)
  const [dialogAction, setDialogAction] = useState<'verify' | 'suspend' | 'restore'>('verify')
  const [selectedCompany, setSelectedCompany] = useState<Company | null>(null)
  const [verificationReason, setVerificationReason] = useState('')
  const [tradeLicenceExpiry, setTradeLicenceExpiry] = useState('')

  const isPlatformAdmin = user?.role === 'PLATFORM_ADMIN'

  const fetchCompanies = useCallback(async () => {
    try {
      const params = new URLSearchParams()
      if (search) params.set('search', search)
      if (typeFilter) params.set('type', typeFilter)
      if (statusFilter) params.set('status', statusFilter)

      const res = await fetch(`/api/companies?${params}`)
      if (res.ok) {
        setCompanies(await res.json())
      } else {
        toast({ title: 'Error', description: 'Failed to load companies' })
      }
    } catch {
      toast({ title: 'Error', description: 'Failed to load companies' })
    }
  }, [search, typeFilter, statusFilter, toast])

  useEffect(() => {
    fetchCompanies()
  }, [fetchCompanies])

  const closeDialog = () => {
    setOpenDialog(false)
    setSelectedCompany(null)
    setVerificationReason('')
    setTradeLicenceExpiry('')
  }

  const handleVerify = async (company: Company, decision: 'APPROVED' | 'REJECTED') => {
    try {
      const expiryIso =
        decision === 'APPROVED' && tradeLicenceExpiry
          ? new Date(tradeLicenceExpiry).toISOString()
          : undefined

      const res = await fetch('/api/companies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: company.id,
          decision,
          tradeLicenceExpiry: expiryIso,
          reason: verificationReason || undefined,
        }),
      })

      if (res.ok) {
        toast({ title: 'Success', description: `Company ${decision.toLowerCase()}` })
        closeDialog()
        fetchCompanies()
      } else {
        const err = await res.json()
        toast({ title: 'Error', description: err.error || 'Verification failed' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong' })
    }
  }

  const handleStatusChange = async (action: 'suspend' | 'restore') => {
    if (!selectedCompany) return
    try {
      const res = await fetch(
        `/api/companies?action=${action}&id=${selectedCompany.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: verificationReason }),
        }
      )

      if (res.ok) {
        toast({ title: 'Success', description: `Company ${action}ed` })
        closeDialog()
        fetchCompanies()
      } else {
        const err = await res.json()
        toast({ title: 'Error', description: err.error || 'Action failed' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong' })
    }
  }

  const filtered = companies.filter((c) => {
    const matchesSearch =
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.email.toLowerCase().includes(search.toLowerCase()) ||
      c.tin.includes(search)
    const matchesType = !typeFilter || typeFilter === 'ALL' || c.type === typeFilter
    const matchesStatus = !statusFilter || statusFilter === 'ALL' || c.status === statusFilter
    return matchesSearch && matchesType && matchesStatus
  })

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
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Companies</h1>
          <p className="text-muted-foreground">
            {isPlatformAdmin
              ? 'Manage company registrations and verification'
              : 'View your company registration details'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={fetchCompanies}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
          {isPlatformAdmin && (
            <Link href="/auth/register" className="no-underline hover:no-underline">
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                Register
              </Button>
            </Link>
          )}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Company Directory</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="search">Search</Label>
              <Input
                id="search"
                placeholder="Name, email, or TIN"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="typeFilter">Type</Label>
              <Select value={typeFilter} onValueChange={(val) => setTypeFilter(val === 'ALL' ? '' : val)}>
                <SelectTrigger>
                  <SelectValue placeholder="All types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All types</SelectItem>
                  <SelectItem value="BUYER">Buyer</SelectItem>
                  <SelectItem value="SUPPLIER">Supplier</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="statusFilter">Status</Label>
              <Select value={statusFilter} onValueChange={(val) => setStatusFilter(val === 'ALL' ? '' : val)}>
                <SelectTrigger>
                  <SelectValue placeholder="All statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All statuses</SelectItem>
                  <SelectItem value="PENDING">Pending</SelectItem>
                  <SelectItem value="ACTIVE">Active</SelectItem>
                  <SelectItem value="REJECTED">Rejected</SelectItem>
                  <SelectItem value="SUSPENDED">Suspended</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted">
                  <th className="text-left p-3 font-medium">Company</th>
                  <th className="text-left p-3 font-medium">Type</th>
                  <th className="text-left p-3 font-medium">Email</th>
                  <th className="text-left p-3 font-medium">TIN</th>
                  <th className="text-left p-3 font-medium">Status</th>
                  <th className="text-left p-3 font-medium">Users</th>
                  {isPlatformAdmin && <th className="text-right p-3 font-medium">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map((company) => (
                  <tr key={company.id} className="border-b hover:bg-muted/50">
                    <td className="p-3">
                      <div className="font-medium">{company.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {new Date(company.createdAt).toLocaleDateString()}
                      </div>
                    </td>
                    <td className="p-3">
                      <span className={`px-2 py-1 rounded text-xs font-medium ${
                        company.type === 'BUYER' ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700'
                      }`}>
                        {company.type}
                      </span>
                    </td>
                    <td className="p-3">{company.email}</td>
                    <td className="p-3 font-mono text-xs">{company.tin}</td>
                    <td className="p-3">
                      <span className={`px-2 py-1 rounded text-xs font-medium ${statusColor(company.status)}`}>
                        {company.status}
                      </span>
                    </td>
                    <td className="p-3">{company._count?.users ?? 0}</td>
                    {isPlatformAdmin && (
                      <td className="p-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {company.status === 'PENDING' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setSelectedCompany(company)
                                setDialogAction('verify')
                                setOpenDialog(true)
                              }}
                            >
                              Verify
                            </Button>
                          )}
                          {company.status === 'ACTIVE' && (
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => {
                                setSelectedCompany(company)
                                setDialogAction('suspend')
                                setOpenDialog(true)
                              }}
                            >
                              Suspend
                            </Button>
                          )}
                          {company.status === 'SUSPENDED' && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setSelectedCompany(company)
                                setDialogAction('restore')
                                setOpenDialog(true)
                              }}
                            >
                              Restore
                            </Button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={isPlatformAdmin ? 7 : 6} className="p-6 text-center text-muted-foreground">
                      No companies found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {isPlatformAdmin && (
        <Dialog open={openDialog} onOpenChange={(open) => (open ? setOpenDialog(true) : closeDialog())}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {dialogAction === 'verify'
                  ? `Verify ${selectedCompany?.name ?? ''}`
                  : dialogAction === 'suspend'
                    ? `Suspend ${selectedCompany?.name ?? ''}`
                    : `Restore ${selectedCompany?.name ?? ''}`}
              </DialogTitle>
              <DialogDescription>
                {dialogAction === 'verify'
                  ? 'Review the company details and make a verification decision.'
                  : dialogAction === 'suspend'
                    ? 'Provide a reason for suspending this company.'
                    : 'Restore this company to active status.'}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              {dialogAction === 'verify' && (
                <div className="space-y-2">
                  <Label>Trade licence expiry date (required to approve)</Label>
                  <Input
                    type="datetime-local"
                    value={tradeLicenceExpiry}
                    onChange={(e) => setTradeLicenceExpiry(e.target.value)}
                  />
                </div>
              )}
              <div className="space-y-2">
                <Label>Reason (min 10 chars when rejecting)</Label>
                <Input
                  value={verificationReason}
                  onChange={(e) => setVerificationReason(e.target.value)}
                  placeholder="Enter reason..."
                />
              </div>
            </div>

            <DialogFooter>
              <Button onClick={closeDialog} variant="outline">
                Cancel
              </Button>
              {dialogAction === 'verify' && selectedCompany ? (
                <>
                  <Button
                    onClick={() => handleVerify(selectedCompany, 'REJECTED')}
                    variant="destructive"
                    disabled={verificationReason.trim().length < 10}
                  >
                    Reject
                  </Button>
                  <Button
                    onClick={() => handleVerify(selectedCompany, 'APPROVED')}
                    disabled={!tradeLicenceExpiry}
                  >
                    Approve
                  </Button>
                </>
              ) : (
                <Button
                  onClick={() =>
                    dialogAction === 'suspend'
                      ? handleStatusChange('suspend')
                      : handleStatusChange('restore')
                  }
                  disabled={!verificationReason.trim()}
                >
                  {dialogAction === 'suspend' ? 'Suspend' : 'Restore'}
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
