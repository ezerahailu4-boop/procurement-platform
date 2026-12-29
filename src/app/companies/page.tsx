"use client"

import { useState, useEffect, useCallback } from 'react'
import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
import { FileUpload } from '@/components/upload/file-upload'
import { Plus, RefreshCw, Phone, FileText, ExternalLink, AlertTriangle, Pencil, ArrowRight, History } from 'lucide-react'

interface ReviewDiffSnapshot {
  name?: string
  tin?: string
  tradeLicenceUrl?: string | null
  otherDocumentsUrl?: string | null
  status?: string
}

interface CompanyReviewDiff {
  action: 'COMPANY_REVERIFICATION_TRIGGERED' | 'COMPANY_RESUBMITTED'
  createdAt: string
  changedBy: string | null
  changedFields: string[]
  old: ReviewDiffSnapshot
  new: ReviewDiffSnapshot
}

interface Company {
  id: string
  name: string
  type: string
  email: string
  tin: string
  city: string
  address: string
  contactName: string
  phone: string
  tradeLicenceUrl: string | null
  otherDocumentsUrl: string | null
  tradeLicenceExpiry: string | null
  status: string
  verificationDecision: string | null
  verificationReason: string | null
  latestReviewDiff?: CompanyReviewDiff | null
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
  const [nowMs, setNowMs] = useState(0)

  const [editOpen, setEditOpen] = useState(false)
  const [editForm, setEditForm] = useState({
    name: '',
    tin: '',
    city: '',
    address: '',
    contactName: '',
    phone: '',
    tradeLicenceUrl: '',
    otherDocumentsUrl: '',
  })

  const isPlatformAdmin = user?.role === 'PLATFORM_ADMIN'
  const isCompanyAdmin = user?.role === 'COMPANY_ADMIN'

  const fetchCompanies = useCallback(async () => {
    try {
      const params = new URLSearchParams()
      if (search) params.set('search', search)
      if (typeFilter) params.set('type', typeFilter)
      if (statusFilter) params.set('status', statusFilter)

      const res = await fetch(`/api/companies?${params}`)
      if (res.ok) {
        setCompanies(await res.json())
        setNowMs(Date.now())
      } else {
        toast({ title: 'Error', description: 'Failed to load companies' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    }
  }, [search, typeFilter, statusFilter, toast])

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void fetchCompanies()
    })
    return () => cancelAnimationFrame(id)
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
          ? new Date(
              tradeLicenceExpiry.includes('T')
                ? tradeLicenceExpiry
                : `${tradeLicenceExpiry}T23:59:59+03:00`
            ).toISOString()
          : undefined

      const res = await fetch('/api/companies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: company.id,
          decision,
          tradeLicenceExpiry: expiryIso,
          reason: verificationReason.trim() || undefined,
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
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    }
  }

  const handleStatusChange = async (action: 'suspend' | 'restore') => {
    if (!selectedCompany) return
    try {
      const res = await fetch(`/api/companies?action=${action}&id=${selectedCompany.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: verificationReason.trim() }),
      })

      if (res.ok) {
        toast({ title: 'Success', description: `Company ${action}ed` })
        closeDialog()
        fetchCompanies()
      } else {
        const err = await res.json()
        toast({ title: 'Error', description: err.error || 'Action failed' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    }
  }

  const openEditCompany = (company: Company) => {
    setSelectedCompany(company)
    setEditForm({
      name: company.name,
      tin: company.tin,
      city: company.city,
      address: company.address,
      contactName: company.contactName,
      phone: company.phone,
      tradeLicenceUrl: company.tradeLicenceUrl || '',
      otherDocumentsUrl: company.otherDocumentsUrl || '',
    })
    setEditOpen(true)
  }

  const handleSaveCompany = async (resubmit = false) => {
    if (!selectedCompany) return
    try {
      const res = await fetch('/api/companies', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          ...editForm,
          tradeLicenceUrl: editForm.tradeLicenceUrl || undefined,
          otherDocumentsUrl: editForm.otherDocumentsUrl || undefined,
          resubmit,
        }),
      })
      const data = await res.json()
      if (res.ok) {
        toast({ title: 'Saved', description: data.message })
        setEditOpen(false)
        fetchCompanies()
      } else {
        toast({ title: 'Error', description: data.error || 'Failed to update company' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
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
      case 'ACTIVE': return 'bg-success/12 text-success border border-success/25'
      case 'PENDING': return 'bg-warning/15 text-warning border border-warning/30'
      case 'REJECTED': return 'bg-destructive/12 text-destructive border border-destructive/25'
      case 'SUSPENDED': return 'bg-muted text-muted-foreground border border-border'
      default: return 'bg-muted text-muted-foreground border border-border'
    }
  }

  const docUrl = (url: string | null) => {
    if (!url) return null
    if (url.startsWith('/uploads/')) return url.replace('/uploads/', '/api/files/')
    return url
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Companies</h1>
          <p className="text-muted-foreground text-sm mt-1">
            {isPlatformAdmin
              ? 'Review registrations, view submitted documents, verify licences, suspend or restore companies.'
              : 'View your submitted documents and update your company profile. Changing name, TIN, trade licence, or certification triggers re-verification.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={fetchCompanies} className="rounded-xl">
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
          {isPlatformAdmin && (
            <Link href="/auth/register" className="no-underline hover:no-underline">
              <Button className="rounded-xl">
                <Plus className="h-4 w-4 mr-2" />
                Register
              </Button>
            </Link>
          )}
        </div>
      </div>

      <Card className="rounded-2xl shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg">Company Directory</CardTitle>
          <CardDescription>{filtered.length} company(s)</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="search">Search</Label>
              <Input
                id="search"
                placeholder="Name, email, or TIN"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select value={typeFilter} onValueChange={(val) => setTypeFilter(val === 'ALL' ? '' : val)}>
                <SelectTrigger className="rounded-xl">
                  <SelectValue placeholder="All types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All types</SelectItem>
                  <SelectItem value="BUYER">Buyer</SelectItem>
                  <SelectItem value="SUPPLIER">Supplier</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={statusFilter} onValueChange={(val) => setStatusFilter(val === 'ALL' ? '' : val)}>
                <SelectTrigger className="rounded-xl">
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
                <tr className="border-b bg-muted/60">
                  <th className="text-left p-3.5 font-medium">Company</th>
                  <th className="text-left p-3.5 font-medium">Type</th>
                  <th className="text-left p-3.5 font-medium">Contact</th>
                  <th className="text-left p-3.5 font-medium">TIN</th>
                  <th className="text-left p-3.5 font-medium">Documents</th>
                  <th className="text-left p-3.5 font-medium">Status</th>
                  <th className="text-left p-3.5 font-medium">Users</th>
                  <th className="text-right p-3.5 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((company) => (
                  <tr key={company.id} className="border-b last:border-0 hover:bg-muted/40">
                    <td className="p-3.5">
                      <div className="font-semibold">{company.name}</div>
                      <div className="text-xs text-muted-foreground">{company.city}</div>
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`px-2 py-0.5 rounded-full border text-xs font-semibold ${
                          company.type === 'BUYER'
                            ? 'bg-info/12 text-info border-info/25'
                            : 'bg-primary/10 text-primary border-primary/25'
                        }`}
                      >
                        {company.type}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <div className="text-xs font-medium">{company.contactName}</div>
                      <div className="text-xs text-muted-foreground">{company.phone}</div>
                    </td>
                    <td className="p-3.5 font-mono text-xs">{company.tin}</td>
                    <td className="p-3.5">
                      <div className="flex flex-wrap gap-1.5">
                        {docUrl(company.tradeLicenceUrl) && (
                          <a
                            href={docUrl(company.tradeLicenceUrl)!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border bg-background px-2 py-1 text-xs font-medium text-foreground hover:bg-accent hover:text-accent-foreground no-underline hover:no-underline"
                          >
                            <FileText className="h-3 w-3 text-primary" />
                            Licence
                            <ExternalLink className="h-3 w-3 opacity-70" />
                          </a>
                        )}
                        {docUrl(company.otherDocumentsUrl) && (
                          <a
                            href={docUrl(company.otherDocumentsUrl)!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border bg-background px-2 py-1 text-xs font-medium text-foreground hover:bg-accent hover:text-accent-foreground no-underline hover:no-underline"
                          >
                            <FileText className="h-3 w-3 text-primary" />
                            Cert / Docs
                            <ExternalLink className="h-3 w-3 opacity-70" />
                          </a>
                        )}
                        {!docUrl(company.tradeLicenceUrl) && !docUrl(company.otherDocumentsUrl) && (
                          <span className="text-xs text-muted-foreground">None</span>
                        )}
                      </div>
                    </td>
                    <td className="p-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${statusColor(company.status)}`}>
                          {company.status}
                        </span>
                        {company.tradeLicenceExpiry && nowMs > 0 && new Date(company.tradeLicenceExpiry).getTime() <= nowMs && (
                          <span className="px-2 py-0.5 rounded-full border border-destructive/30 bg-destructive/12 text-destructive text-xs font-semibold">
                            Licence expired
                          </span>
                        )}
                        {isPlatformAdmin && company.status === 'PENDING' && company.latestReviewDiff && (
                          <span
                            className={`px-2 py-0.5 rounded-full border text-xs font-semibold ${
                              company.latestReviewDiff.action === 'COMPANY_RESUBMITTED'
                                ? 'bg-info/12 text-info border-info/25'
                                : 'bg-warning/15 text-warning border-warning/30'
                            }`}
                          >
                            {company.latestReviewDiff.action === 'COMPANY_RESUBMITTED' ? 'Resubmitted' : 'Re-verify'}
                          </span>
                        )}
                      </div>
                      {company.tradeLicenceExpiry && (
                        <p className={`text-xs mt-1 ${nowMs > 0 && new Date(company.tradeLicenceExpiry).getTime() <= nowMs ? 'text-destructive font-medium' : 'text-muted-foreground'}`}>
                          Licence exp: {new Date(company.tradeLicenceExpiry).toLocaleDateString()}
                        </p>
                      )}
                      {company.status === 'REJECTED' && company.verificationReason && (
                        <p className="text-xs text-destructive/90 mt-1 max-w-[200px] truncate" title={company.verificationReason}>
                          {company.verificationReason}
                        </p>
                      )}
                    </td>
                    <td className="p-3.5">{company._count?.users ?? 0}</td>
                    <td className="p-3.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {isPlatformAdmin && company.status === 'PENDING' && (
                          <Button
                            size="sm"
                            className="rounded-lg h-8"
                            onClick={() => {
                              setSelectedCompany(company)
                              setDialogAction('verify')
                              setOpenDialog(true)
                            }}
                          >
                            Review
                          </Button>
                        )}
                        {isPlatformAdmin && company.status === 'ACTIVE' && (
                          <Button
                            size="sm"
                            variant="destructive"
                            className="rounded-lg h-8"
                            onClick={() => {
                              setSelectedCompany(company)
                              setDialogAction('suspend')
                              setOpenDialog(true)
                            }}
                          >
                            Suspend
                          </Button>
                        )}
                        {isPlatformAdmin && company.status === 'SUSPENDED' && (
                          <Button
                            size="sm"
                            variant="secondary"
                            className="rounded-lg h-8"
                            onClick={() => {
                              setSelectedCompany(company)
                              setDialogAction('restore')
                              setOpenDialog(true)
                            }}
                          >
                            Restore
                          </Button>
                        )}
                        {(isCompanyAdmin || isPlatformAdmin) && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="rounded-lg h-8 gap-1"
                            onClick={() => openEditCompany(company)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            {company.status === 'REJECTED' ? 'Resubmit' : 'Edit'}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-muted-foreground">
                      No companies found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Verification / Suspend / Restore Dialog (Platform Admin) */}
      {isPlatformAdmin && (
        <Dialog open={openDialog} onOpenChange={(open) => (open ? setOpenDialog(true) : closeDialog())}>
          <DialogContent className={dialogAction === 'verify' ? 'rounded-2xl max-w-2xl' : 'rounded-2xl max-w-lg'}>
            <DialogHeader>
              <DialogTitle>
                {dialogAction === 'verify'
                  ? `Verification Review — ${selectedCompany?.name ?? ''}`
                  : dialogAction === 'suspend'
                    ? `Suspend ${selectedCompany?.name ?? ''}`
                    : `Restore ${selectedCompany?.name ?? ''}`}
              </DialogTitle>
              <DialogDescription>
                {dialogAction === 'verify'
                  ? 'Review details and files, call the contact, then approve or reject. No answer? Keep it Pending.'
                  : dialogAction === 'suspend'
                    ? 'Provide a reason for suspending this company.'
                    : 'Restore this company to active status.'}
              </DialogDescription>
            </DialogHeader>

            {dialogAction === 'verify' && selectedCompany && (
              <div className="space-y-3">
                {selectedCompany.latestReviewDiff ? (() => {
                  const diff = selectedCompany.latestReviewDiff
                  const nameChanged =
                    diff.old.name !== undefined && diff.new.name !== undefined && diff.old.name !== diff.new.name
                  const tinChanged =
                    diff.old.tin !== undefined && diff.new.tin !== undefined && diff.old.tin !== diff.new.tin
                  const licenceChanged =
                    diff.old.tradeLicenceUrl !== undefined &&
                    diff.new.tradeLicenceUrl !== undefined &&
                    diff.old.tradeLicenceUrl !== diff.new.tradeLicenceUrl
                  const docsChanged =
                    diff.old.otherDocumentsUrl !== undefined &&
                    diff.new.otherDocumentsUrl !== undefined &&
                    diff.old.otherDocumentsUrl !== diff.new.otherDocumentsUrl
                  const hasAnyRow = nameChanged || tinChanged || licenceChanged || docsChanged
                  const isResubmit = diff.action === 'COMPANY_RESUBMITTED'

                  return (
                    <div
                      className={`rounded-xl border p-4 space-y-3 ${
                        isResubmit
                          ? 'border-info/30 bg-info/5'
                          : 'border-warning/35 bg-warning/10'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                            <History className={`h-3.5 w-3.5 ${isResubmit ? 'text-info' : 'text-warning'}`} />
                            {isResubmit ? 'Rejected application resubmitted' : 'Re-verification requested — Changes detected'}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {diff.changedBy ? `Updated by ${diff.changedBy} · ` : ''}
                            {new Date(diff.createdAt).toLocaleString()}
                          </p>
                        </div>
                        {diff.changedFields.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {diff.changedFields.map((field) => (
                              <span
                                key={field}
                                className="rounded-full border bg-background px-2 py-0.5 text-xs font-medium capitalize text-foreground"
                              >
                                {field}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {hasAnyRow ? (
                        <div className="rounded-lg border bg-background divide-y text-xs">
                          <div className="grid grid-cols-12 gap-2 px-3 py-1.5 font-semibold text-muted-foreground bg-muted/40">
                            <span className="col-span-3">Field</span>
                            <span className="col-span-4">Previous</span>
                            <span className="col-span-1 text-center" aria-hidden />
                            <span className="col-span-4">Updated</span>
                          </div>

                          {nameChanged && (
                            <div className="grid grid-cols-12 gap-2 px-3 py-2 items-center">
                              <span className="col-span-3 font-medium">Company name</span>
                              <span className="col-span-4 text-muted-foreground line-through break-words">
                                {diff.old.name}
                              </span>
                              <ArrowRight className="col-span-1 h-3.5 w-3.5 text-muted-foreground mx-auto" />
                              <span className="col-span-4 font-semibold text-foreground break-words">
                                {diff.new.name}
                              </span>
                            </div>
                          )}

                          {tinChanged && (
                            <div className="grid grid-cols-12 gap-2 px-3 py-2 items-center">
                              <span className="col-span-3 font-medium">TIN</span>
                              <span className="col-span-4 font-mono text-muted-foreground line-through">
                                {diff.old.tin}
                              </span>
                              <ArrowRight className="col-span-1 h-3.5 w-3.5 text-muted-foreground mx-auto" />
                              <span className="col-span-4 font-mono font-semibold text-foreground">
                                {diff.new.tin}
                              </span>
                            </div>
                          )}

                          {licenceChanged && (
                            <div className="grid grid-cols-12 gap-2 px-3 py-2 items-center">
                              <span className="col-span-3 font-medium">Trade licence</span>
                              <div className="col-span-4">
                                {docUrl(diff.old.tradeLicenceUrl ?? null) ? (
                                  <a
                                    href={docUrl(diff.old.tradeLicenceUrl ?? null)!}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground underline"
                                  >
                                    View previous
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                ) : (
                                  <span className="text-muted-foreground">None</span>
                                )}
                              </div>
                              <ArrowRight className="col-span-1 h-3.5 w-3.5 text-muted-foreground mx-auto" />
                              <div className="col-span-4">
                                {docUrl(diff.new.tradeLicenceUrl ?? null) ? (
                                  <a
                                    href={docUrl(diff.new.tradeLicenceUrl ?? null)!}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                                  >
                                    View updated
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                ) : (
                                  <span className="text-muted-foreground">Removed</span>
                                )}
                              </div>
                            </div>
                          )}

                          {docsChanged && (
                            <div className="grid grid-cols-12 gap-2 px-3 py-2 items-center">
                              <span className="col-span-3 font-medium">Cert / Docs</span>
                              <div className="col-span-4">
                                {docUrl(diff.old.otherDocumentsUrl ?? null) ? (
                                  <a
                                    href={docUrl(diff.old.otherDocumentsUrl ?? null)!}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground underline"
                                  >
                                    View previous
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                ) : (
                                  <span className="text-muted-foreground">None</span>
                                )}
                              </div>
                              <ArrowRight className="col-span-1 h-3.5 w-3.5 text-muted-foreground mx-auto" />
                              <div className="col-span-4">
                                {docUrl(diff.new.otherDocumentsUrl ?? null) ? (
                                  <a
                                    href={docUrl(diff.new.otherDocumentsUrl ?? null)!}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                                  >
                                    View updated
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                ) : (
                                  <span className="text-muted-foreground">Removed</span>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          No detailed field diff recorded for this submission.
                        </p>
                      )}
                    </div>
                  )
                })() : (
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/50 px-2.5 py-1 text-xs font-medium text-muted-foreground">
                    New registration — initial verification review
                  </div>
                )}

                <div className="rounded-xl border bg-muted/40 p-4 space-y-2.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{selectedCompany.name}</span>
                    <span className="font-mono text-xs bg-background border px-2 py-0.5 rounded">
                      TIN {selectedCompany.tin}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {selectedCompany.city} • {selectedCompany.address}
                  </p>
                  <div className="flex items-center gap-2 text-xs font-medium">
                    <Phone className="h-3.5 w-3.5 text-primary" />
                    <span>
                      Call: {selectedCompany.contactName} —{' '}
                      <a href={`tel:${selectedCompany.phone}`} className="text-primary underline">
                        {selectedCompany.phone}
                      </a>
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {docUrl(selectedCompany.tradeLicenceUrl) && (
                      <a
                        href={docUrl(selectedCompany.tradeLicenceUrl)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border bg-background px-2.5 py-1.5 text-xs font-medium hover:bg-accent"
                      >
                        <FileText className="h-3.5 w-3.5 text-primary" />
                        View Current Trade Licence
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {docUrl(selectedCompany.otherDocumentsUrl) && (
                      <a
                        href={docUrl(selectedCompany.otherDocumentsUrl)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border bg-background px-2.5 py-1.5 text-xs font-medium hover:bg-accent"
                      >
                        <FileText className="h-3.5 w-3.5 text-primary" />
                        Current Cert / Other Documents
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-4">
              {dialogAction === 'verify' && (
                <div className="space-y-1.5">
                  <Label>Trade licence expiry date (required to approve — valid through end of day)</Label>
                  <Input
                    type="date"
                    min={nowMs > 0 ? new Date(nowMs).toISOString().slice(0, 10) : undefined}
                    value={tradeLicenceExpiry}
                    onChange={(e) => setTradeLicenceExpiry(e.target.value)}
                    className="rounded-xl"
                  />
                  {tradeLicenceExpiry && nowMs > 0 && new Date(`${tradeLicenceExpiry}T23:59:59+03:00`).getTime() <= nowMs && (
                    <p className="text-xs font-medium text-destructive">
                      Choose a future expiry date so the company can participate in RFQs.
                    </p>
                  )}
                </div>
              )}
              <div className="space-y-1.5">
                <Label>
                  Reason {dialogAction === 'verify' ? '(10–500 chars required to reject)' : '(required)'}
                </Label>
                <Input
                  value={verificationReason}
                  onChange={(e) => setVerificationReason(e.target.value)}
                  placeholder="Enter reason..."
                  className="rounded-xl"
                />
              </div>
            </div>

            <DialogFooter>
              <Button onClick={closeDialog} variant="outline" className="rounded-xl">
                Keep Pending / Cancel
              </Button>
              {dialogAction === 'verify' && selectedCompany ? (
                <>
                  <Button
                    onClick={() => handleVerify(selectedCompany, 'REJECTED')}
                    variant="destructive"
                    className="rounded-xl"
                    disabled={verificationReason.trim().length < 10}
                  >
                    Reject
                  </Button>
                  <Button
                    onClick={() => handleVerify(selectedCompany, 'APPROVED')}
                    className="rounded-xl"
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
                  className="rounded-xl"
                  disabled={!verificationReason.trim()}
                >
                  {dialogAction === 'suspend' ? 'Suspend' : 'Restore'}
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Company Edit / Resubmit Dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="rounded-2xl max-w-lg">
          {(() => {
            const requiresApprovalOnSave =
              selectedCompany?.status === 'ACTIVE' &&
              (editForm.name !== selectedCompany.name ||
                editForm.tin !== selectedCompany.tin ||
                editForm.tradeLicenceUrl !== (selectedCompany.tradeLicenceUrl || '') ||
                editForm.otherDocumentsUrl !== (selectedCompany.otherDocumentsUrl || ''))
            const newLicenceStaged =
              Boolean(editForm.tradeLicenceUrl) &&
              editForm.tradeLicenceUrl !== (selectedCompany?.tradeLicenceUrl || '')
            const newDocsStaged =
              Boolean(editForm.otherDocumentsUrl) &&
              editForm.otherDocumentsUrl !== (selectedCompany?.otherDocumentsUrl || '')
            return (
              <>
          <DialogHeader>
            <DialogTitle>
              {selectedCompany?.status === 'REJECTED' ? 'Resubmit Company Application' : 'Edit Company Details'}
            </DialogTitle>
            <DialogDescription>
              {selectedCompany?.status === 'REJECTED'
                ? `Rejection reason: ${selectedCompany.verificationReason || 'Please review and resubmit.'}`
                : 'Changing company name, TIN, trade licence, or certification / other documents moves the company back to Pending for admin re-verification.'}
            </DialogDescription>
          </DialogHeader>

          {selectedCompany?.status === 'ACTIVE' && (
            <div className="rounded-xl border border-warning/35 bg-warning/10 p-3 flex items-start gap-2 text-xs text-foreground">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-warning" />
              <span>
                Changing Name, TIN, Trade Licence, or Certification / Other Documents requires a new admin verification review.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Company name</Label>
              <Input
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label>TIN (digits only)</Label>
              <Input
                value={editForm.tin}
                onChange={(e) => setEditForm({ ...editForm, tin: e.target.value.replace(/\D/g, '') })}
                className="rounded-xl font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label>City</Label>
              <Input
                value={editForm.city}
                onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Address</Label>
              <Input
                value={editForm.address}
                onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Contact name</Label>
              <Input
                value={editForm.contactName}
                onChange={(e) => setEditForm({ ...editForm, contactName: e.target.value })}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Phone</Label>
              <Input
                value={editForm.phone}
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-2 sm:col-span-2 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label>Trade licence</Label>
                {selectedCompany?.tradeLicenceExpiry && (
                  <span className="text-xs text-muted-foreground">
                    Expires: {new Date(selectedCompany.tradeLicenceExpiry).toLocaleDateString()}
                  </span>
                )}
              </div>
              {docUrl(selectedCompany?.tradeLicenceUrl ?? null) && (
                <div className="flex items-center justify-between gap-2 rounded-xl border bg-muted/40 px-3 py-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <FileText className="h-3.5 w-3.5 text-primary" />
                    Current submitted trade licence
                  </span>
                  <a
                    href={docUrl(selectedCompany?.tradeLicenceUrl ?? null)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                  >
                    View file
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}
              {newLicenceStaged && (
                <p className="text-xs font-medium text-warning">
                  New trade licence uploaded — save changes to submit for admin approval.
                </p>
              )}
              <FileUpload
                key={`licence-${selectedCompany?.id ?? 'none'}`}
                accept=".pdf,.jpg,.jpeg,.png"
                maxSizeMB={5}
                imageOnly={false}
                folder="licences"
                onUpload={(r) => setEditForm((prev) => ({ ...prev, tradeLicenceUrl: r.url }))}
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Certification / other documents (optional)</Label>
              {docUrl(selectedCompany?.otherDocumentsUrl ?? null) && (
                <div className="flex items-center justify-between gap-2 rounded-xl border bg-muted/40 px-3 py-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <FileText className="h-3.5 w-3.5 text-primary" />
                    Current submitted document
                  </span>
                  <a
                    href={docUrl(selectedCompany?.otherDocumentsUrl ?? null)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                  >
                    View file
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}
              {newDocsStaged && (
                <p className="text-xs font-medium text-warning">
                  New document uploaded — save changes to submit for admin approval.
                </p>
              )}
              <FileUpload
                key={`docs-${selectedCompany?.id ?? 'none'}`}
                accept=".pdf,.jpg,.jpeg,.png"
                maxSizeMB={5}
                imageOnly={false}
                folder="documents"
                onUpload={(r) => setEditForm((prev) => ({ ...prev, otherDocumentsUrl: r.url }))}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)} className="rounded-xl">
              Cancel
            </Button>
            <Button
              onClick={() => handleSaveCompany(selectedCompany?.status === 'REJECTED')}
              className="rounded-xl"
            >
              {selectedCompany?.status === 'REJECTED'
                ? 'Save & Resubmit'
                : requiresApprovalOnSave
                  ? 'Save & Submit for Approval'
                  : 'Save Changes'}
            </Button>
          </DialogFooter>
              </>
            )
          })()}
        </DialogContent>
      </Dialog>
    </div>
  )
}
