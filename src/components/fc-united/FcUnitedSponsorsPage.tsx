import { fcPublicShell } from './fcUnitedFonts';
import { FcUnitedFooter } from './FcUnitedFooter';
import { FcUnitedHeader } from './FcUnitedHeader';
import { FcUnitedSponsorsCatalogClient } from './FcUnitedSponsorsCatalogClient';
import { PublicRibbonMedia } from '@/components/fc-united/PublicRibbonMedia';

export default function FcUnitedSponsorsPage() {
  return (
    <div className={fcPublicShell}>
      <FcUnitedHeader active="sponsors" />
      <main className="md-sp">
        <div className="md-sp-hero md-ribbon-host" aria-label="Sponsors">
          <PublicRibbonMedia />
          <div className="md-sp-wrap">
            <p className="md-sp-kicker"><span />Partners</p>
            <h1>Sponsors</h1>
            <p>Businesses that support the club and its programs.</p>
          </div>
        </div>
        <FcUnitedSponsorsCatalogClient />
      </main>
      <FcUnitedFooter />
    </div>
  );
}
