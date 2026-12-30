"use client"

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'

export type SessionUser = {
  id: string
  companyId: string
  email: string
  fullName: string
  role: string
  permissions: string[]
  telegramLinked: boolean
}

export function useSession() {
  const router = useRouter()
  const [user, setUser] = useState<SessionUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const loadUser = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me')
      if (res.ok) {
        const data = await res.json()
        setUser(data.user)
      } else {
        setUser(null)
      }
    } catch {
      setUser(null)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void loadUser()
    })
    return () => cancelAnimationFrame(id)
  }, [loadUser])

  const logout = useCallback(async () => {
    await fetch('/api/auth/login', { method: 'DELETE' })
    setUser(null)
    router.push('/auth/login')
    router.refresh()
  }, [router])

  return { user, logout, isLoading }
}
