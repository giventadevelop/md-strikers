import type { MetadataRoute } from 'next';
import { getApiBaseUrl, getAppUrlFromRequestHeaders, getTenantId } from '@/lib/env';
import { fetchWithJwtRetry } from '@/lib/proxyHandler';
import { loadFcUnitedHeaderLinks } from '@/lib/fcUnited/loadHeaderLinks';
import { fetchPublishedTournaments } from '@/lib/tournaments/publicTournamentsServer';

export const dynamic = 'force-dynamic';

/** Pages that always exist and carry the club's legal and contact details. */
const FIXED_PATHS = ['/', '/about', '/contacts', '/privacy', '/terms'];

type EventRow = { id?: number; isActive?: boolean };

async function activeEvents(): Promise<EventRow[]> {
  try {
    const tenant = encodeURIComponent(getTenantId());
    const res = await fetchWithJwtRetry(
      `${getApiBaseUrl()}/api/event-details?tenantId.equals=${tenant}&isActive.equals=true&sort=startDate,desc&size=200`,
      { cache: 'no-store' },
    );
    if (!res.ok) return [];
    const data = await res.json();
    const rows: EventRow[] = Array.isArray(data) ? data : Array.isArray(data?.content) ? data.content : [];
    return rows.filter((row) => row.id != null && row.isActive !== false);
  } catch {
    return [];
  }
}

/**
 * Sitemap built from what the site actually publishes: the server-built menu
 * (which already drops empty sections), active events, and published tournaments.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = (await getAppUrlFromRequestHeaders()).replace(/\/$/, '');
  const [nav, events, tournaments] = await Promise.all([
    loadFcUnitedHeaderLinks(),
    activeEvents(),
    fetchPublishedTournaments().catch(() => []),
  ]);

  const paths = new Set<string>(FIXED_PATHS);
  for (const item of nav) {
    if (item.href) paths.add(item.href.split('?')[0]);
    for (const child of item.children ?? []) paths.add(child.href.split('?')[0]);
  }
  // Detail route here is numeric (/events/[id] has no slug lookup on this site).
  for (const event of events) paths.add(`/events/${event.id}`);
  for (const tournament of tournaments) {
    if (tournament.slug) paths.add(`/tournaments/${tournament.slug}`);
  }

  return [...paths].map((path) => ({ url: `${origin}${path === '/' ? '' : path}` || origin }));
}
