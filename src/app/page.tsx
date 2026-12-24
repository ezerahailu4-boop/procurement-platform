import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Building2, ShieldCheck, Users, Send, ArrowRight } from 'lucide-react'

export default function HomePage() {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="border-b bg-background/95 backdrop-blur">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-primary" />
            <span className="font-bold text-lg tracking-tight">Procurement Platform</span>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/auth/login">
              <Button variant="outline" size="sm">Sign in</Button>
            </Link>
            <Link href="/auth/register">
              <Button size="sm">Register Company</Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="container mx-auto px-4 py-20 text-center max-w-3xl">
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
            B2B procurement built for verified buyers and suppliers
          </h1>
          <p className="mt-6 text-lg text-muted-foreground">
            Register your company, verify trade licences, manage team roles and signing rules,
            and stay updated through Telegram — all from one platform.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link href="/auth/register">
              <Button size="lg" className="gap-2">
                Get Started
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/auth/login">
              <Button variant="outline" size="lg">
                Sign In to Workspace
              </Button>
            </Link>
          </div>
        </section>

        <section className="container mx-auto px-4 pb-20">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card>
              <CardHeader>
                <Building2 className="h-8 w-8 text-primary mb-2" />
                <CardTitle>Verified Companies</CardTitle>
                <CardDescription>
                  Every buyer and supplier is reviewed by platform admins with trade licence validation.
                </CardDescription>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                Keep your company profile, TIN, and supplier capabilities accurate and trusted.
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <Users className="h-8 w-8 text-primary mb-2" />
                <CardTitle>Role-Based Teams</CardTitle>
                <CardDescription>
                  Invite purchasers, signers, and selectors with granular permissions and PIN security.
                </CardDescription>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                Every sensitive action is tracked in an auditable activity log with user, channel, and IP.
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <Send className="h-8 w-8 text-primary mb-2" />
                <CardTitle>Telegram Integration</CardTitle>
                <CardDescription>
                  Connect accounts via one-time codes and use the Telegram Mini App on the go.
                </CardDescription>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                Receive instant account alerts and check status directly inside Telegram.
              </CardContent>
            </Card>
          </div>
        </section>
      </main>

      <footer className="border-t py-6 text-center text-sm text-muted-foreground">
        Procurement Platform
      </footer>
    </div>
  )
}
