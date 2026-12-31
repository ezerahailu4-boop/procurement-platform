"use client"

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { FileUpload } from '@/components/upload/file-upload'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useToast } from '@/components/ui/toaster'
import { TafLogo } from '@/components/ui/taf-logo'
import { PinOtpInput } from '@/components/ui/pin-otp-input'
import { RotatingHeadline } from '@/components/ui/rotating-headline'
import {
  CheckCircle2,
  ArrowRight,
  Loader2,
  Send,
  AlertTriangle,
  RefreshCw,
  ArrowLeft,
  ShieldCheck,
} from 'lucide-react'

const schema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
})

interface ResubmitData {
  name: string
  tin: string
  city: string
  address: string
  contactName: string
  phone: string
  tradeLicenceUrl: string
  otherDocumentsUrl: string
  verificationReason: string | null
}

export default function LoginPage() {
  const router = useRouter()
  const { toast } = useToast()
  const [submitting, setSubmitting] = useState(false)

  // Rejected-company self-service resubmission state
  const [rejectedCreds, setRejectedCreds] = useState<{
    email: string
    password: string
    reason: string | null
    canResubmit: boolean
  } | null>(null)
  const [resubmitForm, setResubmitForm] = useState<ResubmitData | null>(null)
  const [loadingResubmit, setLoadingResubmit] = useState(false)
  const [resubmitted, setResubmitted] = useState(false)

  // Admin 2FA OTP challenge state
  const [adminChallenge, setAdminChallenge] = useState<{
    email: string
    challengeToken: string
    channel: string
  } | null>(null)
  const [adminOtp, setAdminOtp] = useState('')
  const [adminOtpError, setAdminOtpError] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
  })

  const onSubmit = async (data: z.infer<typeof schema>) => {
    setSubmitting(true)
    setRejectedCreds(null)
    setResubmitForm(null)
    setResubmitted(false)

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })

      if (res.ok) {
        const result = await res.json().catch(() => ({}))
        if (result?.requiresAdmin2fa && result?.challengeToken) {
          setAdminChallenge({
            email: data.email,
            challengeToken: result.challengeToken,
            channel: result.channel || 'Email',
          })
          setAdminOtp('')
          setAdminOtpError(false)
          toast({
            title: 'Verification required',
            description: result.message || 'Enter the 6-digit code sent to your account.',
          })
          return
        }
        if (result?.supplierProfileComplete === false) {
          router.push('/supplier?onboarding=1')
        } else {
          router.push('/dashboard')
        }
        router.refresh()
      } else {
        const err = await res.json()
        if (err.companyStatus === 'REJECTED') {
          setRejectedCreds({
            email: data.email,
            password: data.password,
            reason: err.reason || null,
            canResubmit: Boolean(err.canResubmit),
          })
        } else {
          toast({
            title: 'Login failed',
            description: err.error || 'Invalid email or password',
          })
        }
      }
    } catch {
      toast({
        title: 'Error',
        description: 'Something went wrong. Try again.',
      })
    } finally {
      setSubmitting(false)
    }
  }

  const openResubmitForm = async () => {
    if (!rejectedCreds) return
    setLoadingResubmit(true)
    try {
      const res = await fetch('/api/companies/resubmit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: rejectedCreds.email,
          password: rejectedCreds.password,
          mode: 'fetch',
        }),
      })
      const data = await res.json()
      if (res.ok && data.company) {
        setResubmitForm({
          name: data.company.name || '',
          tin: data.company.tin || '',
          city: data.company.city || '',
          address: data.company.address || '',
          contactName: data.company.contactName || '',
          phone: data.company.phone || '',
          tradeLicenceUrl: data.company.tradeLicenceUrl || '',
          otherDocumentsUrl: data.company.otherDocumentsUrl || '',
          verificationReason: data.company.verificationReason || null,
        })
      } else {
        toast({ title: 'Error', description: data.error || 'Could not load company details.' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    } finally {
      setLoadingResubmit(false)
    }
  }

  const handleResubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!rejectedCreds || !resubmitForm) return
    setSubmitting(true)
    try {
      const res = await fetch('/api/companies/resubmit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: rejectedCreds.email,
          password: rejectedCreds.password,
          mode: 'submit',
          ...resubmitForm,
          tradeLicenceUrl: resubmitForm.tradeLicenceUrl || undefined,
          otherDocumentsUrl: resubmitForm.otherDocumentsUrl || undefined,
        }),
      })
      const data = await res.json()
      if (res.ok) {
        setResubmitted(true)
        setResubmitForm(null)
        toast({
          title: 'Application resubmitted',
          description: data.message,
          variant: 'success',
        })
      } else {
        toast({
          title: 'Resubmission failed',
          description: data.error || 'Please check your details and try again.',
        })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    } finally {
      setSubmitting(false)
    }
  }

  const handleAdminVerify = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!adminChallenge || adminOtp.length !== 6) {
      setAdminOtpError(true)
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/auth/admin-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: adminChallenge.email,
          challengeToken: adminChallenge.challengeToken,
          code: adminOtp,
        }),
      })
      const data = await res.json()
      if (res.ok) {
        router.push('/admin')
        router.refresh()
      } else {
        setAdminOtpError(false)
        requestAnimationFrame(() => setAdminOtpError(true))
        toast({ title: 'Verification failed', description: data.error || 'Invalid code.' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-background">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex flex-col justify-between relative overflow-hidden bg-brand-panel p-12 text-white">
        <div className="taf-stripe absolute top-0 left-0 right-0 h-[3px]" aria-hidden />
        {/* Subtle ambient glow & hairline grid to frame the headline */}
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-orange-500/18 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-28 right-0 h-96 w-96 rounded-full bg-emerald-500/10 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.035)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.035)_1px,transparent_1px)] bg-[size:44px_44px] [mask-image:radial-gradient(ellipse_at_30%_45%,black_25%,transparent_78%)]"
        />

        <Link href="/" className="relative no-underline hover:no-underline w-fit">
          <TafLogo size={42} showWordmark subtitle="B2B Trade Platform" inverse />
        </Link>

        <div className="relative max-w-lg space-y-6">
          <div className="taf-enter inline-flex items-center gap-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-orange-300">
            <span className="h-[2px] w-6 rounded-full bg-orange-400" aria-hidden />
            Verified B2B Procurement
          </div>

          <h1 className="font-display text-4xl xl:text-[42px] font-extrabold tracking-[-0.03em] leading-[1.12]">
            <span className="taf-mask-line">
              <span style={{ animationDelay: '60ms' }}>Welcome back to</span>
            </span>
            <span className="taf-mask-line mt-1">
              <span style={{ animationDelay: '180ms' }}>
                <RotatingHeadline
                  phrases={[
                    'your procurement desk.',
                    'sealed RFQ bidding.',
                    'fair quote comparisons.',
                    'live order tracking.',
                  ]}
                  intervalMs={3400}
                />
              </span>
            </span>
          </h1>

          <p className="taf-enter taf-delay-2 max-w-md text-base text-stone-300 leading-relaxed text-balance">
            Run PIN-signed RFQs, compare sealed quotes, track orders, and stay synced with Telegram alerts.
          </p>

          <div className="space-y-3 pt-1 text-sm text-stone-200">
            <div className="taf-enter taf-delay-2 flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>Sealed quotes &amp; 60-day immutable audit trail</span>
            </div>
            <div className="taf-enter taf-delay-3 flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>Role-based signing permissions with 6-digit PINs</span>
            </div>
            <div className="taf-enter taf-delay-4 flex items-center gap-2.5">
              <Send className="h-4 w-4 text-orange-400 shrink-0" />
              <span>Connected directly to @tafprocurementbot</span>
            </div>
          </div>
        </div>

        <p className="relative text-xs text-stone-400">
          TAF Verified B2B Procurement Platform
        </p>
      </div>

      {/* Right Form Panel */}
      <div className="flex flex-col items-center justify-center px-4 py-12 relative">
        <div className={`w-full ${resubmitForm ? 'max-w-[520px]' : 'max-w-[400px]'} space-y-6 taf-enter taf-delay-1`}>
          <Link href="/" className="flex lg:hidden items-center justify-center no-underline hover:no-underline mb-4">
            <TafLogo size={38} showWordmark subtitle="B2B Trade Platform" />
          </Link>

          {adminChallenge ? (
            <div className="rounded-2xl border bg-card shadow-sm overflow-hidden">
              <div className="taf-stripe h-[3px] w-full" aria-hidden />
              <form onSubmit={handleAdminVerify} className="p-6 space-y-5">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-primary">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Two-Step Admin Verification
                  </div>
                  <h2 className="font-display text-2xl font-bold tracking-tight">Enter 6-digit code</h2>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Sent via <strong>{adminChallenge.channel}</strong> to complete your platform admin sign-in.
                  </p>
                </div>

                <PinOtpInput
                  value={adminOtp}
                  onChange={(next) => {
                    setAdminOtp(next)
                    if (adminOtpError) setAdminOtpError(false)
                  }}
                  disabled={submitting}
                  error={adminOtpError}
                  label="Verification code"
                  idPrefix="admin-2fa"
                />

                <Button
                  type="submit"
                  variant="brand"
                  disabled={submitting || adminOtp.length !== 6}
                  className="w-full h-11 gap-2 font-semibold"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Verifying...
                    </>
                  ) : (
                    <>
                      Verify &amp; Sign In
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </Button>

                <button
                  type="button"
                  onClick={() => setAdminChallenge(null)}
                  className="w-full text-center text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  ← Use a different account
                </button>
              </form>
            </div>
          ) : resubmitted ? (
            <div className="rounded-2xl border border-success/30 bg-card p-6 shadow-sm space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-success/15 text-success">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-xl font-bold">Application Resubmitted</h2>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Your updated company application is now <strong>Pending</strong> verification. A platform admin will review it shortly.
                </p>
              </div>
              <Button
                variant="outline"
                className="w-full"
                onClick={() => {
                  setResubmitted(false)
                  setRejectedCreds(null)
                }}
              >
                Back to sign in
              </Button>
            </div>
          ) : resubmitForm ? (
            <div className="rounded-2xl border bg-card shadow-sm overflow-hidden">
              <div className="taf-stripe h-[3px] w-full" aria-hidden />
              <form onSubmit={handleResubmit} className="p-6 space-y-4">
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setResubmitForm(null)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground mb-1"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back
                  </button>
                  <h2 className="font-display text-xl font-bold tracking-tight">
                    Fix &amp; resubmit application
                  </h2>
                  {resubmitForm.verificationReason && (
                    <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive flex items-start gap-2 mt-2">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>
                        <strong>Rejection reason:</strong> {resubmitForm.verificationReason}
                      </span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1 sm:col-span-2">
                    <Label htmlFor="rs-name">Company name</Label>
                    <Input
                      id="rs-name"
                      value={resubmitForm.name}
                      onChange={(e) => setResubmitForm({ ...resubmitForm, name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="rs-tin">TIN (digits only)</Label>
                    <Input
                      id="rs-tin"
                      value={resubmitForm.tin}
                      onChange={(e) =>
                        setResubmitForm({ ...resubmitForm, tin: e.target.value.replace(/\D/g, '') })
                      }
                      className="font-mono"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="rs-city">City</Label>
                    <Input
                      id="rs-city"
                      value={resubmitForm.city}
                      onChange={(e) => setResubmitForm({ ...resubmitForm, city: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label htmlFor="rs-address">Address</Label>
                    <Input
                      id="rs-address"
                      value={resubmitForm.address}
                      onChange={(e) => setResubmitForm({ ...resubmitForm, address: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="rs-contact">Contact person</Label>
                    <Input
                      id="rs-contact"
                      value={resubmitForm.contactName}
                      onChange={(e) =>
                        setResubmitForm({ ...resubmitForm, contactName: e.target.value })
                      }
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="rs-phone">Phone</Label>
                    <Input
                      id="rs-phone"
                      value={resubmitForm.phone}
                      onChange={(e) => setResubmitForm({ ...resubmitForm, phone: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2 pt-1">
                    <Label>Replace trade licence (optional — PDF, JPG, PNG)</Label>
                    <FileUpload
                      accept=".pdf,.jpg,.jpeg,.png"
                      maxSizeMB={5}
                      imageOnly={false}
                      folder="licences"
                      onUpload={(r) => setResubmitForm((prev) => prev && { ...prev, tradeLicenceUrl: r.url })}
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label>Replace / add other documents (optional)</Label>
                    <FileUpload
                      accept=".pdf,.jpg,.jpeg,.png"
                      maxSizeMB={5}
                      imageOnly={false}
                      folder="documents"
                      onUpload={(r) => setResubmitForm((prev) => prev && { ...prev, otherDocumentsUrl: r.url })}
                    />
                  </div>
                </div>

                <Button type="submit" variant="brand" disabled={submitting} className="w-full h-11 font-semibold gap-2">
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Resubmitting...
                    </>
                  ) : (
                    <>
                      <RefreshCw className="h-4 w-4" />
                      Save &amp; Resubmit for Review
                    </>
                  )}
                </Button>
              </form>
            </div>
          ) : (
            <>
              <div className="space-y-1.5 text-center lg:text-left">
                <h2 className="text-2xl font-bold tracking-tight">Sign in</h2>
                <p className="text-sm text-muted-foreground">
                  Enter your work credentials to access your workspace.
                </p>
              </div>

              {rejectedCreds && (
                <div className="rounded-xl border border-destructive/35 bg-destructive/10 p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
                    <div className="space-y-1 text-xs">
                      <p className="font-bold text-foreground">Application Rejected</p>
                      <p className="text-muted-foreground leading-relaxed">
                        {rejectedCreds.reason || 'Your company application was rejected by a platform admin.'}
                      </p>
                    </div>
                  </div>
                  {rejectedCreds.canResubmit ? (
                    <Button
                      type="button"
                      variant="brand"
                      size="sm"
                      disabled={loadingResubmit}
                      onClick={openResubmitForm}
                      className="w-full gap-1.5 font-semibold"
                    >
                      {loadingResubmit ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Loading application...
                        </>
                      ) : (
                        <>
                          <RefreshCw className="h-3.5 w-3.5" />
                          Fix &amp; Resubmit Application
                        </>
                      )}
                    </Button>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Ask your company administrator to fix and resubmit the application.
                    </p>
                  )}
                </div>
              )}

              <div className="rounded-2xl border bg-card p-6 shadow-sm">
                <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="email">Work email</Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="name@company.com"
                      className="h-11 rounded-xl"
                      {...register('email')}
                    />
                    {errors.email && (
                      <p className="text-xs text-destructive">{errors.email.message}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="password">Password</Label>
                      <Link href="/auth/forgot-password" className="text-xs font-medium text-primary">
                        Forgot password?
                      </Link>
                    </div>
                    <Input
                      id="password"
                      type="password"
                      placeholder="••••••••"
                      className="h-11 rounded-xl"
                      {...register('password')}
                    />
                    {errors.password && (
                      <p className="text-xs text-destructive">{errors.password.message}</p>
                    )}
                  </div>

                  <Button
                    type="submit"
                    variant="brand"
                    disabled={submitting}
                    className="w-full h-11 font-semibold gap-2"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Signing in...
                      </>
                    ) : (
                      <>
                        Sign in
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </Button>
                </form>
              </div>

              <p className="text-sm text-center text-muted-foreground">
                Don&apos;t have a company account?{' '}
                <Link href="/auth/register" className="font-semibold text-primary">
                  Register your company
                </Link>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
