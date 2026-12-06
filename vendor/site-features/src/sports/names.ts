/** Filename labels left on team_members.title after a photo import, e.g. "Player 4-01". */
export function isFilenamePlayerLabel(title: string): boolean {
  return /^player\s+\d+(?:-\d+)?$/i.test(title.trim());
}

export function publicPlayerName(member: {
  title?: string | null;
  firstName?: string | null;
  lastName?: string | null;
}): string {
  const joined = [member.firstName, member.lastName]
    .map((part) => part?.trim() || '')
    .filter(Boolean)
    .join(' ')
    .trim();
  const titled = member.title?.trim() || '';
  if (joined && (!titled || isFilenamePlayerLabel(titled))) return joined;
  return titled || joined || 'Player';
}

/** Bare honorifics are not public role titles (e.g. committee title "Mr"). */
const HONORIFIC_ONLY = /^(mr|mrs|ms|miss|dr|sir|madam|mister)\.?$/i;

/** Keyboard-mash, "test bio", honorifics, and pagination-test sentences are not public copy. */
export function isPlaceholderCopy(value?: string | null): boolean {
  const text = (value || '').trim();
  if (!text) return false;
  if (/pagination test/i.test(text) || /^test bio$/i.test(text)) return true;
  if (HONORIFIC_ONLY.test(text)) return true;
  if (/\s/.test(text) || text.length < 6) return false;
  if (/^(.)\1+$/.test(text)) return true;
  return new Set(text.toLowerCase()).size <= 3;
}

/** Shared inbox / example addresses must not appear on public pages. */
export function isPublicContactEmail(value?: string | null): boolean {
  const email = (value || '').trim().toLowerCase();
  if (!email || !email.includes('@')) return false;
  if (/@(example\.com|example\.org|test\.com|localhost)$/i.test(email)) return false;
  if (/^(test|noreply|no-reply|giventauser)@/i.test(email)) return false;
  return true;
}

export function publishableText(value?: string | null): string {
  const text = (value || '').trim();
  return text && !isPlaceholderCopy(text) ? text : '';
}

type ExecutiveIdentity = {
  firstName?: string | null;
  lastName?: string | null;
  title?: string | null;
  designation?: string | null;
  bio?: string | null;
  expertise?: string | null;
};

function hasPublishableExpertise(expertise?: string | null): boolean {
  const raw = (expertise || '').trim();
  if (!raw) return false;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.some((item) => Boolean(publishableText(String(item))));
    }
  } catch {
    // comma-separated or plain text
  }
  return Boolean(publishableText(raw));
}

/** Drop seed rows and name-only cards (no role/bio) from the public committee. */
export function isPublishableExecutive(member: ExecutiveIdentity): boolean {
  const first = (member.firstName || '').trim();
  const last = (member.lastName || '').trim();
  if (/^test$/i.test(first)) return false;
  if (/^member$/i.test(first) && /^\d+$/.test(last)) return false;
  if (/^(john|mary)$/i.test(first) && /^doe$/i.test(last)) return false;
  if (isPlaceholderCopy(first) || isPlaceholderCopy(last)) return false;
  if (/pagination test/i.test(member.bio || '')) return false;
  // Do not invent titles; hide thin name/photo-only rows until real copy exists.
  return Boolean(
    publishableText(member.title) ||
      publishableText(member.designation) ||
      publishableText(member.bio) ||
      hasPublishableExpertise(member.expertise),
  );
}
