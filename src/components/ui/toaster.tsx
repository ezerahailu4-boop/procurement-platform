"use client"

import * as React from 'react'
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import {
  ToastProvider,
  ToastViewport,
  Toast,
  ToastTitle,
  ToastDescription,
} from './toast'

const TOAST_LIMIT = 5
const TOAST_DEFAULT_DURATION = 5000

export type ToastVariant = 'default' | 'success' | 'destructive' | 'warning' | 'info'

export type ToasterToast = {
  id: string
  title?: React.ReactNode
  description?: React.ReactNode
  action?: React.ReactNode
  duration?: number
  open?: boolean
  variant?: ToastVariant
}

type ToastInput = Omit<ToasterToast, 'id' | 'open'> & { id?: string }

let memoryState: ToasterToast[] = []
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) {
    listener()
  }
}

function inferVariant(title: React.ReactNode, explicit?: ToastVariant): ToastVariant {
  if (explicit) return explicit
  if (typeof title !== 'string') return 'default'
  const lower = title.toLowerCase()
  if (lower.includes('error') || lower.includes('fail') || lower.includes('invalid')) {
    return 'destructive'
  }
  if (
    lower.includes('success') ||
    lower.includes('copied') ||
    lower.includes('activated') ||
    lower.includes('submitted') ||
    lower.includes('reset') ||
    lower.includes('welcome')
  ) {
    return 'success'
  }
  if (lower.includes('warning') || lower.includes('pending')) {
    return 'warning'
  }
  if (lower.includes('telegram') || lower.includes('code') || lower.includes('sent')) {
    return 'info'
  }
  return 'default'
}

export function toast(props: ToastInput) {
  const id = props.id || Math.random().toString(36).slice(2, 9)
  const newToast: ToasterToast = {
    ...props,
    id,
    variant: inferVariant(props.title, props.variant),
    open: true,
    duration: props.duration ?? TOAST_DEFAULT_DURATION,
  }

  memoryState = [newToast, ...memoryState.filter((t) => t.id !== id)].slice(0, TOAST_LIMIT)
  emit()

  return {
    id,
    dismiss: () => dismissToast(id),
  }
}

export function dismissToast(toastId?: string) {
  if (!toastId) {
    memoryState = []
  } else {
    memoryState = memoryState.filter((t) => t.id !== toastId)
  }
  emit()
}

const EMPTY_TOASTS: ToasterToast[] = []

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot(): ToasterToast[] {
  return memoryState
}

function getServerSnapshot(): ToasterToast[] {
  return EMPTY_TOASTS
}

export function useToast() {
  const toasts = React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  return {
    toasts,
    toast,
    dismiss: dismissToast,
  }
}

const VARIANT_ICON: Record<ToastVariant, { icon: React.ElementType; className: string } | null> = {
  default: null,
  success: { icon: CheckCircle2, className: 'bg-success/15 text-success' },
  destructive: { icon: AlertCircle, className: 'bg-destructive/15 text-destructive' },
  warning: { icon: AlertTriangle, className: 'bg-warning/15 text-warning' },
  info: { icon: Info, className: 'bg-info/15 text-info' },
}

export function Toaster() {
  const { toasts, dismiss } = useToast()

  return (
    <ToastProvider>
      {toasts.map(({ id, title, description, action, duration, open, variant = 'default' }) => {
        const iconMeta = VARIANT_ICON[variant]
        const Icon = iconMeta?.icon
        return (
          <Toast
            key={id}
            variant={variant}
            open={open}
            duration={duration}
            onOpenChange={(isOpen) => {
              if (!isOpen) dismiss(id)
            }}
          >
            {Icon && (
              <div
                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${iconMeta.className}`}
              >
                {variant === 'success' ? (
                  <span className="t-success-check" aria-hidden="true">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 13l4 4L19 7" />
                    </svg>
                  </span>
                ) : (
                  <Icon className="h-4 w-4" />
                )}
              </div>
            )}
            <div className="grid flex-1 gap-1 min-w-0">
              {title && <ToastTitle>{title}</ToastTitle>}
              {description && <ToastDescription>{description}</ToastDescription>}
              {action && <div className="mt-1">{action}</div>}
            </div>
          </Toast>
        )
      })}
      <ToastViewport />
    </ToastProvider>
  )
}
