"use client"

import * as React from 'react'
import { useForm as useReactHookForm } from 'react-hook-form'
import { Controller, type DefaultValues, type FieldValues, type Resolver, type UseFormReturn } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ZodType } from 'zod'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'

export type FormProps<T extends FieldValues> = {
  schema: ZodType<T>
  defaultValues: DefaultValues<T>
  onSubmit: (values: T) => void | Promise<void>
  children: (form: UseFormReturn<T>) => React.ReactNode
}

export function Form<T extends FieldValues>({
  schema,
  defaultValues,
  onSubmit,
  children,
}: FormProps<T>) {
  const resolver = zodResolver(schema as unknown as Parameters<typeof zodResolver>[0]) as unknown as Resolver<T>
  const form = useReactHookForm<T>({
    resolver,
    defaultValues,
  })

  return (
    <form onSubmit={form.handleSubmit(onSubmit)}>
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
