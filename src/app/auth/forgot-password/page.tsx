"use client"

import { useState } from 'react'
import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { forgotPasswordSchema } from '@/lib/validations'
import { useToast } from '@/components/ui/toaster'
import { ShieldCheck, ArrowRight, Loader2, ArrowLeft } from 'lucide-react'

export default function ForgotPasswordPage() {
  const { toast } = useToast()
  const [submitting, setSubmitting] = useState(false)
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof forgotPasswordSchema>>({
    resolver: zodResolver(forgotPasswordSchema),
  })

  const onSubmit = async (data: z.infer<typeof forgotPasswordSchema>) => {
    setSubmitting(true)
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })

      if (res.ok) {
        toast({
          title: 'Reset link sent',
          description: 'If the email exists, you will receive a password reset link.',
          variant: 'success',
        })
        window.location.href = '/auth/login'
      } else {
        const err = await res.json()
        toast({ title: 'Error', description: err.error || 'Something went wrong' })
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
            <h1 className="text-2xl font-bold tracking-tight">Forgot password</h1>
            <p className="text-sm text-muted-foreground">
              Enter your work email and we&apos;ll send you a password reset link.
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Work email</Label>
              <Input
                id="email"
                type="email"
                placeholder="name@company.com"
                className="h-11"
                {...register('email')}
              />
              {errors.email && (
                <p className="text-xs text-destructive">{errors.email.message}</p>
              )}
            </div>
            <Button type="submit" variant="brand" disabled={submitting} className="w-full h-11 gap-2 font-semibold">
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Sending link...
                </>
              ) : (
                <>
                  Send reset link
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
