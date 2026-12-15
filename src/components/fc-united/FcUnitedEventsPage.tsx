import type { EventsCatalogPage } from './ApiServerActions';
import { fcPublicShell } from './fcUnitedFonts';
import { FcUnitedEventsCatalogClient } from './FcUnitedEventsCatalogClient';
import { FcUnitedFooter } from './FcUnitedFooter';
import { FcUnitedHeader } from './FcUnitedHeader';
import { PublicRibbonMedia } from '@/components/fc-united/PublicRibbonMedia';

export default function FcUnitedEventsPage({
  initialEvents,
  initialTotal,
  initialShowPast = false,
}: {
  initialEvents: EventsCatalogPage['events'];
  initialTotal: number;
  initialShowPast?: boolean;
}) {
  return (
    <div className={fcPublicShell}>
      <FcUnitedHeader active="events" />
      <main className="md-ev">
        <div className="md-ev-hero md-ribbon-host" aria-label="Events">
          <PublicRibbonMedia />
          <div className="md-ev-wrap">
            <p className="md-ev-kicker"><span />Calendar</p>
            <h1>All Events</h1>
            <p>Tickets, registration and the whole schedule in one place.</p>
          </div>
        </div>
        <FcUnitedEventsCatalogClient initialEvents={initialEvents} initialTotal={initialTotal} initialShowPast={initialShowPast} />
      </main>
      <FcUnitedFooter />
    </div>
  );
}
