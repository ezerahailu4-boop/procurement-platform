import type { MetadataRoute } from 'next'

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://procurement-platform-blush.vercel.app'

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = ['', '/auth/login', '/auth/register', '/terms', '/privacy', '/contact']
  return routes.map((route) => ({
    url: `${BASE_URL}${route}`,
    changeFrequency: route === '' ? 'weekly' : 'monthly',
    priority: route === '' ? 1 : 0.6,
  }))
}
