import type { Metadata } from 'next'
import { Inter, Plus_Jakarta_Sans } from 'next/font/google'
import { Toaster } from '@/components/ui/toaster'
import './globals.css'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })
const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-display',
})

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://procurement-platform-blush.vercel.app'

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: {
    default: 'TAF Procurement Platform — Verified B2B Procurement',
    template: '%s | TAF Procurement',
  },
  description:
    'Verified B2B procurement platform connecting buyers with manufacturers and wholesalers — product catalogs, PIN-signed RFQs, sealed quotations, and Telegram alerts.',
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: APP_URL,
    siteName: 'TAF Procurement',
    title: 'TAF Procurement Platform — Verified B2B Procurement',
    description:
      'Onboard verified buyers and suppliers with trade licence checks, PIN-signed RFQs, sealed quotations, and instant Telegram updates.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'TAF Procurement Platform',
    description:
      'Verified B2B procurement with product catalogs, PIN-signed RFQs, sealed quotations, and Telegram alerts.',
  },
}

const THEME_INIT_SCRIPT = `
(function () {
  try {
    var saved = localStorage.getItem('theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (saved === 'dark' || (!saved && prefersDark)) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
})();
`

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${plusJakarta.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans antialiased min-h-screen bg-background text-foreground">
        {children}
        <Toaster />
      </body>
    </html>
  )
}
