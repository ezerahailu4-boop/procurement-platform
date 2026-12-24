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
import { companyRegisterSchema } from '@/lib/validations'
import { useToast } from '@/components/ui/toaster'
import { FileUpload } from '@/components/upload/file-upload'
import { ShieldCheck, CheckCircle2, ArrowRight, Loader2 } from 'lucide-react'

const schema = companyRegisterSchema.extend({
  tradeLicenceUrl: z.string().min(1, 'Trade licence document is required'),
  otherDocumentsUrl: z.string().optional(),
})

export default function RegisterPage() {
  const router = useRouter()
  const { toast } = useToast()
  const [tradeLicenceUrl, setTradeLicenceUrl] = useState<string>('')
  const [otherDocumentsUrl, setOtherDocumentsUrl] = useState<string>('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { type: 'BUYER', tradeLicenceUrl: '' },
  })

  const onSubmit = async (data: z.infer<typeof schema>) => {
    try {
      setIsSubmitting(true)
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...data,
          tradeLicenceUrl,
          otherDocumentsUrl: otherDocumentsUrl || undefined,
        }),
      })

      if (res.ok) {
        toast({
          title: 'Registration submitted',
          description: 'Your company is pending verification. An admin will review your application.',
        })
        router.push('/auth/login')
      } else {
        const err = await res.json()
        toast({
          title: 'Registration failed',
          description: err.error || 'Something went wrong',
        })
      }
    } catch {
      toast({
        title: 'Error',
        description: 'Something went wrong. Try again.',
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-muted/30">
      <header className="border-b bg-background/85 backdrop-blur-xl sticky top-0 z-30">
        <div className="container mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2.5 no-underline hover:no-underline">
            <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <span className="font-bold text-base tracking-tight text-foreground">TAF Procurement</span>
          </Link>
          <p className="text-sm text-muted-foreground">
            Already registered?{' '}
            <Link href="/auth/login" className="font-semibold text-primary">
              Sign in
            </Link>
          </p>
        </div>
      </header>

      <main className="container mx-auto max-w-3xl px-4 py-10">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold tracking-tight">Register your company</h1>
          <p className="text-sm text-muted-foreground mt-2 max-w-lg mx-auto">
            Create your buyer or supplier workspace. A platform admin will review your trade licence before activation.
          </p>
        </div>

        <div className="rounded-2xl border bg-card p-6 sm:p-8 shadow-sm">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="type">Company type*</Label>
                <select
                  id="type"
                  {...register('type')}
                  className="flex h-11 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="BUYER">Buying company</option>
                  <option value="SUPPLIER">Supplier / manufacturer</option>
                </select>
                {errors.type && <p className="text-xs text-destructive">{errors.type.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="name">Company name*</Label>
                <Input id="name" placeholder="Acme Trading LLC" className="h-11 rounded-xl" {...register('name')} />
                {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tin">Tax ID (TIN)*</Label>
                <Input id="tin" placeholder="Digits only" className="h-11 rounded-xl" {...register('tin')} />
                {errors.tin && <p className="text-xs text-destructive">{errors.tin.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="contactName">Contact person*</Label>
                <Input id="contactName" placeholder="Full name" className="h-11 rounded-xl" {...register('contactName')} />
                {errors.contactName && <p className="text-xs text-destructive">{errors.contactName.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="phone">Phone (with country code)*</Label>
                <Input id="phone" placeholder="+251 911 000 000" className="h-11 rounded-xl" {...register('phone')} />
                {errors.phone && <p className="text-xs text-destructive">{errors.phone.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="city">City*</Label>
                <Input id="city" placeholder="Addis Ababa" className="h-11 rounded-xl" {...register('city')} />
                {errors.city && <p className="text-xs text-destructive">{errors.city.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="address">Address*</Label>
                <Input id="address" placeholder="Street, building, floor" className="h-11 rounded-xl" {...register('address')} />
                {errors.address && <p className="text-xs text-destructive">{errors.address.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="email">Admin email*</Label>
                <Input id="email" type="email" placeholder="admin@company.com" className="h-11 rounded-xl" {...register('email')} />
                {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Password (8+ chars)*</Label>
                <Input id="password" type="password" placeholder="••••••••" className="h-11 rounded-xl" {...register('password')} />
                {errors.password && <p className="text-xs text-destructive">{errors.password.message}</p>}
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label>Trade licence document* (PDF, JPG, or PNG, max 5 MB)</Label>
                <FileUpload
                  accept=".pdf,.jpg,.jpeg,.png"
                  maxSizeMB={5}
                  imageOnly={false}
                  folder="licences"
                  onUpload={(result) => {
                    setTradeLicenceUrl(result.url)
                    setValue('tradeLicenceUrl', result.url, { shouldValidate: true })
                  }}
                />
                {errors.tradeLicenceUrl && (
                  <p className="text-xs text-destructive">{errors.tradeLicenceUrl.message}</p>
                )}
                {tradeLicenceUrl && (
                  <p className="text-xs text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 mt-1">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Trade licence attached
                  </p>
                )}
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label>Other documents (optional, e.g. certification — PDF, JPG, PNG, max 5 MB)</Label>
                <FileUpload
                  accept=".pdf,.jpg,.jpeg,.png"
                  maxSizeMB={5}
                  imageOnly={false}
                  folder="documents"
                  onUpload={(result) => {
                    setOtherDocumentsUrl(result.url)
                    setValue('otherDocumentsUrl', result.url)
                  }}
                />
                {otherDocumentsUrl && (
                  <p className="text-xs text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 mt-1">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Additional document attached
                  </p>
                )}
              </div>
            </div>

            <div className="rounded-xl bg-muted/60 px-4 py-3 text-xs text-muted-foreground">
              A platform admin will verify your company details and trade licence before activation.
            </div>

            <Button
              type="submit"
              disabled={isSubmitting}
              className="w-full h-12 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:opacity-95 shadow-sm shadow-blue-600/20 font-semibold gap-2"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Submitting registration...
                </>
              ) : (
                <>
                  Register company
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>
          </form>
        </div>
      </main>
    </div>
  )
}
