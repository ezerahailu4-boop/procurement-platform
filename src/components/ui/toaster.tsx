"use client"

import * as React from 'react'
import {
  ToastProvider,
  ToastViewport,
  Toast,
  ToastTitle,
  ToastDescription,
} from './toast'

const TOAST_LIMIT = 5
const TOAST_DEFAULT_DURATION = 5000

export type ToasterToast = {
  id: string
  title?: React.ReactNode
  description?: React.ReactNode
  action?: React.ReactNode
  duration?: number
  open?: boolean
}

type ToastInput = Omit<ToasterToast, 'id' | 'open'> & { id?: string }

let memoryState: ToasterToast[] = []
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) {
    listener()
  }
}

export function toast(props: ToastInput) {
  const id = props.id || Math.random().toString(36).slice(2, 9)
  const newToast: ToasterToast = {
    ...props,
    id,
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

export function Toaster() {
  const { toasts, dismiss } = useToast()

  return (
    <ToastProvider>
      {toasts.map(({ id, title, description, action, duration, open }) => (
        <Toast
          key={id}
          open={open}
          duration={duration}
          onOpenChange={(isOpen) => {
            if (!isOpen) dismiss(id)
          }}
        >
          {title && <ToastTitle>{title}</ToastTitle>}
          {description && <ToastDescription>{description}</ToastDescription>}
          {action}
        </Toast>
      ))}
      <ToastViewport />
    </ToastProvider>
  )
}
