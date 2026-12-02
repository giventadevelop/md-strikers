import { isUpcomingEventStartDate } from '@/lib/homepage/homepageEventBands';

export type BandEvent = {
  key: string;
  title: string;
  src: string;
  /** YYYY-MM-DD */
  startDate: string;
  dateTime: string;
  venue: string;
  isFeatured: boolean;
  isTicketed: boolean;
  registrationUrl?: string;
  href: string;
};

/**
 * Upcoming only (never past): ticketed featured → any featured →
 * first ticketed → first upcoming (by start date).
 */
export function pickOnSaleEvent(events: BandEvent[]): BandEvent | null {
  const upcoming = events
    .filter((event) => isUpcomingEventStartDate(event.startDate))
    .sort((a, b) => a.startDate.localeCompare(b.startDate));

  return (
    upcoming.find((event) => event.isFeatured && event.isTicketed) ??
    upcoming.find((event) => event.isFeatured) ??
    upcoming.find((event) => event.isTicketed) ??
    upcoming[0] ??
    null
  );
}
