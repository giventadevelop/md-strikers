/**
 * Event times are stored as free text: "09:00:00", "19:00" or "12:38 PM".
 * Show them the way people read them: "9:00 AM", "7:00 PM", "12:38 PM".
 * Anything that is not a recognizable time is returned unchanged.
 */
export function formatClockTime(value?: string | null): string {
  const raw = (value || '').trim();
  if (!raw) return '';
  const ampm = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])$/);
  if (ampm) return `${Number(ampm[1])}:${ampm[2]} ${ampm[3].toUpperCase()}`;
  const h24 = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/);
  if (!h24) return raw;
  const hours = Number(h24[1]);
  if (hours > 23) return raw;
  const suffix = hours < 12 ? 'AM' : 'PM';
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour12}:${h24[2]} ${suffix}`;
}

/**
 * Short zone name ("EST", "EDT", "CST", "GMT+5:30") for the event's IANA zone
 * (event_details.timezone) on the event's own date, so daylight saving is right.
 */
export function timeZoneAbbreviation(timeZone?: string | null, isoDate?: string | null): string {
  const zone = (timeZone || '').trim();
  if (!zone) return '';
  const day = /^\d{4}-\d{2}-\d{2}/.test(isoDate || '') ? (isoDate as string).slice(0, 10) : null;
  // Noon UTC on that day avoids landing on the other side of a midnight DST switch.
  const at = day ? new Date(`${day}T12:00:00Z`) : new Date();
  try {
    const part = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'short' })
      .formatToParts(at)
      .find((p) => p.type === 'timeZoneName');
    return part?.value || '';
  } catch {
    return '';
  }
}

/** "9:00 AM — 5:00 PM EST" (zone added when the event has one). */
export function formatTimeRange(
  start?: string | null,
  end?: string | null,
  timeZone?: string | null,
  isoDate?: string | null,
): string {
  const range = [formatClockTime(start), formatClockTime(end)].filter(Boolean).join(' — ');
  if (!range) return '';
  const zone = timeZoneAbbreviation(timeZone, isoDate);
  return zone ? `${range} ${zone}` : range;
}

/**
 * Match kickoff, e.g. "7:30 PM EST": the stored time (local to the match's IANA zone)
 * plus the zone's short name on the match date, so EST/EDT is right. Empty when no time.
 */
export function formatKickoff(
  time?: string | null,
  timeZone?: string | null,
  isoDate?: string | null,
  fallbackZone = 'America/New_York',
): string {
  const clock = formatClockTime(time);
  if (!clock) return '';
  const zone = timeZoneAbbreviation(timeZone || fallbackZone, isoDate);
  return zone ? `${clock} ${zone}` : clock;
}
