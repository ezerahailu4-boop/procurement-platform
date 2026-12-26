import type { Metadata } from 'next'
import { Link } from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { PublicPageShell } from '@/components/layout/public-page-shell'
import { Send, Building2, ShieldCheck, ArrowRight } from 'lucide-react'

export const metadata: Metadata = {
  title: 'Contact & Support',
  description: 'Reach TAF Procurement support for onboarding, trade licence verification, or technical assistance.',
}

export default function ContactPage() {
  return (
    <PublicPageShell
      eyebrow="Support"
      title="Contact TAF Procurement"
      subtitle="Need help verifying your company, renewing a trade licence, or onboarding your procurement team?"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Card className="border-primary/25">
          <CardContent className="p-6 space-y-3">
            <div className="h-10 w-10 rounded-lg bg-info/12 text-info flex items-center justify-center">
              <Send className="h-5 w-5" />
            </div>
            <h2 className="text-base font-bold text-foreground">Telegram Bot &amp; Mini App</h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Connect with <strong>@tafprocurementbot</strong> for instant alerts, account status checks, and mobile access.
            </p>
            <a
              href="https://t.me/tafprocurementbot"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block pt-1"
            >
              <Button variant="outline" size="sm" className="gap-1.5">
                Open @tafprocurementbot <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </a>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 space-y-3">
            <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <Building2 className="h-5 w-5" />
            </div>
            <h2 className="text-base font-bold text-foreground">Company Verification</h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              If your registration needs corrections or was rejected, sign in with your registered email to resubmit updated documents inline.
            </p>
            <Link href="/auth/login" className="inline-block pt-1 no-underline hover:no-underline">
              <Button variant="outline" size="sm" className="gap-1.5">
                Go to Sign In <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>

      <Card className="bg-muted/35">
        <CardContent className="p-6 flex items-start gap-3">
          <div className="h-9 w-9 rounded-lg bg-success/12 text-success flex items-center justify-center shrink-0 mt-0.5">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-foreground">Security &amp; PIN Support</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Never share your password or 6-digit signing PIN over chat or email. If you forgot your password, use{' '}
              <Link href="/auth/forgot-password" className="text-primary font-semibold underline">
                Forgot password
              </Link>
              . To reset a signing PIN, sign in and open <strong>Settings → Security → Forgot / Reset PIN</strong>.
            </p>
          </div>
        </CardContent>
      </Card>
    </PublicPageShell>
  )
}
