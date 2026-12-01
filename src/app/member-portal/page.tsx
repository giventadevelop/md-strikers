import { Metadata } from 'next';
import MembersPortalContent from '@/components/membership/MembersPortalContent';

export const metadata: Metadata = {
  title: 'Members',
  description: 'Members area: your membership and member-only content.',
};

export default function MemberPortalPage() {
  return (
    <main className="min-h-[60vh] py-8">
      <MembersPortalContent />
    </main>
  );
}
