import { fcPublicShell } from './fcUnitedFonts';
import { FcUnitedFooter } from './FcUnitedFooter';
import { FcUnitedHeader } from './FcUnitedHeader';
import { FcUnitedTournamentsCatalogClient } from './FcUnitedTournamentsCatalogClient';
import { PublicRibbonMedia } from '@/components/fc-united/PublicRibbonMedia';
import { fetchPublishedTournaments } from '@/lib/tournaments/publicTournamentsServer';

/** Sports-tenant tournament catalog in the Claude calendar layout. */
export default async function FcUnitedTournamentsPage() {
  const tournaments = await fetchPublishedTournaments().catch(() => undefined);
  return (
    <div className={fcPublicShell}>
      <FcUnitedHeader active="tournaments" />
      <main className="md-tn">
        <div className="md-tn-hero md-ribbon-host" aria-label="Tournaments">
          <PublicRibbonMedia />
          <div className="md-tn-wrap">
            <p className="md-tn-kicker"><span />Club calendar</p>
            <h1>All Tournaments</h1>
            <p>Every published tournament for this club, then the full tournament page.</p>
          </div>
        </div>
        <FcUnitedTournamentsCatalogClient initialTournaments={tournaments} />
      </main>
      <FcUnitedFooter />
    </div>
  );
}
