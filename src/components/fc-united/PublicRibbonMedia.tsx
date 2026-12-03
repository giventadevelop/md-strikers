import Image from 'next/image';
import { PUBLIC_RIBBON_IMAGE } from '@/lib/publicRibbonImage';

/**
 * Shared ribbon photo for the navy gradient heroes (Events, Sponsors, Team, …).
 * Put it first inside a hero that also has the `md-ribbon-host` class; the
 * photo sits under the hero copy and is toned into the hero's navy gradient.
 */
export function PublicRibbonMedia() {
  return (
    <Image
      src={PUBLIC_RIBBON_IMAGE}
      alt=""
      aria-hidden
      fill
      priority
      sizes="100vw"
      className="md-ribbon-media"
    />
  );
}
