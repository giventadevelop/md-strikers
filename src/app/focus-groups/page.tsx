import type { Metadata } from 'next';
import { FocusGroupsList } from '@adwiise/site-features/focus-groups';
import EventFlowShell from '@/components/EventFlowShell';
import SiteFeaturesUI from '@/components/site-features/SiteFeaturesUI';
import { sfBackend } from '@/lib/site-features/backend';
import '@adwiise/site-features/styles.css';
import '@/styles/site-features-theme.css';

export const metadata: Metadata = {
  title: 'Focus Groups',
  description: 'Maryland Strikers focus groups and their upcoming activities.',
};

export const dynamic = 'force-dynamic';

/** Data, search and paging come from @adwiise/site-features/focus-groups. */
export default function FocusGroupsPage() {
  return (
    <EventFlowShell title="Focus Groups" kicker="Club circles">
      <div className="md-ev-wrap md-sf-body">
        <SiteFeaturesUI>
          <FocusGroupsList backend={sfBackend} />
        </SiteFeaturesUI>
      </div>
    </EventFlowShell>
  );
}
