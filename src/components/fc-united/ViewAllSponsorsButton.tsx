'use client';

import Link from 'next/link';
import { cn } from '@/lib/utils';
import { PitchArrow, pitchButton } from './pitchUi';

/** Homepage “See All Sponsors” control — real link so right-click offers Open link in new tab. */
export function ViewAllSponsorsButton({ className }: { className?: string }) {
  return (
    <Link
      href="/sponsors"
      className={cn(pitchButton.primaryOnLight, 'group', className)}
      title="See All Sponsors"
      aria-label="See All Sponsors"
    >
      See All Sponsors
      <PitchArrow />
    </Link>
  );
}
