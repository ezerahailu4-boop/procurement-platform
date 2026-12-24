"use client"

import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { acceptInviteSchema } from '@/lib/validations'
import { useToast } from '@/components/ui/toaster'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

export default function AcceptInvitePage() {
  const router = useRouter()
  const [inviteToken, setInviteToken] = useState<string>('')
  const { toast } = useToast()
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof acceptInviteSchema>>({
    resolver: zodResolver(acceptInviteSchema),
  })

  useEffect(() => {
    const token = typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('token') || ''
      : ''
    setInviteToken(token)
    if (!token) {
      toast({ title: 'Error', description: 'No invite token provided.' })
      router.push('/auth/login')
    }
  }, [router, toast])

  const onSubmit = async (data: z.infer<typeof acceptInviteSchema>) => {
    try {
      const res = await fetch('/api/users/accept-invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inviteToken, password: data.password, phone: data.phone, signatureImageUrl: data.signatureImageUrl, pin: data.pin }),
      })

      if (res.ok) {
        const result = await res.json()
        toast({ id: 'welcome', title: 'Welcome!', description: result.message })
        if (result.user?.telegramCode) {
          toast({
            id: 'telegram-code',
            title: 'Your Telegram code',
            description: `Code: ${result.user.telegramCode}. Send it to the Telegram bot to link your account.`,
          })
        }
        router.push('/auth/login')
      } else {
        const err = await res.json()
        toast({ id: 'error', title: 'Error', description: err.error || 'Invalid invite link' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Try again.' })
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted px-4">
      <Card className="w-full md:w-[480px]">
        <CardHeader>
          <CardTitle>Accept invite</CardTitle>
          <CardDescription>Set up your account to join your company</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="password">Password (8+ chars)*</Label>
              <Input id="password" type="password" {...register('password')} />
              {errors.password && (
                <p className="text-sm text-destructive">{errors.password.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone">Phone (with country code)*</Label>
              <Input id="phone" placeholder="+251 911 000 000" {...register('phone')} />
              {errors.phone && <p className="text-sm text-destructive">{errors.phone.message}</p>}
            </div>

            <Button type="submit" className="w-full">
              Activate account
            </Button>
          </form>
        </CardContent>
        <CardFooter>
          <p className="text-sm text-center">
            Already have an account?{' '}
            <Link href="/auth/login" className="text-primary">
              Sign in
            </Link>
          </p>
        </CardFooter>
      </Card>
    </div>
  )
}
