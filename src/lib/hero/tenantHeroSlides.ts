/**
 * Tenant "Homepage hero images" (Admin → Tenant settings → Hero images), stored in
 * tenant_settings.default_hero_image_urls_json. Same rules as kcnj-prod / admin
 * (src/lib/hero/defaultHeroImages.ts there):
 * - Enriched format `[{ url, active, fileName? }]`: only active slides, capped by defaultHeroMaxDisplayCount.
 * - Legacy plain URL array `["https://…"]`: every URL is shown.
 * - defaultHeroDisplayMode: slideshow (all), single (first), random (one at random).
 */
export type TenantHeroSettings = {
  defaultHeroImageUrlsJson?: string | null;
  defaultHeroDisplayMode?: string | null;
  defaultHeroIncludeWithEvents?: boolean | null;
  defaultHeroMaxDisplayCount?: number | null;
  displayEventHeroImages?: boolean | null;
};

const DEFAULT_MAX_DISPLAY_COUNT = 6;
const MAX_DISPLAY_COUNT = 20;

function usableUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const url = value.trim();
  if (!url) return null;
  return /^https:\/\//i.test(url) || url.startsWith('/') ? url : null;
}

function clampCount(value?: number | null): number {
  if (value == null || Number.isNaN(Number(value))) return DEFAULT_MAX_DISPLAY_COUNT;
  return Math.min(MAX_DISPLAY_COUNT, Math.max(1, Math.floor(Number(value))));
}

export function resolveTenantHeroImageUrls(settings?: TenantHeroSettings | null, random = Math.random): string[] {
  const raw = settings?.defaultHeroImageUrlsJson?.trim();
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed) || parsed.length === 0) return [];

  const legacy = parsed.every((item) => typeof item === 'string');
  const urls: string[] = [];
  for (const item of parsed) {
    if (legacy) {
      const url = usableUrl(item);
      if (url) urls.push(url);
    } else if (item && typeof item === 'object' && (item as { active?: unknown }).active === true) {
      const url = usableUrl((item as { url?: unknown }).url);
      if (url) urls.push(url);
    }
  }
  const unique = urls.filter((url, i) => urls.indexOf(url) === i);
  const capped = legacy ? unique : unique.slice(0, clampCount(settings?.defaultHeroMaxDisplayCount));

  const mode = settings?.defaultHeroDisplayMode;
  if (capped.length === 0) return [];
  if (mode === 'single') return [capped[0]];
  if (mode === 'random') return [capped[Math.floor(random() * capped.length)]];
  return capped;
}

/**
 * Spread `extras` evenly through `dated` so tenant images sit between event and
 * match slides instead of all at the end: [d, d, x, d, d, x, …], leftovers appended.
 */
export function interleaveSlides<T>(dated: T[], extras: T[]): T[] {
  if (extras.length === 0) return dated;
  if (dated.length === 0) return extras;
  const step = Math.max(1, Math.round(dated.length / extras.length));
  const out: T[] = [];
  let next = 0;
  dated.forEach((slide, i) => {
    out.push(slide);
    if ((i + 1) % step === 0 && next < extras.length) out.push(extras[next++]);
  });
  return [...out, ...extras.slice(next)];
}
