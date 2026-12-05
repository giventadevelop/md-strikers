import type { Metadata } from 'next';
import { SponsorsList } from '@adwiise/site-features/sponsors';
import EventFlowShell from '@/components/EventFlowShell';
import SiteFeaturesUI from '@/components/site-features/SiteFeaturesUI';
import { sfBackend } from '@/lib/site-features/backend';
import '@adwiise/site-features/styles.css';
import '@/styles/site-features-theme.css';

export const metadata: Metadata = {
  title: 'Sponsors',
  description: 'Maryland Strikers sponsors and club partners.',
};

export const dynamic = 'force-dynamic';

/** Data, search and paging come from @adwiise/site-features/sponsors. */
export default function SponsorsPage() {
  return (
    <EventFlowShell title="Sponsors" kicker="Partners">
      <div className="md-ev-wrap md-sf-body">
        <SiteFeaturesUI>
          <SponsorsList backend={sfBackend} />
        </SiteFeaturesUI>
      </div>
    </EventFlowShell>
  );
}
