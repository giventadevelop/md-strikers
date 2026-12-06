import type { LastMatchCard } from './ApiServerActions';

/** Calendar day for "today" in the local timezone (YYYY-MM-DD). */
export function localIsoToday(now = new Date()): string {
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${mm}-${dd}`;
}

/**
 * Parse last_matches.match_date_label values such as "October 24, 2026".
 * Returns YYYY-MM-DD, or null when the label cannot be parsed.
 */
export function parseMatchDateLabel(label: string): string | null {
  const trimmed = label.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  const mm = String(parsed.getMonth() + 1).padStart(2, '0');
  const dd = String(parsed.getDate()).padStart(2, '0');
  return `${parsed.getFullYear()}-${mm}-${dd}`;
}

/**
 * Treat a fixture as past when its date label is before today, even if
 * match_kind in the database is still UPCOMING.
 */
export function effectiveMatchKind(
  match: Pick<LastMatchCard, 'matchKind' | 'date'>,
  today = localIsoToday(),
): 'PAST' | 'UPCOMING' {
  const iso = parseMatchDateLabel(match.date);
  if (iso && iso < today) return 'PAST';
  return match.matchKind === 'UPCOMING' ? 'UPCOMING' : 'PAST';
}

export function isUpcomingMatch(match: Pick<LastMatchCard, 'matchKind' | 'date'>, today = localIsoToday()): boolean {
  return effectiveMatchKind(match, today) === 'UPCOMING';
}
