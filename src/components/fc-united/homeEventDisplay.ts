import type { EventDetailsDTO } from '@/types';
import { BUNDLED_EMERGENCY_HERO_IMAGE } from '@/lib/hero/defaultHeroImages';
import { resolveRegisterTarget } from '@/lib/eventcube/utils';
import { eventAdmissionLabel, isUpcomingEventStartDate } from '@/lib/homepage/homepageEventBands';
import type { SpotlightItem } from './EventSpotlightSection';
import type { BandEvent } from './onSaleEvent';
import { formatTimeRange } from '@/lib/events/formatClockTime';

/** Stock hero used only when no real event media exists (same as the homepage hero fallback). */
export const DEFAULT_EVENT_IMAGE = BUNDLED_EMERGENCY_HERO_IMAGE;

export type EventWithImage = { event: EventDetailsDTO; imageUrl?: string | null };

export function isUsableEventImage(url: string | null | undefined): url is string {
  if (!url || !url.trim()) return false;
  const path = url.split('?')[0].toLowerCase();
  return !path.endsWith('default_placeholder_hero_image.jpeg')
    && !path.endsWith(BUNDLED_EMERGENCY_HERO_IMAGE.toLowerCase());
}

export function formatEventDate(dateString?: string, timezone?: string): string {
  if (!dateString) return '';
  try {
    return new Date(`${dateString}T12:00:00`).toLocaleDateString('en-US', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: timezone || undefined,
    });
  } catch {
    return dateString;
  }
}

function formatEventTime(startTime?: string, endTime?: string, timezone?: string, startDate?: string): string {
  return formatTimeRange(startTime, endTime, timezone, startDate);
}

export function eventHref(event: EventDetailsDTO): string {
  return event.id ? `/events/${event.id}` : '/events';
}

function plainText(html: string | undefined, max: number): string {
  const text = (html || '').replace(/<[^>]+>/g, '').trim();
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** Past → View event; ticketed → Get tickets; registration → Register; else View event. */
function primaryAction(event: EventDetailsDTO): SpotlightItem['primary'] {
  if (!isUpcomingEventStartDate(event.startDate)) return { label: 'View event', href: eventHref(event) };
  if (eventAdmissionLabel(event) === 'Ticketed') return { label: 'Get tickets', href: eventHref(event) };
  const register = resolveRegisterTarget(event);
  if (register) return { label: 'Register', href: register.href, external: register.kind === 'external' };
  return { label: 'View event', href: eventHref(event) };
}

export function eventToSpotlightItem({ event, imageUrl }: EventWithImage, label: string): SpotlightItem {
  const details = [
    { label: 'Date', value: formatEventDate(event.startDate, event.timezone) },
    { label: 'Time', value: formatEventTime(event.startTime, event.endTime, event.timezone, event.startDate) },
    { label: 'Venue', value: event.location?.trim() || '' },
    {
      label: 'Admission',
      value: `${eventAdmissionLabel(event)}${event.isRegistrationRequired ? ' · registration required' : ''}`,
    },
  ].filter((row) => row.value);

  return {
    key: `event-${event.id ?? event.title}`,
    label,
    title: event.title,
    description: plainText(event.description, 220),
    image: isUsableEventImage(imageUrl) ? imageUrl : null,
    details,
    primary: primaryAction(event),
    secondary: { label: 'All events', href: '/events' },
  };
}

export function eventToBandEvent({ event, imageUrl }: EventWithImage, isFeatured: boolean): BandEvent {
  const isTicketed = eventAdmissionLabel(event) === 'Ticketed';
  return {
    key: `event-${event.id ?? event.title}`,
    title: event.title,
    src: isUsableEventImage(imageUrl) ? imageUrl : null,
    startDate: event.startDate,
    dateTime: [formatEventDate(event.startDate, event.timezone), formatEventTime(event.startTime, event.endTime, event.timezone, event.startDate)]
      .filter(Boolean)
      .join(' · '),
    venue: event.location?.trim() || '',
    isFeatured,
    isTicketed,
    registrationUrl: isTicketed ? undefined : resolveRegisterTarget(event)?.href,
    href: eventHref(event),
  };
}
