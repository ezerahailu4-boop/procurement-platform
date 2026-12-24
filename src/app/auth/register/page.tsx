"use client"

import { useState } from 'react'
import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { companyRegisterSchema } from '@/lib/validations'
import { useToast } from '@/components/ui/toaster'
import { FileUpload } from '@/components/upload/file-upload'

const schema = companyRegisterSchema.extend({
  tradeLicenceUrl: z.string().optional(),
})

export default function RegisterPage() {
  const { toast } = useToast()
  const [tradeLicenceUrl, setTradeLicenceUrl] = useState<string>('')
  const [isUploading, setIsUploading] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
  })

  const onSubmit = async (data: z.infer<typeof schema>) => {
    try {
      setIsUploading(true)
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...data,
          tradeLicenceUrl: tradeLicenceUrl || undefined,
        }),
      })

      if (res.ok) {
        toast({
          title: 'Registration submitted',
          description: 'Your company is pending verification. An admin will review your application.',
        })
        window.location.href = '/auth/login'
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
      setIsUploading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted px-4 py-8">
      <Card className="w-full md:w-[600px]">
        <CardHeader>
          <CardTitle>Register your company</CardTitle>
          <CardDescription>
            Create a new company account. It will be reviewed by a platform admin before activation.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <div className="grid grid-cols-1 gap-4">
              <div className="space-y-2">
                <Label htmlFor="type">Company type</Label>
                <select
                  id="type"
                  defaultValue="BUYER"
                  {...register('type')}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <option value="BUYER">Buying company</option>
                  <option value="SUPPLIER">Supplier / manufacturer</option>
                </select>
                {errors.type && <p className="text-sm text-destructive">{errors.type.message}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="name">Company name*</Label>
                <Input id="name" placeholder="Acme Trading LLC" {...register('name')} />
                {errors.name && <p className="text-sm text-destructive">{errors.name.message}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="tin">Tax ID (TIN)*</Label>
                <Input id="tin" placeholder="Digits only" {...register('tin')} />
                {errors.tin && <p className="text-sm text-destructive">{errors.tin.message}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">Email*</Label>
                <Input id="email" type="email" placeholder="admin@company.com" {...register('email')} />
                {errors.email && <p className="text-sm text-destructive">{errors.email.message}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="contactName">Contact person*</Label>
                <Input id="contactName" placeholder="John Doe" {...register('contactName')} />
                {errors.contactName && <p className="text-sm text-destructive">{errors.contactName.message}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="phone">Phone (with country code)*</Label>
                <Input id="phone" placeholder="+251 911 000 000" {...register('phone')} />
                {errors.phone && <p className="text-sm text-destructive">{errors.phone.message}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="city">City*</Label>
                <Input id="city" placeholder="Addis Ababa" {...register('city')} />
                {errors.city && <p className="text-sm text-destructive">{errors.city.message}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="address">Address*</Label>
                <Input id="address" placeholder="Street, building, floor" {...register('address')} />
                {errors.address && <p className="text-sm text-destructive">{errors.address.message}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Password (8+ chars)*</Label>
                <Input id="password" type="password" {...register('password')} />
                {errors.password && <p className="text-sm text-destructive">{errors.password.message}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="tradeLicence">Trade licence document*</Label>
                <FileUpload
                  accept=".pdf,.jpg,.jpeg,.png"
                  maxSizeMB={5}
                  imageOnly={false}
                  folder="licences"
                  onUpload={(result) => setTradeLicenceUrl(result.url)}
                />
                {errors.tradeLicenceUrl && <p className="text-sm text-destructive">{errors.tradeLicenceUrl.message}</p>}
                {!tradeLicenceUrl && (
                  <p className="text-xs text-muted-foreground">
                    Upload your trade licence (PDF, JPG, or PNG, max 5 MB)
                  </p>
                )}
              </div>
            </div>

            <p className="text-xs text-muted-foreground">
              A platform admin will call your contact to verify your details before activation.
            </p>

            <Button type="submit" className="w-full" disabled={isUploading}>
              {isUploading ? 'Submitting...' : 'Register company'}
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
