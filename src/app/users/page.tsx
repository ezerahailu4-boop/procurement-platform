"use client"

import { useState, useEffect, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { FileUpload } from '@/components/upload/file-upload'
import { Plus, Copy, Send, Pencil, RefreshCw, CheckCircle2, Stamp } from 'lucide-react'

interface UserRow {
  id: string
  fullName: string
  email: string
  phone: string | null
  role: string
  permissions: string[]
  signaturesNeeded: number | null
  hasSignature?: boolean
  telegramLinked: boolean
  status: string
  inviteExpires: string | null
  createdAt: string
}

const PURCHASER_DEFAULTS = [
  'ATTACH_PAYMENT',
  'CONFIRM_RECEIPT',
  'CANCEL_ORDER',
  'REVIEW_SUPPLIER',
]

const PERMISSION_OPTIONS = [
  { value: 'PURCHASER', label: 'Purchaser' },
  { value: 'SIGNER', label: 'Signer' },
  { value: 'SELECTOR', label: 'Selector' },
  { value: 'COMPANY_ADMIN', label: 'Company Admin' },
  { value: 'ATTACH_PAYMENT', label: 'Attach Payment' },
  { value: 'CONFIRM_RECEIPT', label: 'Confirm Receipt' },
  { value: 'CANCEL_ORDER', label: 'Cancel Order' },
  { value: 'REVIEW_SUPPLIER', label: 'Review Supplier' },
]

const ROLE_OPTIONS = [
  { value: 'PURCHASER', label: 'Purchaser' },
  { value: 'SIGNER', label: 'Signer' },
  { value: 'SELECTOR', label: 'Selector' },
]

export default function UsersPage() {
  const { user: sessionUser } = useSession()
  const { toast } = useToast()

  const [users, setUsers] = useState<UserRow[]>([])
  const [signingRule, setSigningRule] = useState(1)
  const [hasStamp, setHasStamp] = useState(false)
  const [stampUrl, setStampUrl] = useState('')
  const [savingRules, setSavingRules] = useState(false)

  const [openDialog, setOpenDialog] = useState(false)
  const [dialogMode, setDialogMode] = useState<'create' | 'edit'>('create')
  const [selectedUser, setSelectedUser] = useState<UserRow | null>(null)
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    role: 'PURCHASER',
    permissions: ['PURCHASER', ...PURCHASER_DEFAULTS],
    signaturesNeeded: 1,
  })

  const [codeModal, setCodeModal] = useState<{
    title: string
    telegramCode?: string
    inviteUrl?: string
  } | null>(null)

  const fetchAll = useCallback(async () => {
    try {
      const [usersRes, meRes] = await Promise.all([
        fetch('/api/users'),
        fetch('/api/auth/me'),
      ])
      if (usersRes.ok) setUsers(await usersRes.json())
      if (meRes.ok) {
        const me = await meRes.json()
        if (me.company) {
          setSigningRule(me.company.signingRule || 1)
          setHasStamp(Boolean(me.company.hasStamp))
        }
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    }
  }, [toast])

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void fetchAll()
    })
    return () => cancelAnimationFrame(id)
  }, [fetchAll])

  const openCreateDialog = () => {
    setDialogMode('create')
    setSelectedUser(null)
    setFormData({
      fullName: '',
      email: '',
      phone: '',
      role: 'PURCHASER',
      permissions: ['PURCHASER', ...PURCHASER_DEFAULTS],
      signaturesNeeded: 1,
    })
    setOpenDialog(true)
  }

  const openEditDialog = (u: UserRow) => {
    setDialogMode('edit')
    setSelectedUser(u)
    setFormData({
      fullName: u.fullName,
      email: u.email,
      phone: u.phone || '',
      role: u.role === 'COMPANY_ADMIN' ? 'PURCHASER' : u.role,
      permissions: u.permissions,
      signaturesNeeded: u.signaturesNeeded || 1,
    })
    setOpenDialog(true)
  }

  const handleRoleChange = (role: string) => {
    const nextPerms = new Set(formData.permissions)
    nextPerms.add(role)
    if (role === 'PURCHASER') {
      PURCHASER_DEFAULTS.forEach((p) => nextPerms.add(p))
    }
    setFormData({ ...formData, role, permissions: Array.from(nextPerms) })
  }

  const togglePermission = (perm: string) => {
    const isSelected = formData.permissions.includes(perm)
    const next = new Set(
      isSelected
        ? formData.permissions.filter((x) => x !== perm)
        : [...formData.permissions, perm]
    )
    if (!isSelected && perm === 'PURCHASER') {
      PURCHASER_DEFAULTS.forEach((p) => next.add(p))
    }
    setFormData({ ...formData, permissions: Array.from(next) })
  }

  const handleSaveUser = async () => {
    try {
      if (dialogMode === 'create') {
        const res = await fetch('/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(formData),
        })
        const data = await res.json()
        if (res.ok) {
          toast({ title: 'User invited', description: data.message })
          setOpenDialog(false)
          setCodeModal({
            title: `Invite created for ${formData.fullName}`,
            telegramCode: data.telegramCode,
            inviteUrl: data.inviteUrl,
          })
          fetchAll()
        } else {
          toast({ title: 'Error', description: data.error || 'Failed to create user' })
        }
      } else if (selectedUser) {
        const res = await fetch(`/api/users?id=${selectedUser.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName: formData.fullName,
            role: selectedUser.role === 'COMPANY_ADMIN' ? 'COMPANY_ADMIN' : formData.role,
            permissions: formData.permissions,
            signaturesNeeded: formData.signaturesNeeded,
          }),
        })
        const data = await res.json()
        if (res.ok) {
          toast({ title: 'Saved', description: 'User updated' })
          setOpenDialog(false)
          fetchAll()
        } else {
          toast({ title: 'Error', description: data.error || 'Failed to update user' })
        }
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    }
  }

  const handleResendInvite = async (u: UserRow) => {
    try {
      const res = await fetch(`/api/users?action=resend-invite&id=${u.id}`, { method: 'PATCH' })
      const data = await res.json()
      if (res.ok) {
        toast({ title: 'Invite resent', description: data.message })
        setCodeModal({
          title: `Fresh invite link for ${u.fullName}`,
          inviteUrl: data.inviteUrl,
        })
      } else {
        toast({ title: 'Error', description: data.error || 'Failed to resend invite' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    }
  }

  const handleRegenerateCode = async (u: UserRow) => {
    try {
      const res = await fetch('/api/telegram', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: u.id }),
      })
      const data = await res.json()
      if (res.ok) {
        toast({ title: 'New Telegram code', description: data.message })
        setCodeModal({
          title: `New Telegram code for ${u.fullName}`,
          telegramCode: data.telegramCode,
        })
        fetchAll()
      } else {
        toast({ title: 'Error', description: data.error || 'Failed to generate code' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    }
  }

  const handleToggleStatus = async (u: UserRow) => {
    const isDeactivating = u.status === 'ACTIVE'
    if (isDeactivating && !confirm(`Deactivate ${u.fullName}? They will lose web and Telegram access immediately.`)) {
      return
    }
    try {
      const action = isDeactivating ? 'deactivate' : 'reactivate'
      const res = await fetch(`/api/users?action=${action}&id=${u.id}`, { method: 'PATCH' })
      const data = await res.json()
      if (res.ok) {
        toast({ title: 'Success', description: data.message })
        fetchAll()
      } else {
        toast({ title: 'Error', description: data.error || 'Action failed' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    }
  }

  const handleSaveRules = async () => {
    setSavingRules(true)
    try {
      const res = await fetch('/api/companies', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          signingRule,
          stampImageUrl: stampUrl || undefined,
        }),
      })
      const data = await res.json()
      if (res.ok) {
        toast({ title: 'Saved', description: 'Company signing rule & stamp updated.' })
        if (stampUrl) setHasStamp(true)
        setStampUrl('')
      } else {
        toast({ title: 'Error', description: data.error || 'Failed to save rules' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    } finally {
      setSavingRules(false)
    }
  }

  const statusColor = (status: string) => {
    switch (status) {
      case 'ACTIVE': return 'bg-success/12 text-success border border-success/25'
      case 'INVITED': return 'bg-info/12 text-info border border-info/25'
      case 'DEACTIVATED': return 'bg-muted text-muted-foreground border border-border'
      default: return 'bg-muted text-muted-foreground border border-border'
    }
  }

  const isAdmin = sessionUser?.role === 'COMPANY_ADMIN' || sessionUser?.role === 'PLATFORM_ADMIN'
  const signerCount = Math.max(
    1,
    users.filter((u) => u.status === 'ACTIVE' && (u.role === 'SIGNER' || u.permissions.includes('SIGNER'))).length
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Users &amp; Rules</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Invite team members, assign permissions, manage Telegram codes, signing rules &amp; company stamp.
          </p>
        </div>
        {isAdmin && (
          <Button onClick={openCreateDialog} className="rounded-xl">
            <Plus className="h-4 w-4 mr-2" />
            Invite User
          </Button>
        )}
      </div>

      {/* Company Signing Rule & Stamp Card */}
      {isAdmin && (
        <Card className="rounded-2xl shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Stamp className="h-5 w-5 text-primary" />
              Company Signing Rule &amp; Stamp
            </CardTitle>
            <CardDescription>
              Signatures needed (1 to number of active signers: {signerCount}). Stamp is stored privately (PNG or JPG, max 2 MB).
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <Label htmlFor="signingRule">Signatures needed*</Label>
              <Input
                id="signingRule"
                type="number"
                min={1}
                max={signerCount}
                value={signingRule}
                onChange={(e) => setSigningRule(Math.max(1, parseInt(e.target.value, 10) || 1))}
                className="rounded-xl max-w-[160px]"
              />
              <Button onClick={handleSaveRules} disabled={savingRules} className="rounded-xl mt-2">
                {savingRules ? 'Saving...' : 'Save Rule & Stamp'}
              </Button>
            </div>
            <div className="space-y-2">
              <Label>Company stamp (PNG or JPG, max 2 MB)</Label>
              <FileUpload
                accept=".png,.jpg,.jpeg"
                maxSizeMB={2}
                imageOnly
                folder="stamps"
                onUpload={(r) => setStampUrl(r.url)}
              />
              {(hasStamp || stampUrl) && (
                <p className="text-xs text-success inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {stampUrl ? 'New stamp ready to save' : 'Company stamp uploaded (private)'}
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Users Table */}
      <Card className="rounded-2xl shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg">Team Members</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/60">
                  <th className="text-left p-3.5 font-medium">Member</th>
                  <th className="text-left p-3.5 font-medium">Role</th>
                  <th className="text-left p-3.5 font-medium">Permissions</th>
                  <th className="text-left p-3.5 font-medium">Telegram</th>
                  <th className="text-left p-3.5 font-medium">Status</th>
                  {isAdmin && <th className="text-right p-3.5 font-medium">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b last:border-0 hover:bg-muted/40">
                    <td className="p-3.5">
                      <div className="font-semibold">{u.fullName}</div>
                      <div className="text-xs text-muted-foreground">{u.email}</div>
                    </td>
                    <td className="p-3.5">
                      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-primary/10 text-primary">
                        {u.role}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {u.permissions.map((p) => (
                          <span key={p} className="px-1.5 py-0.5 rounded text-xs border bg-background">
                            {p}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="p-3.5">
                      <span className={`text-xs font-medium ${u.telegramLinked ? 'text-success' : 'text-muted-foreground'}`}>
                        {u.telegramLinked ? 'Linked' : 'Not linked'}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${statusColor(u.status)}`}>
                        {u.status}
                      </span>
                    </td>
                    {isAdmin && (
                      <td className="p-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          <Button size="sm" variant="ghost" className="h-8 w-8 p-0" aria-label="Edit user" onClick={() => openEditDialog(u)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          {u.status === 'INVITED' && (
                            <Button size="sm" variant="outline" className="h-8 rounded-lg text-xs gap-1" onClick={() => handleResendInvite(u)}>
                              <RefreshCw className="h-3 w-3" />
                              Resend
                            </Button>
                          )}
                          <Button size="sm" variant="outline" className="h-8 rounded-lg text-xs gap-1" onClick={() => handleRegenerateCode(u)}>
                            <Send className="h-3 w-3" />
                            TG Code
                          </Button>
                          {u.status !== 'INVITED' && (
                            <Button
                              size="sm"
                              variant={u.status === 'ACTIVE' ? 'destructive' : 'secondary'}
                              className="h-8 rounded-lg text-xs"
                              onClick={() => handleToggleStatus(u)}
                            >
                              {u.status === 'ACTIVE' ? 'Deactivate' : 'Reactivate'}
                            </Button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {users.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-muted-foreground">
                      No users found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Invite / Edit User Dialog */}
      <Dialog open={openDialog} onOpenChange={setOpenDialog}>
        <DialogContent className="rounded-2xl max-w-lg">
          <DialogHeader>
            <DialogTitle>{dialogMode === 'create' ? 'Invite New User' : 'Edit User'}</DialogTitle>
            <DialogDescription>
              {dialogMode === 'create'
                ? 'Creating a user generates a 72-hour invite link and a one-time Telegram code. Selecting Purchaser automatically enables its 4 default permissions.'
                : 'Update team member details and permissions.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Full name*</Label>
                <Input
                  value={formData.fullName}
                  onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                  className="rounded-xl"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Email*</Label>
                <Input
                  type="email"
                  disabled={dialogMode === 'edit'}
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="rounded-xl"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Primary role</Label>
                <Select value={formData.role} onValueChange={handleRoleChange}>
                  <SelectTrigger className="rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLE_OPTIONS.map((r) => (
                      <SelectItem key={r.value} value={r.value}>
                        {r.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Signatures needed</Label>
                <Input
                  type="number"
                  min={1}
                  value={formData.signaturesNeeded}
                  onChange={(e) =>
                    setFormData({ ...formData, signaturesNeeded: Math.max(1, parseInt(e.target.value, 10) || 1) })
                  }
                  className="rounded-xl"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Permissions*</Label>
              <div className="grid grid-cols-2 gap-2">
                {PERMISSION_OPTIONS.map((p) => {
                  const selected = formData.permissions.includes(p.value)
                  return (
                    <button
                      type="button"
                      key={p.value}
                      onClick={() => togglePermission(p.value)}
                      className={`flex items-center justify-between px-3 py-2 rounded-xl border text-xs font-medium transition-colors ${
                        selected
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-background text-muted-foreground border-input hover:bg-muted'
                      }`}
                    >
                      <span>{p.label}</span>
                      {selected && <span>✓</span>}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenDialog(false)} className="rounded-xl">
              Cancel
            </Button>
            <Button
              onClick={handleSaveUser}
              className="rounded-xl"
              disabled={!formData.fullName.trim() || !formData.email.trim() || formData.permissions.length === 0}
            >
              {dialogMode === 'create' ? 'Send Invite' : 'Save Changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Telegram Code & Invite Link Modal */}
      <Dialog open={!!codeModal} onOpenChange={(open) => !open && setCodeModal(null)}>
        <DialogContent className="rounded-2xl max-w-md">
          <DialogHeader>
            <DialogTitle>{codeModal?.title}</DialogTitle>
            <DialogDescription>
              Share these securely with the team member. The invite link expires in 72 hours; the Telegram code works once and does not expire until used.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {codeModal?.inviteUrl && (
              <div className="space-y-1.5">
                <Label>Invite link</Label>
                <div className="flex gap-2">
                  <Input value={codeModal.inviteUrl} readOnly className="font-mono text-xs rounded-xl" />
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-xl"
                    onClick={async () => {
                      await navigator.clipboard.writeText(codeModal.inviteUrl!)
                      toast({ title: 'Copied', description: 'Invite link copied.' })
                    }}
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
            {codeModal?.telegramCode && (
              <div className="space-y-1.5">
                <Label>One-time Telegram code</Label>
                <div className="flex gap-2">
                  <Input value={codeModal.telegramCode} readOnly className="font-mono text-xs rounded-xl" />
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-xl"
                    onClick={async () => {
                      await navigator.clipboard.writeText(codeModal.telegramCode!)
                      toast({ title: 'Copied', description: 'Telegram code copied.' })
                    }}
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button onClick={() => setCodeModal(null)} className="rounded-xl">Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
