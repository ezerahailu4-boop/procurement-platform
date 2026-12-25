"use client"

import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { resetPasswordSchema } from '@/lib/validations'
import { useToast } from '@/components/ui/toaster'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ShieldCheck, ArrowRight, Loader2, ArrowLeft } from 'lucide-react'

export default function ResetPasswordPage() {
  const router = useRouter()
  const [token, setToken] = useState<string>('')
  const [submitting, setSubmitting] = useState(false)
  const { toast } = useToast()
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof resetPasswordSchema>>({
    resolver: zodResolver(resetPasswordSchema),
  })

  useEffect(() => {
    const t = typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('token') || ''
      : ''
    setToken(t)
    if (!t) {
      toast({ title: 'Error', description: 'No reset token provided.' })
      router.push('/auth/login')
    }
  }, [router, toast])

  const onSubmit = async (data: z.infer<typeof resetPasswordSchema>) => {
    setSubmitting(true)
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password: data.password }),
      })

      if (res.ok) {
        toast({ title: 'Password reset', description: 'You can now log in with your new password.' })
        router.push('/auth/login')
      } else {
        const err = await res.json()
        toast({ title: 'Error', description: err.error || 'Invalid or expired token' })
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
      <div className="relative w-full max-w-[420px] space-y-6">
        <Link href="/" className="flex items-center justify-center gap-2.5 no-underline hover:no-underline">
          <div className="h-9 w-9 rounded-xl bg-brand-gradient text-white flex items-center justify-center shadow-sm shadow-primary/20">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <span className="font-bold text-lg tracking-tight text-foreground">TAF Procurement</span>
        </Link>

        <div className="rounded-2xl border bg-card p-6 sm:p-7 shadow-sm space-y-5">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight">Reset password</h1>
            <p className="text-sm text-muted-foreground">
              Choose a strong new password for your account (minimum 8 characters).
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="password">New password</Label>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                className="h-11"
                {...register('password')}
              />
              {errors.password && (
                <p className="text-xs text-destructive">{errors.password.message}</p>
              )}
            </div>
            <Button type="submit" variant="brand" disabled={submitting} className="w-full h-11 gap-2 font-semibold">
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Updating password...
                </>
              ) : (
                <>
                  Reset password
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>
          </form>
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
