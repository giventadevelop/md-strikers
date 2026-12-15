import 'server-only';
import type { EventDetailsDTO } from '@/types';
import { getApiBaseUrl, getTenantId } from '@/lib/env';
import { fetchWithJwtRetry } from '@/lib/proxyHandler';

/**
 * One public event for the server-rendered detail page.
 * - `null`: backend unreachable; the client page fetches it again.
 * - `'missing'`: no such event for this club, or it was set inactive (page answers 404).
 */
export async function fetchPublicEventServer(id: string): Promise<EventDetailsDTO | null | 'missing'> {
  if (!/^\d+$/.test(id)) return 'missing';
  try {
    const res = await fetchWithJwtRetry(`${getApiBaseUrl()}/api/event-details/${id}`, { cache: 'no-store' });
    if (res.status === 404) return 'missing';
    if (!res.ok) return null;
    const event = (await res.json()) as EventDetailsDTO;
    if (!event || event.id == null) return 'missing';
    if (event.tenantId && event.tenantId !== getTenantId()) return 'missing';
    if (event.isActive === false) return 'missing';
    return event;
  } catch (error) {
    console.error('[fetchPublicEventServer]', error);
    return null;
  }
}

export function eventSummary(event: EventDetailsDTO, max = 160): string {
  const text = `${event.caption || event.description || ''}`.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
