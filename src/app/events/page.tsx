import FcUnitedEventsPage from '@/components/fc-united/FcUnitedEventsPage';
import { fetchEventsCatalogPageServer } from '@/components/fc-united/ApiServerActions';

/** Dynamic events catalog from event_details (Future/Past toggle, search, date filters). */
export const dynamic = 'force-dynamic';

export default async function EventsPage() {
  const upcoming = await fetchEventsCatalogPageServer();
  if (upcoming.events.length > 0) {
    return <FcUnitedEventsPage initialEvents={upcoming.events} initialTotal={upcoming.totalCount} />;
  }
  // Nothing upcoming: open on Past events so the first HTML still lists the club's events.
  const past = await fetchEventsCatalogPageServer(true);
  return <FcUnitedEventsPage initialEvents={past.events} initialTotal={past.totalCount} initialShowPast={past.events.length > 0} />;
}
