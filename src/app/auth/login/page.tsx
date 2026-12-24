"use client"

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useToast } from '@/components/ui/toaster'
import { ShieldCheck, CheckCircle2, ArrowRight, Loader2, Send } from 'lucide-react'

const schema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
})

export default function LoginPage() {
  const router = useRouter()
  const { toast } = useToast()
  const [submitting, setSubmitting] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
  })

  const onSubmit = async (data: z.infer<typeof schema>) => {
    setSubmitting(true)
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })

      if (res.ok) {
        router.push('/dashboard')
        router.refresh()
      } else {
        const err = await res.json()
        toast({
          title: 'Login failed',
          description: err.error || 'Invalid email or password',
        })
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

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-background">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex flex-col justify-between relative overflow-hidden bg-gradient-to-br from-blue-600 via-indigo-600 to-slate-900 p-12 text-white">
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-sky-400/20 blur-3xl pointer-events-none" />
        <div className="absolute -left-24 bottom-0 h-80 w-80 rounded-full bg-indigo-400/20 blur-3xl pointer-events-none" />

        <Link href="/" className="relative flex items-center gap-2.5 no-underline hover:no-underline text-white w-fit">
          <div className="h-9 w-9 rounded-xl bg-white/15 backdrop-blur flex items-center justify-center">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <span className="font-bold text-lg tracking-tight">TAF Procurement</span>
        </Link>

        <div className="relative max-w-md space-y-6">
          <h1 className="text-4xl font-extrabold tracking-tight leading-tight">
            Welcome back to your procurement hub.
          </h1>
          <p className="text-blue-100 leading-relaxed">
            Manage verified company profiles, approve team members, and stay synced with Telegram alerts.
          </p>
          <div className="space-y-3 text-sm">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-300" />
              <span>Multi-tenant security &amp; audit trail</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-300" />
              <span>Role-based signing permissions with 6-digit PINs</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Send className="h-4 w-4 text-sky-300" />
              <span>Connected directly to @tafprocurementbot</span>
            </div>
          </div>
        </div>

        <p className="relative text-xs text-blue-200/80">
          Verified B2B Procurement Platform
        </p>
      </div>

      {/* Right Form Panel */}
      <div className="flex flex-col items-center justify-center px-4 py-12 relative">
        <div className="w-full max-w-[400px] space-y-6">
          <Link href="/" className="flex lg:hidden items-center justify-center gap-2 no-underline hover:no-underline mb-4">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <span className="font-bold text-lg tracking-tight text-foreground">TAF Procurement</span>
          </Link>

          <div className="space-y-1.5 text-center lg:text-left">
            <h2 className="text-2xl font-bold tracking-tight">Sign in</h2>
            <p className="text-sm text-muted-foreground">
              Enter your work credentials to access your workspace.
            </p>
          </div>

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
                disabled={submitting}
                className="w-full h-11 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:opacity-95 shadow-sm shadow-blue-600/20 font-semibold gap-2"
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
        </div>
      </div>
    </div>
  )
}
