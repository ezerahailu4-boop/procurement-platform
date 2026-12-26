import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { TafLogo } from '@/components/ui/taf-logo'
import { ThemeToggle } from '@/components/ui/theme-toggle'
import { ArrowLeft, ArrowRight } from 'lucide-react'

export function PublicPageShell({
  eyebrow,
  title,
  subtitle,
  children,
}: {
  eyebrow: string
  title: string
  subtitle: string
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <div className="taf-stripe h-[3px] w-full shrink-0" aria-hidden />
      <header className="sticky top-0 z-40 border-b border-border/80 bg-background/90 backdrop-blur-md">
        <div className="container mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4">
          <Link href="/" className="no-underline hover:no-underline">
            <TafLogo size={32} showWordmark />
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link href="/auth/login" className="hidden sm:inline-flex no-underline hover:no-underline">
              <Button variant="ghost" size="sm" className="text-foreground">Sign in</Button>
            </Link>
            <Link href="/auth/register" className="no-underline hover:no-underline">
              <Button variant="brand" size="sm" className="gap-1.5 font-semibold">
                Get started <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 container mx-auto max-w-3xl px-4 py-12 sm:py-16">
        <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground no-underline hover:no-underline mb-6">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to home
        </Link>

        <div className="space-y-3 pb-8 border-b border-border/80 mb-8">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">{eyebrow}</p>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">{title}</h1>
          <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">{subtitle}</p>
        </div>

        <div className="space-y-8 text-sm leading-7 text-foreground/90">{children}</div>
      </main>

      <footer className="border-t border-border/80 bg-card">
        <div className="container mx-auto max-w-5xl px-4 py-7 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-muted-foreground">
          <TafLogo size={26} showWordmark />
          <div className="flex flex-wrap items-center justify-center gap-5 font-medium">
            <Link href="/terms" className="text-muted-foreground hover:text-foreground no-underline hover:no-underline">Terms</Link>
            <Link href="/privacy" className="text-muted-foreground hover:text-foreground no-underline hover:no-underline">Privacy</Link>
            <Link href="/contact" className="text-muted-foreground hover:text-foreground no-underline hover:no-underline">Contact</Link>
            <Link href="/tma" className="text-muted-foreground hover:text-foreground no-underline hover:no-underline">Mini App</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
