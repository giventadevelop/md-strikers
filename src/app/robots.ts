import type { MetadataRoute } from 'next';
import { getAppUrlFromRequestHeaders } from '@/lib/env';

export const dynamic = 'force-dynamic';

/** Keep account, checkout and leftover template routes out of search; point crawlers at the sitemap. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const origin = (await getAppUrlFromRequestHeaders()).replace(/\/$/, '');
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/admin', '/dashboard', '/profile', '/settings', '/tasks', '/sign-in', '/sign-up', '/api/',
          '/pricing', '/polls', '/focus-groups', '/browse-events', '/member-portal', '/creator-analytics',
          '/events/*/checkout', '/events/*/tickets', '/events/*/register', '/events/*/manual-checkout',
        ],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
  };
}
