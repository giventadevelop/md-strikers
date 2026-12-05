import type { Metadata } from 'next';
import EventFlowShell from '@/components/EventFlowShell';
import { fetchEventsForMonthServer } from './ApiServerActions';
import CalendarClient from './CalendarClient';

export const metadata: Metadata = {
  title: 'Event Calendar',
  description: 'Maryland Strikers events by month, week and day.',
};

export const dynamic = 'force-dynamic';

/** The shared calendar from @adwiise/site-features/calendar inside this site's event ribbon. */
export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const today = new Date();
  const dateParam = typeof sp?.date === 'string' ? sp.date : undefined;
  const parsed = dateParam ? new Date(dateParam) : null;
  const initialDate = parsed && !Number.isNaN(parsed.getTime()) ? parsed : today;
  const year = initialDate.getFullYear();
  const month = initialDate.getMonth() + 1;
  const focusGroup = typeof sp?.focusGroup === 'string' ? sp.focusGroup : undefined;
  const view = sp?.view === 'week' || sp?.view === 'day' ? sp.view : 'month';
  const initialEvents = await fetchEventsForMonthServer(year, month, focusGroup);

  return (
    <EventFlowShell title="Event Calendar" kicker="Club schedule">
      <div className="md-ev-wrap md-sf-body">
        <CalendarClient
          initialEvents={initialEvents}
          initialYear={year}
          initialMonth={month}
          focusGroup={focusGroup}
          initialView={view}
          initialDate={initialDate}
        />
      </div>
    </EventFlowShell>
  );
}
