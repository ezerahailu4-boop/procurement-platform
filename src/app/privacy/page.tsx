import type { Metadata } from 'next'
import { PublicPageShell } from '@/components/layout/public-page-shell'

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'How TAF Procurement collects, protects, and retains business and user account data.',
}

export default function PrivacyPage() {
  return (
    <PublicPageShell
      eyebrow="Legal"
      title="Privacy Policy"
      subtitle="How we safeguard your company records, trade documents, signatures, and sealed bidding data."
    >
      <section className="space-y-2">
        <h2 className="text-lg font-bold tracking-tight text-foreground">1. Information We Collect</h2>
        <p className="text-muted-foreground">
          We store company registration details (name, TIN, city, address, trade licence documents, stamp image, and supplier storefront terms), team member profiles (name, email, role, phone, signature image), product listings, RFQs, quotations, and optional Telegram linking IDs.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold tracking-tight text-foreground">2. Security &amp; Access Isolation</h2>
        <p className="text-muted-foreground">
          Passwords and 6-digit PINs are hashed with bcrypt and never stored or transmitted in plaintext. Company data is strictly isolated per tenant, session cookies are cryptographically signed, and Telegram alerts never contain PINs or sealed quotation prices.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold tracking-tight text-foreground">3. Sealed Quotation Confidentiality</h2>
        <p className="text-muted-foreground">
          Quotation amounts, item breakdowns, and quotation PDFs are withheld server-side from buyers and platform administrators until the corresponding RFQ deadline passes.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold tracking-tight text-foreground">4. Retention &amp; Audit Logs</h2>
        <p className="text-muted-foreground">
          Operational activity logs are retained for 60 days by default and purged automatically afterward. Uploaded trade documents, signatures, and PDF snapshots attached to signed RFQs and quotations are retained for procurement auditability.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold tracking-tight text-foreground">5. Contact &amp; Data Requests</h2>
        <p className="text-muted-foreground">
          Authorized company administrators may request profile corrections, document updates, or account deactivation through our Contact page or via verified support channels.
        </p>
      </section>
    </PublicPageShell>
  )
}
