"use client"

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'

/**
 * Enforces mandatory Supplier Storefront setup before accessing the rest of the workspace.
 * Redirects incomplete SUPPLIER accounts directly to /supplier?onboarding=1.
 */
export function SupplierGate() {
  const pathname = usePathname()
  const router = useRouter()

  useEffect(() => {
    if (pathname === '/supplier' || pathname.startsWith('/supplier/')) return

    let cancelled = false
    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return
        if (data.company?.type === 'SUPPLIER' && data.supplierProfileComplete === false) {
          router.replace('/supplier?onboarding=1')
        }
      })
      .catch(() => {})

    return () => {
      cancelled = true
    }
  }, [pathname, router])

  return null
}
