import type { Metadata } from 'next'
import { PublicPageShell } from '@/components/layout/public-page-shell'

export const metadata: Metadata = {
  title: 'Terms of Service',
  description: 'Terms governing use of the TAF Procurement Platform by verified buyers and suppliers.',
}

export default function TermsPage() {
  return (
    <PublicPageShell
      eyebrow="Legal"
      title="Terms of Service"
      subtitle="Clear operating rules for verified buying organizations and suppliers using TAF Procurement."
    >
      <section className="space-y-2">
        <h2 className="text-lg font-bold tracking-tight text-foreground">1. Company Verification &amp; Licences</h2>
        <p className="text-muted-foreground">
          Every organization must register with accurate business details, a valid Tax Identification Number (TIN), and an authentic trade licence. Companies with expired licences may be restricted from creating new RFQs or submitting new quotations until renewed documents are approved.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold tracking-tight text-foreground">2. Accounts, Roles &amp; Signing PINs</h2>
        <p className="text-muted-foreground">
          Account holders are responsible for keeping passwords and 6-digit approval PINs confidential. Actions signed with your PIN—including RFQ approvals and quotation submissions—are recorded with timestamped signature and company stamp snapshots. Five consecutive wrong PIN attempts lock signing for 15 minutes.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold tracking-tight text-foreground">3. Sealed Quotations &amp; Fair Bidding</h2>
        <p className="text-muted-foreground">
          Quotations submitted in response to an open RFQ remain strictly sealed until the Addis Ababa (EAT) deadline passes. Neither buyers nor platform administrators can access quotation prices, line totals, or PDFs before close. Late submissions, edits, and withdrawals after the deadline are refused automatically.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold tracking-tight text-foreground">4. Product Listings &amp; Pricing Accuracy</h2>
        <p className="text-muted-foreground">
          Suppliers are responsible for maintaining accurate stock status, volume price tiers, VAT treatment, delivery fees, and price validity dates. Editing a signed RFQ clears existing signatures and returns it to draft unless only the deadline is extended.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold tracking-tight text-foreground">5. Audit Trail &amp; Suspension</h2>
        <p className="text-muted-foreground">
          Security-relevant actions across web and Telegram are recorded in company audit logs for accountability. TAF Procurement reserves the right to suspend accounts that submit fraudulent documents, manipulate bidding, or misuse the platform.
        </p>
      </section>
    </PublicPageShell>
  )
}
