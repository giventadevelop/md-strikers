import { tournamentMenuLabel, type SfTournament } from '@adwiise/site-features/sports';

/**
 * Tournament display helpers (safe in client components). Loaders: ./publicTournamentsServer.ts.
 * Filters and the header-menu rule are shared via @adwiise/site-features/sports.
 */
export type PublicTournament = SfTournament;

/** Club photo used when a published tournament has no hero image. */
export const TOURNAMENT_FALLBACK_IMAGE = '/images/md_strikers_media/gallery/mdstrikers_com/capital-2024.jpg';

export function tournamentImage(tournament: Pick<PublicTournament, 'heroImageUrl'>): string {
  const hero = tournament.heroImageUrl?.trim();
  return hero || TOURNAMENT_FALLBACK_IMAGE;
}

/** Menu item. The short label is unique per tenant and is not built from a year. */
export const menuLabel = tournamentMenuLabel;
