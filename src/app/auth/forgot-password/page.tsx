"use client"

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/components/ui/toaster'
import { TafLogo } from '@/components/ui/taf-logo'
import { ArrowRight, Loader2, ArrowLeft, Smartphone, KeyRound, CheckCircle2 } from 'lucide-react'

export default function ForgotPasswordPage() {
  const router = useRouter()
  const { toast } = useToast()

  const [step, setStep] = useState<'request' | 'verify'>('request')
  const [identifier, setIdentifier] = useState('')
  const [maskedPhone, setMaskedPhone] = useState('')
  const [channel, setChannel] = useState('SMS')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  const sendCode = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!identifier.trim()) return

    setSubmitting(true)
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim() }),
      })

      const data = await res.json()
      if (res.ok) {
        setMaskedPhone(data.maskedPhone || '')
        setChannel(data.channel || 'SMS')
        setStep('verify')
        setCooldown(60)
        toast({
          title: 'Reset code sent',
          description: data.message || 'Check your phone for the 6-digit SMS code.',
          variant: 'success',
        })
      } else {
        toast({
          title: 'Unable to send code',
          description: data.error || 'Something went wrong. Try again.',
        })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    } finally {
      setSubmitting(false)
    }
  }

  const resetWithCode = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!/^\d{6}$/.test(code)) {
      toast({ title: 'Invalid code', description: 'Enter the 6-digit SMS code.' })
      return
    }
    if (password.length < 8) {
      toast({ title: 'Weak password', description: 'Password must be at least 8 characters.' })
      return
    }
    if (password !== confirmPassword) {
      toast({ title: 'Mismatch', description: 'Passwords do not match.' })
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: identifier.trim(),
          code,
          password,
        }),
      })

      const data = await res.json()
      if (res.ok) {
        toast({
          title: 'Password reset',
          description: 'You can now sign in with your new password.',
          variant: 'success',
        })
        router.push('/auth/login')
      } else {
        toast({
          title: 'Reset failed',
          description: data.error || 'Invalid or expired code.',
        })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-muted/35 px-4 py-12 relative overflow-hidden">
      <div className="absolute inset-0 bg-hero-glow pointer-events-none" />
      <div className="relative w-full max-w-[430px] space-y-6 taf-enter">
        <Link href="/" className="flex items-center justify-center no-underline hover:no-underline">
          <TafLogo size={38} showWordmark />
        </Link>

        <div className="rounded-2xl border bg-card shadow-sm overflow-hidden">
          <div className="taf-stripe h-[3px] w-full" aria-hidden />
          <div className="p-6 sm:p-7 space-y-5">
            {step === 'request' ? (
              <>
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-primary">
                    <Smartphone className="h-3.5 w-3.5" />
                    SMS Verification
                  </div>
                  <h1 className="font-display text-2xl font-bold tracking-tight">Forgot password</h1>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Enter your registered phone number or work email and we&apos;ll text you a 6-digit reset code.
                  </p>
                </div>

                <form onSubmit={sendCode} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="identifier">Phone number or email</Label>
                    <Input
                      id="identifier"
                      type="text"
                      placeholder="+251 911 000 000 or name@company.com"
                      className="h-11"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      required
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Ethiopian numbers like <code className="rounded bg-muted px-1 font-mono">09...</code> or <code className="rounded bg-muted px-1 font-mono">+2519...</code> work automatically.
                    </p>
                  </div>
                  <Button
                    type="submit"
                    variant="brand"
                    disabled={submitting || !identifier.trim()}
                    className="group w-full h-11 gap-2 font-semibold"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Sending SMS code...
                      </>
                    ) : (
                      <>
                        Send SMS code
                        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                      </>
                    )}
                  </Button>
                </form>
              </>
            ) : (
              <div className="space-y-5 taf-page-enter">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-success">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Sent via {channel}
                  </div>
                  <h1 className="font-display text-2xl font-bold tracking-tight">Enter reset code</h1>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Enter the 6-digit code sent to{' '}
                    <strong className="text-foreground tabular-nums">
                      {maskedPhone || identifier}
                    </strong>{' '}
                    and set a new password.
                  </p>
                </div>

                <form onSubmit={resetWithCode} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="otp-code" className="inline-flex items-center gap-1.5">
                      <KeyRound className="h-3.5 w-3.5 text-muted-foreground" />
                      6-digit SMS code
                    </Label>
                    <Input
                      id="otp-code"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="••••••"
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      className="h-12 text-center font-mono text-xl tracking-[0.45em] tabular-nums"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="new-password">New password (8+ chars)</Label>
                    <Input
                      id="new-password"
                      type="password"
                      placeholder="••••••••"
                      className="h-11"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="confirm-password">Confirm new password</Label>
                    <Input
                      id="confirm-password"
                      type="password"
                      placeholder="••••••••"
                      className="h-11"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                    />
                  </div>

                  <Button
                    type="submit"
                    variant="brand"
                    disabled={submitting || code.length !== 6}
                    className="group w-full h-11 gap-2 font-semibold"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Resetting password...
                      </>
                    ) : (
                      <>
                        Reset password
                        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                      </>
                    )}
                  </Button>
                </form>

                <div className="flex items-center justify-between pt-2 border-t text-xs text-muted-foreground">
                  <button
                    type="button"
                    onClick={() => {
                      setStep('request')
                      setCode('')
                    }}
                    className="hover:text-foreground font-medium"
                  >
                    Change phone/email
                  </button>
                  <button
                    type="button"
                    disabled={cooldown > 0 || submitting}
                    onClick={() => sendCode()}
                    className="font-semibold text-primary disabled:text-muted-foreground disabled:cursor-not-allowed tabular-nums"
                  >
                    {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend SMS'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <p className="text-sm text-center text-muted-foreground">
          <Link href="/auth/login" className="inline-flex items-center gap-1.5 font-semibold text-primary">
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to sign in
          </Link>
        </p>
      </div>
    </div>
  )
}
