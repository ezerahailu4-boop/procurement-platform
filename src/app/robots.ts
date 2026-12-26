import type { MetadataRoute } from 'next'

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://procurement-platform-blush.vercel.app'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/auth/login', '/auth/register', '/terms', '/privacy', '/contact'],
        disallow: ['/api/', '/dashboard', '/products', '/supplier', '/rfqs', '/quotations', '/users', '/companies', '/settings', '/notifications', '/telegram-link', '/tma'],
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
  }
}
