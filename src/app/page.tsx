import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import {
  Building2,
  ShieldCheck,
  Users,
  Send,
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  Lock,
  Sparkles,
  Activity,
  Factory,
  ShoppingBag,
} from 'lucide-react'

export default function HomePage() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Sticky Glass Header */}
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-xl">
        <div className="container mx-auto flex h-16 items-center justify-between px-4 max-w-6xl">
          <Link href="/" className="flex items-center gap-2.5 no-underline hover:no-underline">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm shadow-blue-600/25">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="leading-none">
              <span className="font-bold text-base tracking-tight text-foreground block">
                TAF Procurement
              </span>
              <span className="text-[10px] font-medium text-muted-foreground tracking-wide uppercase">
                B2B Platform
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-muted-foreground">
            <a href="#features" className="hover:text-foreground transition-colors">Features</a>
            <a href="#how-it-works" className="hover:text-foreground transition-colors">How it works</a>
            <a href="#telegram" className="hover:text-foreground transition-colors">Telegram App</a>
          </nav>

          <div className="flex items-center gap-2">
            <Link href="/auth/login" className="no-underline hover:no-underline">
              <Button variant="ghost" size="sm" className="font-medium">
                Sign in
              </Button>
            </Link>
            <Link href="/auth/register" className="no-underline hover:no-underline">
              <Button
                size="sm"
                className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:opacity-95 shadow-sm shadow-blue-600/25 gap-1.5"
              >
                Get started
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-border/60">
          <div className="absolute inset-0 bg-hero-glow pointer-events-none" />
          <div className="absolute inset-0 bg-grid-pattern opacity-40 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)] pointer-events-none" />

          <div className="relative container mx-auto px-4 pt-20 pb-20 max-w-6xl">
            <div className="text-center max-w-3xl mx-auto">
              <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 dark:border-blue-500/30 bg-blue-50/80 dark:bg-blue-500/10 px-3.5 py-1 text-xs font-semibold text-blue-700 dark:text-blue-300 mb-6 backdrop-blur">
                <Sparkles className="h-3.5 w-3.5" />
                Verified B2B Procurement + Telegram Mini App
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08]">
                Procurement built for{' '}
                <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-sky-500 bg-clip-text text-transparent">
                  verified businesses
                </span>
              </h1>

              <p className="mt-6 text-base sm:text-lg text-muted-foreground leading-relaxed max-w-2xl mx-auto">
                Onboard buyers and suppliers with trade licence verification, manage multi-role
                signing teams with PIN security, and run everything from web or Telegram.
              </p>

              <div className="mt-9 flex flex-col sm:flex-row items-center justify-center gap-3">
                <Link href="/auth/register" className="w-full sm:w-auto no-underline hover:no-underline">
                  <Button
                    size="lg"
                    className="w-full sm:w-auto h-12 px-7 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:opacity-95 shadow-lg shadow-blue-600/25 gap-2 text-sm font-semibold"
                  >
                    Register Your Company
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <a
                  href="https://t.me/tafprocurementbot"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto"
                >
                  <Button
                    variant="outline"
                    size="lg"
                    className="w-full sm:w-auto h-12 px-7 rounded-xl bg-background/80 backdrop-blur gap-2 text-sm font-semibold"
                  >
                    <Send className="h-4 w-4 text-sky-500" />
                    Open Telegram Mini App
                  </Button>
                </a>
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  TIN &amp; Trade Licence Verified
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-emerald-500" />
                  Role-Based Access &amp; PINs
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Activity className="h-3.5 w-3.5 text-emerald-500" />
                  Full Audit Trail
                </span>
              </div>
            </div>

            {/* Interactive-Style Workspace Preview Card */}
            <div className="mt-16 max-w-4xl mx-auto">
              <div className="rounded-2xl border border-border/80 bg-card/90 backdrop-blur-xl shadow-2xl shadow-slate-900/10 dark:shadow-black/40 overflow-hidden">
                <div className="flex items-center justify-between border-b px-4 py-3 bg-muted/40">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  </div>
                  <div className="text-[11px] font-medium text-muted-foreground rounded-md border bg-background px-3 py-0.5">
                    procurement-platform-blush.vercel.app
                  </div>
                  <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    ● Live
                  </div>
                </div>

                <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="rounded-xl border bg-background p-4">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-medium text-muted-foreground">Verification</span>
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                        ACTIVE
                      </span>
                    </div>
                    <p className="text-lg font-bold">Company Approved</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Trade licence &amp; TIN verified by platform admin
                    </p>
                  </div>

                  <div className="rounded-xl border bg-background p-4">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-medium text-muted-foreground">Team Roles</span>
                      <Users className="h-4 w-4 text-primary" />
                    </div>
                    <p className="text-lg font-bold">Multi-Signer Ready</p>
                    <div className="flex flex-wrap gap-1 mt-2">
                      {['Purchaser', 'Signer', 'Selector'].map((r) => (
                        <span
                          key={r}
                          className="rounded-md bg-muted px-2 py-0.5 text-[10px] font-medium"
                        >
                          {r}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border bg-gradient-to-br from-blue-600 to-indigo-600 p-4 text-white">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-medium text-blue-100">Telegram Bot</span>
                      <Send className="h-4 w-4 text-blue-100" />
                    </div>
                    <p className="text-lg font-bold">@tafprocurementbot</p>
                    <p className="text-xs text-blue-100 mt-1">
                      Instant alerts &amp; one-tap Mini App access
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Buyer / Supplier Split */}
        <section id="features" className="container mx-auto px-4 py-20 max-w-6xl">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-3xl font-bold tracking-tight">Everything your team needs</h2>
            <p className="text-muted-foreground mt-3">
              Purpose-built workflows for both buying organizations and verified suppliers.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
            <div className="rounded-2xl border bg-card p-7 shadow-sm hover:shadow-md transition-shadow">
              <div className="h-11 w-11 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-4">
                <ShoppingBag className="h-5 w-5" />
              </div>
              <h3 className="text-xl font-bold">For Buying Companies</h3>
              <p className="text-sm text-muted-foreground mt-2">
                Organize your procurement team with clear approval hierarchies and full accountability.
              </p>
              <ul className="mt-5 space-y-2.5 text-sm">
                <CheckItem text="Invite purchasers, signers, and selectors by email" />
                <CheckItem text="Configure signing rules and 6-digit approval PINs" />
                <CheckItem text="Audit every login and decision with IP & channel logs" />
              </ul>
            </div>

            <div className="rounded-2xl border bg-card p-7 shadow-sm hover:shadow-md transition-shadow">
              <div className="h-11 w-11 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-4">
                <Factory className="h-5 w-5" />
              </div>
              <h3 className="text-xl font-bold">For Suppliers &amp; Manufacturers</h3>
              <p className="text-sm text-muted-foreground mt-2">
                Stand out as a trusted, verified vendor ready to serve enterprise buyers.
              </p>
              <ul className="mt-5 space-y-2.5 text-sm">
                <CheckItem text="Showcase product categories, logo & proforma prefix" />
                <CheckItem text="Set delivery fees, free-delivery thresholds & payment terms" />
                <CheckItem text="Get instant approval alerts directly on Telegram" />
              </ul>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <FeatureCard
              icon={FileCheck2}
              title="Trade Licence Verification"
              desc="Every company undergoes admin verification with TIN checks and expiry tracking."
            />
            <FeatureCard
              icon={Lock}
              title="Enterprise Security"
              desc="Bcrypt password & PIN hashing, lockout protection, signed JWT cookies, and audit logs."
            />
            <FeatureCard
              icon={Building2}
              title="Multi-Tenant Isolation"
              desc="Strict company-level data boundaries with dedicated platform admin controls."
            />
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="border-y border-border/60 bg-muted/30">
          <div className="container mx-auto px-4 py-20 max-w-6xl">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <h2 className="text-3xl font-bold tracking-tight">Up and running in 3 steps</h2>
              <p className="text-muted-foreground mt-3">
                Fast onboarding designed for real business teams.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <StepCard
                step="01"
                title="Register your company"
                desc="Submit your TIN, contact details, and trade licence in under two minutes."
              />
              <StepCard
                step="02"
                title="Get verified"
                desc="Platform admins review your application and activate your company workspace."
              />
              <StepCard
                step="03"
                title="Invite team & link Telegram"
                desc="Assign roles, permissions, and connect Telegram for instant mobile updates."
              />
            </div>
          </div>
        </section>

        {/* Telegram Showcase Banner */}
        <section id="telegram" className="container mx-auto px-4 py-20 max-w-6xl">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-blue-600 via-indigo-600 to-slate-900 p-8 sm:p-12 text-white shadow-xl">
            <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-sky-400/20 blur-3xl pointer-events-none" />
            <div className="relative flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
              <div className="max-w-xl">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold mb-4">
                  <Send className="h-3.5 w-3.5" />
                  Native Telegram Mini App
                </div>
                <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
                  Your workspace, right inside Telegram
                </h2>
                <p className="mt-3 text-blue-100 leading-relaxed">
                  Sign in with email or a one-time code, check live team stats, browse activity
                  logs, and manage your company without even opening a browser.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
                <a
                  href="https://t.me/tafprocurementbot"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto"
                >
                  <Button
                    size="lg"
                    className="w-full sm:w-auto h-12 px-7 rounded-xl bg-white text-blue-700 hover:bg-blue-50 font-semibold gap-2"
                  >
                    <Send className="h-4 w-4" />
                    Launch @tafprocurementbot
                  </Button>
                </a>
                <Link href="/auth/register" className="w-full sm:w-auto no-underline hover:no-underline">
                  <Button
                    size="lg"
                    variant="outline"
                    className="w-full sm:w-auto h-12 px-7 rounded-xl border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white font-semibold"
                  >
                    Create Account
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border/60 bg-background">
        <div className="container mx-auto px-4 py-8 max-w-6xl flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-muted-foreground">
          <div className="flex items-center gap-2 font-semibold text-foreground">
            <ShieldCheck className="h-4 w-4 text-primary" />
            TAF Procurement Platform
          </div>
          <div className="flex items-center gap-6">
            <Link href="/auth/login" className="text-muted-foreground hover:text-foreground no-underline hover:no-underline">
              Sign in
            </Link>
            <Link href="/auth/register" className="text-muted-foreground hover:text-foreground no-underline hover:no-underline">
              Register
            </Link>
            <Link href="/tma" className="text-muted-foreground hover:text-foreground no-underline hover:no-underline">
              Mini App
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}

function CheckItem({ text }: { text: string }) {
  return (
    <li className="flex items-center gap-2.5">
      <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
      <span>{text}</span>
    </li>
  )
}

function FeatureCard({
  icon: Icon,
  title,
  desc,
}: {
  icon: React.ElementType
  title: string
  desc: string
}) {
  return (
    <div className="rounded-2xl border bg-card p-6 shadow-sm hover:shadow-md transition-shadow">
      <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-4">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="font-semibold text-base">{title}</h3>
      <p className="text-sm text-muted-foreground mt-1.5 leading-relaxed">{desc}</p>
    </div>
  )
}

function StepCard({ step, title, desc }: { step: string; title: string; desc: string }) {
  return (
    <div className="rounded-2xl border bg-card p-6 shadow-sm">
      <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white text-xs font-bold mb-4">
        {step}
      </span>
      <h3 className="font-bold text-base">{title}</h3>
      <p className="text-sm text-muted-foreground mt-1.5 leading-relaxed">{desc}</p>
    </div>
  )
}
