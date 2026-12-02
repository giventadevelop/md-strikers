import { fcPublicShell } from '@/components/fc-united/fcUnitedFonts';
import { FcUnitedFooter } from '@/components/fc-united/FcUnitedFooter';
import { FcUnitedHeader } from '@/components/fc-united/FcUnitedHeader';

/**
 * Club shell for event detail and child flows (register, checkout, tickets, …).
 * Catalog `/events` keeps its own page-level shell; this covers `/events/[id]…`.
 */
export default function EventDetailLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={fcPublicShell}>
      <FcUnitedHeader active="events" />
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      <FcUnitedFooter />
    </div>
  );
}
