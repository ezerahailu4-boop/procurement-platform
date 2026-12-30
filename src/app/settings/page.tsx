"use client"

import { useEffect, useState } from 'react'
import { Link } from '@/components/ui/link'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useSession } from '@/hooks/use-session'
import { useToast } from '@/components/ui/toaster'
import { FileUpload } from '@/components/upload/file-upload'
import { PinOtpInput } from '@/components/ui/pin-otp-input'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Phone,
  PhoneIcon,
  ShieldAlert,
  RefreshCw,
  User,
  Building2,
  CheckCircle2,
} from 'lucide-react'

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
})

const changePinSchema = z.object({
  currentPin: z.string().length(6, 'Current PIN must be 6 digits').regex(/^\d{6}$/, 'PIN must be 6 digits'),
  newPin: z.string().length(6, 'New PIN must be 6 digits').regex(/^\d{6}$/, 'PIN must be 6 digits'),
})

export default function SettingsPage() {
  const { user, logout } = useSession()
  const { toast } = useToast()
  const [activeTab, setActiveTab] = useState('profile')
  const [isLoading, setIsLoading] = useState(false)
  const [pinResetPassword, setPinResetPassword] = useState('')
  const [pinResetToken, setPinResetToken] = useState('')
  const [pinResetCode, setPinResetCode] = useState('')
  const [pinResetNewPin, setPinResetNewPin] = useState('')
  const [vatRate, setVatRate] = useState('15')
  const [vatSaving, setVatSaving] = useState(false)

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const params = new URLSearchParams(window.location.search)
      const tokenFromUrl = params.get('pinResetToken')
      if (tokenFromUrl) {
        setPinResetToken(tokenFromUrl)
        setActiveTab('security')
        toast({
          title: 'PIN reset link loaded',
          description: 'Enter your new 6-digit PIN below and click Confirm New PIN.',
        })
      }
    })
    return () => cancelAnimationFrame(id)
  }, [toast])

  useEffect(() => {
    if (!user) return
    fetch('/api/settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.vatRate === 'number') setVatRate(String(d.vatRate))
      })
      .catch(() => {})
  }, [user])

  const handleSaveVatRate = async () => {
    setVatSaving(true)
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vatRate: Number(vatRate) }),
      })
      const data = await res.json()
      if (res.ok) {
        toast({ title: 'VAT rate updated', description: data.message })
        setVatRate(String(data.vatRate))
      } else {
        toast({ title: 'Error', description: data.error || 'Could not update VAT rate.' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    } finally {
      setVatSaving(false)
    }
  }

  const handlePinResetRequest = async () => {
    if (!pinResetPassword) return
    setIsLoading(true)
    try {
      const res = await fetch('/api/auth/pin-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: pinResetPassword }),
      })
      const data = await res.json()
      if (res.ok) {
        toast({ title: 'PIN Reset', description: data.message })
        setPinResetPassword('')
      } else {
        toast({ title: 'Error', description: data.error || 'Failed to request PIN reset' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    } finally {
      setIsLoading(false)
    }
  }

  const handlePinResetConfirm = async () => {
    if ((!pinResetToken && !/^\d{6}$/.test(pinResetCode)) || !/^\d{6}$/.test(pinResetNewPin)) return
    setIsLoading(true)
    try {
      const payload = pinResetCode.length === 6
        ? { code: pinResetCode, newPin: pinResetNewPin }
        : { token: pinResetToken, newPin: pinResetNewPin }
      const res = await fetch('/api/auth/pin-reset', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (res.ok) {
        toast({ title: 'Success', description: 'PIN reset successfully' })
        setPinResetToken('')
        setPinResetCode('')
        setPinResetNewPin('')
      } else {
        toast({ title: 'Error', description: data.error || 'Invalid or expired PIN reset code/token' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    } finally {
      setIsLoading(false)
    }
  }

  const passwordForm = useForm<z.infer<typeof changePasswordSchema>>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '' },
  })

  const pinForm = useForm<z.infer<typeof changePinSchema>>({
    resolver: zodResolver(changePinSchema),
    defaultValues: { currentPin: '', newPin: '' },
  })

  const handlePasswordChange = async (data: z.infer<typeof changePasswordSchema>) => {
    setIsLoading(true)
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      if (res.ok) {
        toast({ title: 'Success', description: 'Password changed successfully' })
        passwordForm.reset()
      } else {
        const err = await res.json()
        toast({ title: 'Error', description: err.error || 'Failed to change password' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong' })
    } finally {
      setIsLoading(false)
    }
  }

  const handlePinChange = async (data: z.infer<typeof changePinSchema>) => {
    setIsLoading(true)
    try {
      const res = await fetch('/api/auth/change-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      if (res.ok) {
        toast({ title: 'Success', description: 'PIN changed successfully' })
        pinForm.reset()
      } else {
        const err = await res.json()
        toast({ title: 'Error', description: err.error || 'Failed to change PIN' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong' })
    } finally {
      setIsLoading(false)
    }
  }

  const handleRegenerateTelegram = async () => {
    if (!user) return
    try {
      const res = await fetch('/api/telegram', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id }),
      })
      if (res.ok) {
        const result = await res.json()
        toast({
          title: 'New Telegram Code',
          description: `Code: ${result.telegramCode}. Send it to the Telegram bot to link your account.`,
        })
      } else {
        const err = await res.json()
        toast({ title: 'Error', description: err.error || 'Failed to regenerate code' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong' })
    }
  }

  const handleLogout = () => {
    logout()
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground">
          Manage your account, security, and preferences
        </p>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        className="w-full max-w-3xl"
      >
        <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4 h-auto p-1 gap-1">
          <TabsTrigger value="profile" className="text-sm gap-1.5">
            <User className="h-4 w-4" /> Profile
          </TabsTrigger>
          <TabsTrigger value="security" className="text-sm gap-1.5">
            <ShieldAlert className="h-4 w-4" /> Security
          </TabsTrigger>
          <TabsTrigger value="telegram" className="text-sm gap-1.5">
            <PhoneIcon className="h-4 w-4" /> Telegram
          </TabsTrigger>
          <TabsTrigger value="company" className="text-sm gap-1.5">
            <Building2 className="h-4 w-4" /> Company
          </TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="space-y-6 mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Personal Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="space-y-2">
                  <Label>Full name</Label>
                  <Input defaultValue={user?.fullName} disabled />
                </div>
                <div className="space-y-2">
                  <Label>Email</Label>
                  <Input type="email" defaultValue={user?.email} disabled />
                </div>
                <div className="space-y-2">
                  <Label>Role</Label>
                  <Input defaultValue={user?.role} disabled />
                </div>
                <div className="space-y-2">
                  <Label>Telegram linked</Label>
                  <Input
                    type="text"
                    defaultValue={user?.telegramLinked ? 'Yes' : 'No'}
                    disabled
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Profile Picture</CardTitle>
              <CardDescription>
                Upload your profile picture or company logo
              </CardDescription>
            </CardHeader>
            <CardContent>
              <FileUpload
                accept=".png,.jpg,.jpeg"
                maxSizeMB={2}
                imageOnly={true}
                folder="signatures"
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="security" className="space-y-6 mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Change Password</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={passwordForm.handleSubmit(handlePasswordChange)} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Current password</Label>
                    <Input
                      type="password"
                      {...passwordForm.register('currentPassword')}
                    />
                    {passwordForm.formState.errors.currentPassword && (
                      <p className="text-sm text-destructive">
                        {passwordForm.formState.errors.currentPassword.message}
                      </p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label>New password</Label>
                    <Input
                      type="password"
                      {...passwordForm.register('newPassword')}
                    />
                    {passwordForm.formState.errors.newPassword && (
                      <p className="text-sm text-destructive">
                        {passwordForm.formState.errors.newPassword.message}
                      </p>
                    )}
                  </div>
                </div>
                <Button
                  type="submit"
                  disabled={isLoading}
                  className="w-full"
                >
                  {isLoading ? 'Changing...' : 'Change Password'}
                </Button>
              </form>
              <p className="text-xs text-muted-foreground">
                Password must be at least 8 characters. Five wrong attempts lock the account for 15 minutes.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Change PIN</CardTitle>
              <CardDescription>
                PIN is used for signing documents on the website and Telegram bot
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={pinForm.handleSubmit(handlePinChange)} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Current PIN</Label>
                    <Input
                      type="password"
                      maxLength={6}
                      {...pinForm.register('currentPin')}
                    />
                    {pinForm.formState.errors.currentPin && (
                      <p className="text-sm text-destructive">
                        {pinForm.formState.errors.currentPin.message}
                      </p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label>New PIN</Label>
                    <Input
                      type="password"
                      maxLength={6}
                      {...pinForm.register('newPin')}
                    />
                    {pinForm.formState.errors.newPin && (
                      <p className="text-sm text-destructive">
                        {pinForm.formState.errors.newPin.message}
                      </p>
                    )}
                  </div>
                </div>
                <Button
                  type="submit"
                  disabled={isLoading}
                  className="w-full"
                >
                  {isLoading ? 'Changing...' : 'Change PIN'}
                </Button>
              </form>
              <p className="text-xs text-muted-foreground">
                PIN must be exactly 6 digits. Required for signers and selectors.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Forgot / Reset PIN</CardTitle>
              <CardDescription>
                Enter your account password to receive a one-click reset link via Email and Telegram (if linked). Clicking the link automatically fills your token below.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-3">
                <Input
                  type="password"
                  placeholder="Enter your account password"
                  value={pinResetPassword}
                  onChange={(e) => setPinResetPassword(e.target.value)}
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={isLoading || !pinResetPassword}
                  onClick={handlePinResetRequest}
                >
                  Send Reset Link
                </Button>
              </div>
              <div className="space-y-4 pt-3 border-t">
                <div className="w-full sm:w-72">
                  <PinOtpInput
                    value={pinResetCode}
                    onChange={setPinResetCode}
                    disabled={isLoading}
                    label="6-digit reset code (from Email or Telegram)"
                    idPrefix="settings-pin-otp"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Or link token (auto-filled from Email/Telegram link)</Label>
                  <Input
                    placeholder="Optional — only needed if using the link token"
                    value={pinResetToken}
                    onChange={(e) => setPinResetToken(e.target.value.trim())}
                    className="font-mono text-xs"
                  />
                </div>
                <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                  <div className="w-full sm:w-72">
                    <PinOtpInput
                      value={pinResetNewPin}
                      onChange={setPinResetNewPin}
                      masked
                      allowReveal
                      disabled={isLoading}
                      label="New 6-digit PIN"
                      idPrefix="settings-reset-pin"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="brand"
                    disabled={isLoading || (!pinResetToken && pinResetCode.length !== 6) || pinResetNewPin.length !== 6}
                    onClick={handlePinResetConfirm}
                    className="sm:mb-0.5"
                  >
                    Confirm New PIN
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="telegram" className="space-y-6 mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Telegram Linking</CardTitle>
              <CardDescription>
                Connect your Telegram account to receive notifications through @tafprocurementbot
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border bg-background">
                <div>
                  <h3 className="font-medium">{user?.fullName}</h3>
                  <p className="text-sm text-muted-foreground">
                    {user?.telegramLinked ? 'Connected to Telegram' : 'Not connected'}
                  </p>
                </div>
                <span className={`px-3 py-1 rounded-full border text-xs font-semibold ${
                  user?.telegramLinked
                    ? 'bg-success/12 text-success border-success/25'
                    : 'bg-muted text-muted-foreground border-border'
                }`}>
                  {user?.telegramLinked ? 'Linked' : 'Not Linked'}
                </span>
              </div>

              <div className="space-y-4">
                <Link href="/telegram-link" className="block no-underline hover:no-underline">
                  <Button
                    type="button"
                    disabled={isLoading}
                    className="w-full"
                  >
                    {user?.telegramLinked ? 'Manage Telegram Link' : 'Link Telegram Account'}
                    <Phone className="h-4 w-4 ml-2" />
                  </Button>
                </Link>

                {user?.telegramLinked && (
                  <Button
                    onClick={handleRegenerateTelegram}
                    disabled={isLoading}
                    variant="outline"
                  >
                    {isLoading ? 'Regenerating...' : 'Regenerate Link Code'}
                    <RefreshCw className="h-4 w-4 ml-2" />
                  </Button>
                )}
              </div>

              {!user?.telegramLinked && (
                <div className="rounded-xl border border-info/30 bg-info/10 p-4">
                  <div className="flex items-start gap-3">
                    <div className="h-8 w-8 rounded-lg bg-info text-info-foreground flex items-center justify-center shrink-0">
                      <CheckCircle2 className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-foreground">Not linked yet</p>
                      <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                        Open the Telegram bot <a href="https://t.me/tafprocurementbot" className="text-info underline font-medium">@tafprocurementbot</a>, then generate a code here and send it to the bot.
                        The code works once and does not expire until used.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="company" className="space-y-6 mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Company Settings</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="space-y-2">
                  <Label>Company name</Label>
                  <Input defaultValue={user?.companyId ? 'Your Company' : '—'} disabled />
                </div>
                <div className="space-y-2">
                  <Label>Company type</Label>
                  <Input defaultValue={user?.role === 'COMPANY_ADMIN' ? 'Admin' : 'Member'} disabled />
                </div>
                <div className="space-y-2">
                  <Label>Signatures needed</Label>
                  <Input type="number" defaultValue={1} disabled />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Company settings can only be modified by the company administrator.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Platform VAT Rate</CardTitle>
              <CardDescription>
                Used when suppliers mark quotations as VAT Excluded. Changes apply to new quotations only.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col sm:flex-row items-end gap-3">
              <div className="space-y-1.5 w-full sm:w-48">
                <Label>Default VAT rate (%)</Label>
                <Input
                  type="number"
                  min="0"
                  max="50"
                  step="0.01"
                  value={vatRate}
                  disabled={user?.role !== 'PLATFORM_ADMIN'}
                  onChange={(e) => setVatRate(e.target.value)}
                />
              </div>
              {user?.role === 'PLATFORM_ADMIN' ? (
                <Button variant="brand" disabled={vatSaving} onClick={handleSaveVatRate}>
                  {vatSaving ? 'Saving...' : 'Save VAT Rate'}
                </Button>
              ) : (
                <p className="text-xs text-muted-foreground pb-2">
                  Managed by Platform Admin.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Danger Zone</CardTitle>
              <CardDescription>
                                Permanently delete your account or leave the company
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Button
                variant="destructive"
                onClick={() => {
                  if (confirm('Are you sure you want to log out?')) {
                    handleLogout()
                  }
                }}
              >
                Sign Out
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
