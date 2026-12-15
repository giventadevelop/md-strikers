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

export function formatTimeRange(start?: string | null, end?: string | null): string {
  return [formatClockTime(start), formatClockTime(end)].filter(Boolean).join(' — ');
}
