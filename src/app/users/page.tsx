"use client"

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
  DialogTrigger,
} from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Plus, Search, RefreshCw, MoreHorizontal, X, Mail, Phone, ShieldAlert } from 'lucide-react'
import { FileUpload } from '@/components/upload/file-upload'

interface User {
  id: string
  fullName: string
  email: string
  phone: string | null
  role: string
  permissions: string[]
  signaturesNeeded: number | null
  signatureImageUrl: string | null
  telegramLinked: boolean
  status: string
  createdAt: string
}

const PERMISSION_OPTIONS = [
  { value: 'PURCHASER', label: 'Purchaser' },
  { value: 'SIGNER', label: 'Signer' },
  { value: 'SELECTOR', label: 'Selector' },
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
  const { user } = useSession()
  const { toast } = useToast()
  const [users, setUsers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [openDialog, setOpenDialog] = useState(false)
  const [dialogMode, setDialogMode] = useState<'create' | 'edit'>('create')
  const [selectedUser, setSelectedUser] = useState<User | null>(null)
  const [signatureImageUrl, setSignatureImageUrl] = useState('')

  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    role: 'PURCHASER',
    permissions: [] as string[],
    signaturesNeeded: 1,
  })

  useEffect(() => {
    fetchUsers()
  }, [])

  const fetchUsers = async () => {
    try {
      const res = await fetch('/api/users')
      if (res.ok) {
        const data = await res.json()
        setUsers(data)
      }
    } catch {
      toast({ title: 'Error', description: 'Failed to load users' })
    } finally {
      setLoading(false)
    }
  }

  const handleCreate = async () => {
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          signatureImageUrl: signatureImageUrl || undefined,
        }),
      })

      if (res.ok) {
        toast({ title: 'Success', description: 'User invited successfully' })
        setOpenDialog(false)
        setFormData({ fullName: '', email: '', phone: '', role: 'PURCHASER', permissions: [], signaturesNeeded: 1 })
        setSignatureImageUrl('')
        fetchUsers()
      } else {
        const err = await res.json()
        toast({ title: 'Error', description: err.error || 'Failed to create user' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong' })
    }
  }

  const handleDeactivate = async (id: string) => {
    if (!confirm('Are you sure you want to deactivate this user?')) return
    try {
      const res = await fetch(`/api/users?action=deactivate&id=${id}`, {
        method: 'DELETE',
      })
      if (res.ok) {
        toast({ title: 'Success', description: 'User deactivated' })
        fetchUsers()
      } else {
        const err = await res.json()
        toast({ title: 'Error', description: err.error || 'Failed to deactivate' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong' })
    }
  }

  const handleReactivate = async (id: string) => {
    try {
      const res = await fetch(`/api/users?action=reactivate&id=${id}`, {
        method: 'PATCH',
      })
      if (res.ok) {
        toast({ title: 'Success', description: 'User reactivated' })
        fetchUsers()
      } else {
        const err = await res.json()
        toast({ title: 'Error', description: err.error || 'Failed to reactivate' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong' })
    }
  }

  const statusColor = (status: string) => {
    switch (status) {
      case 'ACTIVE': return 'bg-green-100 text-green-700'
      case 'INVITED': return 'bg-blue-100 text-blue-700'
      case 'DEACTIVATED': return 'bg-gray-100 text-gray-700'
      default: return 'bg-gray-100 text-gray-700'
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Users</h1>
          <p className="text-muted-foreground">
            Manage team members and permissions
          </p>
        </div>
        <Button onClick={() => { setDialogMode('create'); setOpenDialog(true) }}>
          <Plus className="h-4 w-4 mr-2" />
          Invite User
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Team Members</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted">
                  <th className="text-left p-3 font-medium">Name</th>
                  <th className="text-left p-3 font-medium">Email</th>
                  <th className="text-left p-3 font-medium">Phone</th>
                  <th className="text-left p-3 font-medium">Role</th>
                  <th className="text-left p-3 font-medium">Permissions</th>
                  <th className="text-left p-3 font-medium">Telegram</th>
                  <th className="text-left p-3 font-medium">Status</th>
                  <th className="text-right p-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b hover:bg-muted/50">
                    <td className="p-3">{u.fullName}</td>
                    <td className="p-3">{u.email}</td>
                    <td className="p-3">{u.phone || '—'}</td>
                    <td className="p-3">
                      <span className={`px-2 py-1 rounded text-xs font-medium ${u.role === 'COMPANY_ADMIN' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'}`}>
                        {u.role}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-1">
                        {u.permissions.map((p) => (
                          <span key={p} className="px-2 py-0.5 rounded text-xs border border-input bg-background">
                            {p}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="p-3">
                      <span className={`flex items-center gap-1 ${u.telegramLinked ? 'text-green-600' : 'text-muted-foreground'}`}>
                        {u.telegramLinked ? '✓' : '○'} {u.telegramLinked ? 'Linked' : 'Not linked'}
                      </span>
                    </td>
                    <td className="p-3">
                      <span className={`px-2 py-1 rounded text-xs font-medium ${statusColor(u.status)}`}>
                        {u.status}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      <div className="flex items-center gap-2">
                        {u.status === 'ACTIVE' ? (
                          <Button size="sm" variant="destructive" onClick={() => handleDeactivate(u.id)}>
                            Deactivate
                          </Button>
                        ) : (
                          <Button size="sm" variant="secondary" onClick={() => handleReactivate(u.id)}>
                            Reactivate
                          </Button>
                        )}
                        <Button size="sm" variant="outline" onClick={() => {}}>
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
                {users.length === 0 && (
                  <tr>
                    <td colSpan={8} className="p-6 text-center text-muted-foreground">
                      No users found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={openDialog} onOpenChange={setOpenDialog}>
        <DialogTrigger asChild>
          <Button variant="secondary">Open</Button>
        </DialogTrigger>
        <DialogContent className="w-[500px]">
          <DialogHeader>
            <DialogTitle>
              {dialogMode === 'create' ? 'Invite New User' : 'Edit User'}
            </DialogTitle>
            <DialogDescription>
              {dialogMode === 'create'
                ? 'Invite a new team member to your company.'
                : 'Update user details and permissions.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Full name*</Label>
              <Input
                value={formData.fullName}
                onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                placeholder="John Doe"
              />
            </div>
            <div className="space-y-2">
              <Label>Email*</Label>
              <Input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                placeholder="john@company.com"
              />
            </div>
            <div className="space-y-2">
              <Label>Phone</Label>
              <Input
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                placeholder="+251 911 000 000"
              />
            </div>
            <div className="space-y-2">
              <Label>Role</Label>
              <Select
                value={formData.role}
                onValueChange={(val) => setFormData({ ...formData, role: val as string })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select role" />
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
            <div className="space-y-2">
              <Label>Permissions*</Label>
              <div className="grid grid-cols-2 gap-2">
                {PERMISSION_OPTIONS.map((p) => (
                  <button
                    key={p.value}
                    onClick={() => {
                      const isSelected = formData.permissions.includes(p.value)
                      setFormData({
                        ...formData,
                        permissions: isSelected
                          ? formData.permissions.filter((x) => x !== p.value)
                          : [...formData.permissions, p.value],
                      })
                    }}
                    className={`flex items-center justify-between p-2 rounded border text-sm transition-colors ${
                      formData.permissions.includes(p.value)
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-background text-muted-foreground border-input hover:bg-muted'
                    }`}
                  >
                    <span>{p.label}</span>
                    {formData.permissions.includes(p.value) && (
                      <span className="text-xs">✓</span>
                    )}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Label>Signatures needed</Label>
              <Input
                type="number"
                min={1}
                value={formData.signaturesNeeded || 1}
                onChange={(e) =>
                  setFormData({ ...formData, signaturesNeeded: parseInt(e.target.value) || 1 })
                }
              />
              <p className="text-xs text-muted-foreground">
                Number of signatures required to approve documents
              </p>
            </div>
            <div className="space-y-2">
              <Label>Signature image</Label>
              <FileUpload
                accept=".png,.jpg,.jpeg"
                maxSizeMB={2}
                imageOnly={true}
                onUpload={(result) => setSignatureImageUrl(result.url)}
              />
              <p className="text-xs text-muted-foreground">
                PNG or JPG, max 2 MB. Needed before first RFQ.
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button onClick={() => setOpenDialog(false)} variant="outline">
              Cancel
            </Button>
            <Button onClick={handleCreate} disabled={!formData.email || !formData.fullName}>
              {dialogMode === 'create' ? 'Send Invite' : 'Save Changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
