import { isUpcomingEventStartDate } from '@/lib/homepage/homepageEventBands';

export type BandEvent = {
  key: string;
  title: string;
  /** Real event media only; null when no usable image (never a stock placeholder). */
  src: string | null;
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
 * Upcoming only (never past): ticketed featured with image → any featured with image →
 * first ticketed with image → first upcoming with image → same order without requiring image.
 */
export function pickOnSaleEvent(events: BandEvent[]): BandEvent | null {
  const upcoming = events
    .filter((event) => isUpcomingEventStartDate(event.startDate))
    .sort((a, b) => a.startDate.localeCompare(b.startDate));

  const withImage = upcoming.filter((event) => !!event.src);
  const pool = withImage.length > 0 ? withImage : upcoming;

  return (
    pool.find((event) => event.isFeatured && event.isTicketed) ??
    pool.find((event) => event.isFeatured) ??
    pool.find((event) => event.isTicketed) ??
    pool[0] ??
    null
  );
}
