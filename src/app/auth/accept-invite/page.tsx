"use client"

import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { FileUpload } from '@/components/upload/file-upload'
import { useToast } from '@/components/ui/toaster'
import { CheckCircle2, ShieldCheck, Loader2, Copy, Send } from 'lucide-react'

interface InviteInfo {
  fullName: string
  email: string
  companyName: string
  companyStatus: string
  role: string
  permissions: string[]
  requiresSignature: boolean
  requiresPin: boolean
}

function AcceptInviteForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const inviteToken = searchParams.get('token') || ''
  const { toast } = useToast()

  const [inviteInfo, setInviteInfo] = useState<InviteInfo | null>(null)
  const [loadingInfo, setLoadingInfo] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [password, setPassword] = useState('')
  const [phone, setPhone] = useState('')
  const [pin, setPin] = useState('')
  const [signatureImageUrl, setSignatureImageUrl] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [activatedCode, setActivatedCode] = useState<string | null>(null)

  useEffect(() => {
    if (!inviteToken) {
      const id = requestAnimationFrame(() => {
        setLoadError('Missing invite token. Please open the full link from your invite email.')
        setLoadingInfo(false)
      })
      return () => cancelAnimationFrame(id)
    }

    fetch(`/api/users/accept-invite?token=${encodeURIComponent(inviteToken)}`)
      .then(async (res) => {
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Invalid or expired invite link')
        setInviteInfo(data)
      })
      .catch((err: Error) => setLoadError(err.message))
      .finally(() => setLoadingInfo(false))
  }, [inviteToken])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password.length < 8) {
      toast({ title: 'Error', description: 'Password must be at least 8 characters.' })
      return
    }
    if (!phone.trim()) {
      toast({ title: 'Error', description: 'Phone with country code is required.' })
      return
    }
    if (inviteInfo?.requiresSignature && !signatureImageUrl) {
      toast({ title: 'Error', description: 'Signature image (PNG or JPG, max 2 MB) is required for signers.' })
      return
    }
    if (inviteInfo?.requiresPin && !/^\d{6}$/.test(pin)) {
      toast({ title: 'Error', description: 'A 6-digit PIN is required for signers and selectors.' })
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/users/accept-invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inviteToken,
          password,
          phone: phone.trim(),
          signatureImageUrl: signatureImageUrl || undefined,
          pin: pin || undefined,
        }),
      })

      const result = await res.json()
      if (res.ok) {
        toast({ title: 'Welcome!', description: result.message })
        if (result.user?.telegramCode) {
          setActivatedCode(result.user.telegramCode)
        } else {
          router.push('/auth/login')
        }
      } else {
        toast({ title: 'Error', description: result.error || 'Something went wrong. Try again.' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    } finally {
      setSubmitting(false)
    }
  }

  if (loadingInfo) {
    return (
      <Card className="w-full max-w-[480px] rounded-2xl">
        <CardContent className="py-12 flex flex-col items-center gap-3">
          <Loader2 className="h-7 w-7 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Checking invite link...</p>
        </CardContent>
      </Card>
    )
  }

  if (loadError) {
    return (
      <Card className="w-full max-w-[480px] rounded-2xl">
        <CardHeader>
          <CardTitle>Invite Unavailable</CardTitle>
          <CardDescription>{loadError}</CardDescription>
        </CardHeader>
        <CardFooter>
          <Link href="/auth/login" className="w-full no-underline hover:no-underline">
            <Button className="w-full rounded-xl">Go to Sign In</Button>
          </Link>
        </CardFooter>
      </Card>
    )
  }

  if (activatedCode) {
    return (
      <Card className="w-full max-w-[480px] rounded-2xl shadow-sm">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 h-12 w-12 rounded-2xl bg-success/15 text-success flex items-center justify-center">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <CardTitle>Account Activated!</CardTitle>
          <CardDescription>
            Next: send your personal one-time code to <strong>@tafprocurementbot</strong> on Telegram.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <Input value={activatedCode} readOnly className="font-mono text-xs" />
            <Button
              type="button"
              variant="outline"
              onClick={async () => {
                await navigator.clipboard.writeText(activatedCode)
                toast({ title: 'Copied', description: 'Telegram code copied.' })
              }}
            >
              <Copy className="h-4 w-4" />
            </Button>
          </div>
          <Button
            className="w-full rounded-xl gap-2"
            onClick={() => window.open('https://t.me/tafprocurementbot', '_blank')}
          >
            <Send className="h-4 w-4" />
            Open @tafprocurementbot
          </Button>
        </CardContent>
        <CardFooter>
          <Link href="/auth/login" className="w-full no-underline hover:no-underline">
            <Button variant="outline" className="w-full rounded-xl">Continue to Sign In</Button>
          </Link>
        </CardFooter>
      </Card>
    )
  }

  return (
    <Card className="w-full max-w-[500px] rounded-2xl shadow-sm">
      <CardHeader>
        <div className="flex items-center gap-2 text-primary text-xs font-semibold mb-1">
          <ShieldCheck className="h-4 w-4" />
          Join {inviteInfo?.companyName}
        </div>
        <CardTitle>Accept invite</CardTitle>
        <CardDescription>
          Hi <strong>{inviteInfo?.fullName}</strong> ({inviteInfo?.email}) — set up your login to join as{' '}
          <strong>{inviteInfo?.role}</strong>.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="password">Password (8+ chars)*</Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-11 rounded-xl"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="phone">Phone (with country code)*</Label>
            <Input
              id="phone"
              placeholder="+251 911 000 000"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="h-11 rounded-xl"
              required
            />
          </div>

          {inviteInfo?.requiresSignature && (
            <div className="space-y-1.5">
              <Label>Signature image* (PNG or JPG, max 2 MB — required for signers)</Label>
              <FileUpload
                accept=".png,.jpg,.jpeg"
                maxSizeMB={2}
                imageOnly
                folder="signatures"
                inviteToken={inviteToken}
                onUpload={(result) => setSignatureImageUrl(result.url)}
              />
              {signatureImageUrl && (
                <p className="text-xs text-success inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Signature uploaded (stored privately)
                </p>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="pin">
              6-digit PIN{inviteInfo?.requiresPin ? '* (required for signers & selectors)' : ' (optional)'}
            </Label>
            <Input
              id="pin"
              type="password"
              inputMode="numeric"
              maxLength={6}
              placeholder="••••••"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="h-11 rounded-xl font-mono tracking-widest"
              required={inviteInfo?.requiresPin}
            />
          </div>

          <Button
            type="submit"
            variant="brand"
            className="w-full h-11 font-semibold"
            disabled={submitting}
          >
            {submitting ? 'Activating...' : 'Activate account'}
          </Button>
        </form>
      </CardContent>
      <CardFooter className="justify-center">
        <p className="text-sm text-muted-foreground">
          Already have an account?{' '}
          <Link href="/auth/login" className="text-primary font-semibold">
            Sign in
          </Link>
        </p>
      </CardFooter>
    </Card>
  )
}

export default function AcceptInvitePage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-10">
      <Suspense fallback={<div className="text-sm text-muted-foreground">Loading...</div>}>
        <AcceptInviteForm />
      </Suspense>
    </div>
  )
}
