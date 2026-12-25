import { Navbar } from '@/components/layout/navbar'
import { SupplierGate } from '@/components/layout/supplier-gate'

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-muted/35 flex flex-col">
      <SupplierGate />
      <Navbar />
      <main className="taf-page-enter container mx-auto max-w-7xl flex-1 px-4 py-7 sm:py-8">
        {children}
      </main>
    </div>
  )
}
