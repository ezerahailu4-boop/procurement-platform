"use client"

import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { resetPasswordSchema } from '@/lib/validations'
import { useToast } from '@/components/ui/toaster'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

export default function ResetPasswordPage() {
  const router = useRouter()
  const [token, setToken] = useState<string>('')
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
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted px-4">
      <Card className="w-full md:w-[400px]">
        <CardHeader>
          <CardTitle>Reset password</CardTitle>
          <CardDescription>Set a new password for your account</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="password">New password</Label>
              <Input id="password" type="password" {...register('password')} />
              {errors.password && (
                <p className="text-sm text-destructive">{errors.password.message}</p>
              )}
            </div>
            <Button type="submit" className="w-full">
              Reset password
            </Button>
          </form>
        </CardContent>
        <CardFooter>
          <p className="text-sm text-center">
            Already have a password?{' '}
            <Link href="/auth/login" className="text-primary">
              Sign in
            </Link>
          </p>
        </CardFooter>
      </Card>
    </div>
  )
}
