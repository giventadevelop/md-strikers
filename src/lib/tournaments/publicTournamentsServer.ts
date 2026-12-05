import 'server-only';
import { loadFeaturedTournament, loadPublishedTournaments, loadTournamentBySlug } from '@adwiise/site-features/sports';
import { sfBackend } from '@/lib/site-features/backend';
import type { PublicTournament } from './publicTournaments';

/** Published tournaments of this tenant (rules shared via @adwiise/site-features/sports). */
export function fetchPublishedTournaments(): Promise<PublicTournament[]> {
  return loadPublishedTournaments(sfBackend);
}

export function fetchFeaturedTournament(): Promise<PublicTournament | null> {
  return loadFeaturedTournament(sfBackend);
}

export function fetchTournamentBySlug(slug: string): Promise<PublicTournament | null> {
  return loadTournamentBySlug(sfBackend, slug);
}
