"use client"

import * as React from 'react'
import * as ToastPrimitive from '@radix-ui/react-toast'

import { ToastProvider, ToastViewport, Toast, ToastAction } from './toast'

const TOAST_LIMIT = 5
const TOAST_REMOVE_DELAY = 5000

type ToastActionType = {
  id?: string
  title?: React.ReactNode
  description?: React.ReactNode
  action?: React.ReactNode
  duration?: number
}

type ToastState = ToastActionType & {
  createdAt: number
}

type ActionType =
  | { type: 'ADD_TOAST'; toast: ToastActionType }
  | { type: 'UPDATE_TOAST'; toast: Partial<ToastActionType> }
  | { type: 'DISMISS_TOAST'; toastId?: string }
  | { type: 'REMOVE_TOAST'; toastId?: string }

type State = {
  toasts: ToastState[]
}

const reducer = (state: State, action: ActionType): State => {
  switch (action.type) {
    case 'ADD_TOAST':
      return {
        ...state,
        toasts: [
          { ...action.toast, id: Math.random().toString(36).slice(2, 9), createdAt: Date.now() },
          ...state.toasts,
        ].slice(0, TOAST_LIMIT),
      }
    case 'UPDATE_TOAST':
      return {
        ...state,
        toasts: state.toasts.map((t) =>
          t.id === action.toast.id ? { ...t, ...action.toast } : t
        ),
      }
    case 'DISMISS_TOAST': {
      const { toastId } = action
      return {
        ...state,
        toasts: state.toasts.map((t) =>
          t.id === toastId || toastId === undefined ? { ...t, open: false } : t
        ),
      }
    }
    case 'REMOVE_TOAST': {
      const { toastId } = action
      return {
        ...state,
        toasts: state.toasts.filter(
          (t) => t.id !== toastId && toastId !== undefined
        ),
      }
    }
    default:
      return state
  }
}

export function useToast() {
  const [state, dispatch] = React.useReducer(reducer, { toasts: [] })

  React.useEffect(() => {
    const timers: Record<string, NodeJS.Timeout> = {}

    const addRemoveTimer = (toast: ToastState) => {
      if (toast.duration === Infinity) return
      clearTimeout(timers[toast.id as string])
      timers[toast.id as string] = setTimeout(() => {
        dispatch({ type: 'REMOVE_TOAST', toastId: toast.id })
      }, toast.duration ?? TOAST_REMOVE_DELAY)
    }

    state.toasts.forEach((toast) => addRemoveTimer(toast))

    return () => {
      Object.values(timers).forEach((timer) => clearTimeout(timer))
    }
  }, [state])

  const toast = React.useCallback((props: ToastActionType) => {
    dispatch({ type: 'ADD_TOAST', toast: props })
  }, [])

  const dismiss = React.useCallback((toastId?: string) => {
    dispatch({ type: 'DISMISS_TOAST', toastId })
  }, [])

  return {
    ...state,
    toast,
    dismiss,
  }
}

export function Toaster() {
  return (
    <ToastProvider>
      <ToastViewport />
    </ToastProvider>
  )
}
