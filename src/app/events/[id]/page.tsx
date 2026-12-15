import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import EventDetailsClient from './EventDetailsClient';
import { eventSummary, fetchPublicEventServer } from '@/lib/events/publicEventServer';

export const dynamic = 'force-dynamic';

type Params = { id: string } | Promise<{ id: string }>;

async function resolveId(params: Params): Promise<string> {
  const resolved = typeof (params as Promise<{ id: string }>).then === 'function' ? await params : (params as { id: string });
  return `${resolved.id}`;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const event = await fetchPublicEventServer(await resolveId(params));
  if (!event || event === 'missing') return { title: 'Event' };
  const description = eventSummary(event);
  return { title: event.title, ...(description ? { description } : {}) };
}

/**
 * Server-renders the event so its title, date, venue and description are in the
 * first HTML response; the client component then loads media, sponsors and contacts.
 */
export default async function EventDetailsPage({ params }: { params: Params }) {
  const event = await fetchPublicEventServer(await resolveId(params));
  if (event === 'missing') notFound();
  return <EventDetailsClient initialEvent={event} />;
}
