"use client"

import * as React from 'react'
import { useForm as useReactHookForm } from 'react-hook-form'
import { Controller, type UseFormReturn } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ZodType } from 'zod'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

export type FormProps<T extends Record<string, unknown>> = {
  schema: ZodType<T>
  defaultValues: T
  onSubmit: (values: T) => void | Promise<void>
  children: (form: UseFormReturn<T>) => React.ReactNode
}

export function Form<T extends Record<string, unknown>>({
  schema,
  defaultValues,
  onSubmit,
  children,
}: FormProps<T>) {
  const form = useReactHookForm({
    resolver: zodResolver(schema as any),
    defaultValues: defaultValues as any,
  }) as UseFormReturn<T>

  return (
    <form onSubmit={form.handleSubmit(onSubmit as any) as any}>
      {children(form)}
    </form>
  )
}

type FieldProps<T extends Record<string, unknown>> = {
  name: keyof T & string
  label?: string
  type?: string
  placeholder?: string
}

export function Field<T extends Record<string, unknown>>({
  name,
  label,
  type = 'text',
  placeholder,
  ...props
}: FieldProps<T> & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'name'>) {
  return (
    <div className="space-y-1">
      {label && <Label htmlFor={String(name)}>{label}</Label>}
      <Input
        id={String(name)}
        name={String(name)}
        type={type}
        placeholder={placeholder}
        {...props}
      />
    </div>
  )
}

export { Controller }
