import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { TafLogo } from '@/components/ui/taf-logo'
import { ThemeToggle } from '@/components/ui/theme-toggle'
import { Reveal } from '@/components/ui/reveal'
import { SpotlightCard } from '@/components/ui/spotlight-card'
import { TiltCard } from '@/components/ui/tilt-card'
import { TafThreeDPaper } from '@/components/ui/taf-three-d-paper'
import { TrustMarquee } from '@/components/ui/trust-marquee'
import { BorderBeamFrame } from '@/components/ui/border-beam-frame'
import { TextReveal } from '@/components/affectui/text-reveal'
import { NumberTicker } from '@/components/affectui/number-ticker'
import {
  Building2,
  Send,
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  Lock,
  Factory,
  ShoppingBag,
  ShieldCheck,
  Check,
} from 'lucide-react'

export default function HomePage() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Razor-thin signature TAF tricolor bar */}
      <div className="taf-stripe h-[3px] w-full shrink-0" aria-hidden />

      {/* Clean Sticky Header — true 3-column centered nav + live scroll progress */}
      <header className="sticky top-0 z-40 border-b border-border/80 bg-background/90 backdrop-blur-md">
        <div className="container mx-auto grid h-16 max-w-6xl grid-cols-[auto_1fr_auto] items-center gap-2 sm:gap-4 px-3 sm:px-4">
          <Link href="/" className="no-underline hover:no-underline justify-self-start min-w-0">
            <TafLogo size={32} showWordmark subtitle="B2B Trade Platform" className="[&>span:last-child>span:last-child]:hidden sm:[&>span:last-child>span:last-child]:block" />
          </Link>

          <nav className="hidden md:flex items-center justify-center gap-7 text-sm font-medium text-muted-foreground">
            <a href="#platform" className="nav-link-underline hover:text-foreground transition-colors">
              Platform
            </a>
            <a href="#process" className="nav-link-underline hover:text-foreground transition-colors">
              How it works
            </a>
            <a href="#telegram" className="nav-link-underline hover:text-foreground transition-colors">
              Telegram
            </a>
          </nav>

          <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0">
            <ThemeToggle />
            <Link href="/auth/login" className="hidden sm:inline-flex text-foreground no-underline hover:no-underline">
              <Button variant="ghost" size="sm" className="font-medium text-foreground">
                Sign in
              </Button>
            </Link>
            <Link href="/auth/register" className="no-underline hover:no-underline">
              <Button variant="brand" size="sm" className="group taf-btn-sheen gap-1.5 font-semibold px-3 sm:px-3.5">
                <span className="sm:hidden">Start</span>
                <span className="hidden sm:inline">Get started</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Editorial Asymmetric Hero */}
        <section className="relative border-b border-border/80 overflow-hidden">
          <div className="absolute inset-0 bg-hero-glow pointer-events-none" aria-hidden />
          <div className="absolute inset-0 bg-grid-pattern opacity-45 [mask-image:linear-gradient(to_bottom,black_30%,transparent_100%)] pointer-events-none" />
          <div className="relative container mx-auto max-w-6xl px-4 py-16 sm:py-20 lg:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-12 lg:gap-10">
              {/* Left Copy Column */}
              <div className="lg:col-span-7 space-y-6">
                <div className="taf-enter inline-flex items-center gap-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                  <span className="h-[2px] w-6 bg-primary rounded-full" aria-hidden />
                  Verified B2B Procurement
                </div>

                <h1 className="text-[32px] sm:text-5xl lg:text-[54px] font-extrabold tracking-[-0.03em] leading-[1.08] text-foreground">
                  <span className="taf-mask-line">
                    <span style={{ animationDelay: '60ms' }}>Procurement built</span>
                  </span>
                  <span className="taf-mask-line">
                    <span style={{ animationDelay: '150ms' }}>
                      for <span className="text-primary">real trade teams.</span>
                    </span>
                  </span>
                </h1>

                <p className="taf-enter taf-delay-2 text-base sm:text-lg text-muted-foreground leading-relaxed max-w-xl text-balance">
                  End-to-end B2B procurement: trade licence verification, PIN-signed RFQs,
                  sealed quotations, side-by-side comparison, order tracking, disputes, and
                  verified savings reports — on web or Telegram.
                </p>

                <div className="taf-enter taf-delay-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                  <Link href="/auth/register" className="no-underline hover:no-underline">
                    <Button
                      variant="brand"
                      size="lg"
                      className="group taf-btn-sheen w-full sm:w-auto h-12 px-7 gap-2 font-semibold"
                    >
                      Register Your Company
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </Button>
                  </Link>
                  <a
                    href="https://t.me/tafprocurementbot"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Button
                      variant="outline"
                      size="lg"
                      className="w-full sm:w-auto h-12 px-6 gap-2 font-semibold bg-card hover:border-primary/40"
                    >
                      <Send className="h-4 w-4 text-info" />
                      Open Telegram App
                    </Button>
                  </a>
                </div>

                <div className="taf-enter taf-delay-4 pt-4 border-t border-border/80 flex flex-wrap items-center gap-x-6 gap-y-2.5 text-xs font-medium text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                    TIN &amp; Trade Licence Verified
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5 text-success" />
                    6-Digit Approval PINs
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-success" />
                    60-Day Audit Trail
                  </span>
                </div>
              </div>

              {/* Right Interactive 3D Paper Workspace Certificate (ThreeDPaper GLSL + HTML fallback) */}
              <div className="lg:col-span-5 taf-enter-card taf-delay-2">
                <TafThreeDPaper
                  fallback={
                <TiltCard maxTilt={3.2}>
                  <BorderBeamFrame colorVariant="sunset" size="md" duration={6.5} strength={0.9}>
                  <div className="rounded-xl border border-border bg-card shadow-xl shadow-stone-900/8 dark:shadow-black/40 overflow-hidden">
                    <div className="taf-stripe h-[3px] w-full" aria-hidden />

                    <div className="p-5 sm:p-6 border-b border-border/80 flex items-center justify-between gap-3">
                      <TafLogo size={42} showWordmark subtitle="Verified Workspace" />
                      <span className="inline-flex items-center gap-2 rounded-md border border-success/30 bg-success/10 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-success">
                        <span className="taf-pulse-dot" />
                        Active
                      </span>
                    </div>

                    <div className="p-5 sm:p-6 space-y-5">
                      {/* Approval chain with sweeping progress rail */}
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                            Approval Chain
                          </p>
                          <span className="text-xs font-semibold text-primary uppercase tracking-wider">
                            Live Workflow
                          </span>
                        </div>
                        <div className="taf-rail-sweep h-[2px] w-full bg-border/80 rounded-full mb-3" aria-hidden />
                        <div className="grid grid-cols-3 gap-2">
                          {[
                            { step: '1', role: 'Purchaser', cls: 'taf-step-1' },
                            { step: '2', role: 'Signer', cls: 'taf-step-2' },
                            { step: '3', role: 'Selector', cls: 'taf-step-3' },
                          ].map((item) => (
                            <div
                              key={item.role}
                              className={`rounded-lg border border-border/80 bg-muted/40 px-2 py-2 sm:px-3 sm:py-2.5 transition-colors ${item.cls}`}
                            >
                              <span className="block text-xs sm:text-xs font-bold text-primary tabular-nums">
                                STEP 0{item.step}
                              </span>
                              <span className="block text-xs sm:text-xs font-semibold text-foreground mt-0.5 truncate">
                                {item.role}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Verification ledger */}
                      <div className="space-y-2.5 pt-1 border-t border-border/70">
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground pt-3">
                          Compliance Checklist
                        </p>
                        {[
                          { line: 'Trade licence reviewed & approved', delay: '260ms' },
                          { line: 'Tax ID (TIN) checked against company record', delay: '380ms' },
                          { line: 'Personal signatures & PINs encrypted', delay: '500ms' },
                        ].map((item) => (
                          <div
                            key={item.line}
                            style={{ animationDelay: item.delay }}
                            className="taf-enter flex items-start gap-2.5 text-sm"
                          >
                            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-success/15 text-success">
                              <Check className="h-2.5 w-2.5 stroke-[3]" />
                            </span>
                            <span className="text-foreground/90 text-xs leading-5">{item.line}</span>
                          </div>
                        ))}
                      </div>
                      <div className="grid grid-cols-3 gap-2 pt-3 border-t border-border/70">
                        <div>
                          <p className="text-lg font-extrabold tracking-tight text-foreground tabular-nums">
                            <NumberTicker value={3} duration={700} delay={250} />
                          </p>
                          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                            Signing roles
                          </p>
                        </div>
                        <div>
                          <p className="text-lg font-extrabold tracking-tight text-foreground tabular-nums">
                            <NumberTicker value={6} duration={800} delay={320} />
                          </p>
                          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                            Digit PIN lock
                          </p>
                        </div>
                        <div>
                          <p className="text-lg font-extrabold tracking-tight text-primary tabular-nums">
                            <NumberTicker value={60} duration={950} delay={400} />
                          </p>
                          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                            Day audit log
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Anchored Telegram strip */}
                    <div className="bg-brand-panel px-5 sm:px-6 py-4 flex items-center justify-between gap-3 text-white">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-orange-300">
                          Telegram Bot Connected
                        </p>
                        <p className="text-sm font-bold truncate">@tafprocurementbot</p>
                      </div>
                      <Send className="h-4 w-4 text-orange-300 shrink-0" />
                    </div>
                  </div>
                  </BorderBeamFrame>
                </TiltCard>
                  }
                />
              </div>
            </div>
          </div>
        </section>

        {/* Smooth Infinite Trust Marquee */}
        <TrustMarquee />

        {/* Buyer / Supplier Split & Core Capabilities with Cursor Spotlight */}
        <section id="platform" className="container mx-auto max-w-6xl px-4 py-18 sm:py-20">
          <Reveal className="max-w-2xl mb-12">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary mb-2">
              Platform Capabilities
            </p>
            <TextReveal
              as="h2"
              by="word"
              stagger={45}
              duration={620}
              text="Purpose-built for both sides of the order."
              className="text-3xl sm:text-4xl font-bold tracking-tight text-balance"
            />
          </Reveal>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
            <Reveal delay={0}>
              <SpotlightCard
                className="h-full border-t-[3px] border-t-primary p-7"
                spotlightColor="rgba(230, 90, 14, 0.12)"
              >
                <div className="flex items-center gap-3 mb-4">
                  <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <ShoppingBag className="h-5 w-5" />
                  </div>
                  <h3 className="text-xl font-bold tracking-tight">For Buying Companies</h3>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed text-balance">
                  Structure your procurement team with clear signing hierarchies and full accountability.
                </p>
                <ul className="mt-5 space-y-2.5 text-sm">
                  <CheckItem text="Create & PIN-sign RFQs with automatic supplier invitations" />
                  <CheckItem text="Compare sealed quotes fairly after deadline and award winners" />
                  <CheckItem text="Track orders, payment refs, disputes & baseline savings reports" />
                </ul>
              </SpotlightCard>
            </Reveal>

            <Reveal delay={100}>
              <SpotlightCard
                className="h-full border-t-[3px] border-t-success p-7"
                spotlightColor="rgba(21, 128, 61, 0.12)"
              >
                <div className="flex items-center gap-3 mb-4">
                  <div className="h-10 w-10 rounded-lg bg-success/12 text-success flex items-center justify-center shrink-0">
                    <Factory className="h-5 w-5" />
                  </div>
                  <h3 className="text-xl font-bold tracking-tight">For Suppliers &amp; Manufacturers</h3>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed text-balance">
                  Present your business as a verified vendor ready for enterprise procurement orders.
                </p>
                <ul className="mt-5 space-y-2.5 text-sm">
                  <CheckItem text="Publish product catalogs with tiered pricing & local origin tags" />
                  <CheckItem text="Submit sealed, PIN-signed proforma PDFs with custom prefixes" />
                  <CheckItem text="Respond to awards, update deliveries, confirm payments & earn reviews" />
                </ul>
              </SpotlightCard>
            </Reveal>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Reveal delay={0}>
              <FeatureCard
                icon={FileCheck2}
                title="Sealed RFQs & Fair Awards"
                desc="Quotes stay locked until deadline, then rank by comparable delivered total with PDF proformas."
              />
            </Reveal>
            <Reveal delay={90}>
              <FeatureCard
                icon={Lock}
                title="Security & 2FA Controls"
                desc="Bcrypt password & PIN hashing, admin 2FA OTP, licence checks, and immutable flagged audit logs."
              />
            </Reveal>
            <Reveal delay={180}>
              <FeatureCard
                icon={Building2}
                title="Orders, Disputes & Reports"
                desc="Pay-before and pay-after order flows, threaded disputes, supplier ratings, and CSV savings exports."
              />
            </Reveal>
          </div>
        </section>

        {/* How It Works — Clean Editorial Numbered Row */}
        <section id="process" className="border-y border-border/80 bg-muted/45">
          <div className="container mx-auto max-w-6xl px-4 py-18 sm:py-20">
            <Reveal className="max-w-2xl mb-12">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary mb-2">
                Full Lifecycle
              </p>
              <TextReveal
                as="h2"
                by="word"
                stagger={45}
                duration={620}
                text="From verified RFQ to closed order."
                className="text-3xl sm:text-4xl font-bold tracking-tight"
              />
            </Reveal>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <Reveal delay={0}>
                <StepColumn
                  step="01"
                  title="Verify & Invite"
                  desc="Companies pass TIN and licence checks, configure roles and 6-digit PINs, and auto-enroll by category."
                />
              </Reveal>
              <Reveal delay={100}>
                <StepColumn
                  step="02"
                  title="Quote & Award"
                  desc="Suppliers submit sealed proformas before deadline. Buyers compare totals side-by-side and award with PIN."
                />
              </Reveal>
              <Reveal delay={200}>
                <StepColumn
                  step="03"
                  title="Deliver & Measure"
                  desc="Track payments, deliveries, goods received, disputes, ratings, and baseline savings in live reports."
                />
              </Reveal>
            </div>
          </div>
        </section>

        {/* Deep Obsidian Telegram CTA with Libraries.dev BorderBeam */}
        <section id="telegram" className="container mx-auto max-w-6xl px-4 py-18 sm:py-20">
          <Reveal>
            <BorderBeamFrame colorVariant="sunset" size="md" duration={7} strength={0.75}>
            <div className="relative overflow-hidden rounded-2xl bg-brand-panel text-white shadow-xl">
              <div className="taf-stripe h-[3px] w-full" aria-hidden />
              <div className="p-8 sm:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
                <div className="max-w-xl">
                  <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-orange-300 mb-3">
                    <Send className="h-3.5 w-3.5" />
                    Telegram Mini App
                  </p>
                  <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-balance">
                    <TextReveal
                      as="span"
                      by="word"
                      stagger={40}
                      duration={600}
                      text="Your procurement desk, right inside Telegram."
                    />
                  </h2>
                  <p className="mt-3 text-stone-300 leading-relaxed text-balance">
                    Track open RFQs, awards waiting, orders, disputes, reports, and admin checks
                    directly inside Telegram with one-time login codes and instant alerts.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto shrink-0">
                  <a
                    href="https://t.me/tafprocurementbot"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full sm:w-auto"
                  >
                    <Button
                      size="lg"
                      className="group taf-btn-sheen w-full sm:w-auto h-12 px-6 bg-white text-stone-900 hover:bg-stone-100 font-semibold gap-2"
                    >
                      <Send className="h-4 w-4 text-primary transition-transform group-hover:translate-x-0.5" />
                      Launch @tafprocurementbot
                    </Button>
                  </a>
                  <Link href="/auth/register" className="w-full sm:w-auto no-underline hover:no-underline">
                    <Button
                      size="lg"
                      variant="outline"
                      className="w-full sm:w-auto h-12 px-6 border-white/25 bg-white/5 text-white hover:bg-white/15 hover:text-white font-semibold"
                    >
                      Create Account
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
            </BorderBeamFrame>
          </Reveal>
        </section>
      </main>

      <footer className="border-t border-border/80 bg-card">
        <div className="container mx-auto max-w-6xl px-4 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-muted-foreground">
          <TafLogo size={28} showWordmark />
          <div className="flex flex-wrap items-center justify-center gap-6 font-medium">
            <Link href="/terms" className="text-muted-foreground hover:text-foreground no-underline hover:no-underline">
              Terms
            </Link>
            <Link href="/privacy" className="text-muted-foreground hover:text-foreground no-underline hover:no-underline">
              Privacy
            </Link>
            <Link href="/contact" className="text-muted-foreground hover:text-foreground no-underline hover:no-underline">
              Contact
            </Link>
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
    <li className="flex items-start gap-2.5">
      <CheckCircle2 className="h-4 w-4 text-success shrink-0 mt-0.5" />
      <span className="text-foreground/90">{text}</span>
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
    <SpotlightCard className="h-full p-6" spotlightColor="rgba(230, 90, 14, 0.11)">
      <div className="h-9 w-9 rounded-lg bg-muted text-foreground flex items-center justify-center mb-4">
        <Icon className="h-4 w-4" />
      </div>
      <h3 className="font-bold text-base tracking-tight">{title}</h3>
      <p className="text-sm text-muted-foreground mt-1.5 leading-relaxed text-balance">{desc}</p>
    </SpotlightCard>
  )
}

function StepColumn({ step, title, desc }: { step: string; title: string; desc: string }) {
  return (
    <div className="group border-t-2 border-foreground/15 pt-5 transition-colors duration-300 hover:border-primary/60">
      <span className="step-index inline-block font-display text-3xl font-extrabold tracking-tight text-primary tabular-nums">
        {step}
      </span>
      <h3 className="font-bold text-lg tracking-tight mt-3">{title}</h3>
      <p className="text-sm text-muted-foreground mt-1.5 leading-relaxed text-balance">{desc}</p>
    </div>
  )
}
