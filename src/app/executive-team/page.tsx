import type { Metadata } from 'next';
import { ExecutiveTeam } from '@adwiise/site-features/team';
import EventFlowShell from '@/components/EventFlowShell';
import SiteFeaturesUI from '@/components/site-features/SiteFeaturesUI';
import { sfBackend } from '@/lib/site-features/backend';
import '@adwiise/site-features/styles.css';
import '@/styles/site-features-theme.css';

export const metadata: Metadata = {
  title: 'Executive Team',
  description: 'Maryland Strikers organization committee — the executive team that runs the club.',
};

export const dynamic = 'force-dynamic';

/** Data, paging and the profile dialog come from @adwiise/site-features/team. */
export default function ExecutiveTeamPage() {
  return (
    <EventFlowShell title="Executive Team" kicker="Club leadership">
      <div className="md-ev-wrap md-sf-body">
        <SiteFeaturesUI>
          <ExecutiveTeam
            backend={sfBackend}
            heading="Organization committee"
            placeholderImage="/images/User_profile_loading.webp"
            intro="The volunteers who run the club, its teams and its events."
          />
        </SiteFeaturesUI>
      </div>
    </EventFlowShell>
  );
}
