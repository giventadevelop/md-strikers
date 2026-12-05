import type { Metadata } from 'next';
import { SponsorDetailPage, sponsorMetadata } from '@adwiise/site-features/sponsors';
import EventFlowShell from '@/components/EventFlowShell';
import SiteFeaturesUI from '@/components/site-features/SiteFeaturesUI';
import { sfBackend } from '@/lib/site-features/backend';
import '@adwiise/site-features/styles.css';
import '@/styles/site-features-theme.css';

export const dynamic = 'force-dynamic';

type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  return sponsorMetadata(sfBackend, params);
}

/** /sponsors/[id]: data and layout come from @adwiise/site-features/sponsors. */
export default function Page({ params }: { params: Params }) {
  return (
    <EventFlowShell title="Sponsors" kicker="Partners">
      <div className="md-ev-wrap md-sf-body">
        <SiteFeaturesUI>
          <SponsorDetailPage params={params} backend={sfBackend} />
        </SiteFeaturesUI>
      </div>
    </EventFlowShell>
  );
}
