#!/usr/bin/env node
/**
 * Read-only analysis: local Christmas / New Year (and related) event + media rows
 * for the homepage HeroSlider path. Does not mutate data.
 *
 *   node scripts/hero-slideshow-test/analyze-local-hero-events.mjs
 */
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { API_BASE_URL, TENANT_ID, assertEnv, getServiceJwt, apiFetch } from '../mosc-in-migration/migration-api-lib.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT_DIR = join(ROOT, 'scripts/hero-slideshow-test/out');
const ALLOWED_HOSTS = new Set([
  'eventapp-media-bucket.s3.us-east-2.amazonaws.com',
  'mosc.in',
  'www.mosc-temp.com',
  'img.rocket.new',
  'localhost',
]);

const TITLE_HINTS = [/christmas/i, /new\s*year/i, /nye/i, /xmas/i];

function hostnameOf(url) {
  if (!url || typeof url !== 'string') return null;
  if (url.startsWith('/')) return '(local-public)';
  try {
    return new URL(url).hostname;
  } catch {
    return '(unparseable)';
  }
}

function mediaImageUrl(row) {
  const pre = row?.preSignedUrl || row?.pre_signed_url || null;
  const file = row?.fileUrl || row?.file_url || null;
  const expires = row?.preSignedUrlExpiresAt || row?.pre_signed_url_expires_at || null;
  if (pre) {
    if (!expires || new Date(expires).getTime() > Date.now()) return pre;
  }
  return file || null;
}

function resolveLikeHomepage(medias) {
  const list = Array.isArray(medias) ? medias : [];
  for (const flag of ['isHomePageHeroImage', 'isHeroImage', 'isFeaturedEventImage']) {
    const hit = list.find((m) => m?.[flag] === true);
    if (hit) {
      const url = mediaImageUrl(hit);
      if (url) return { flag, mediaId: hit.id, url };
    }
  }
  return null;
}

async function main() {
  assertEnv();
  await getServiceJwt();

  const eventsQs = new URLSearchParams({
    'tenantId.equals': TENANT_ID,
    'isActive.equals': 'true',
    sort: 'startDate,asc',
    size: '200',
  });
  const { res, json } = await apiFetch(`/api/event-details?${eventsQs}`);
  if (!res.ok) {
    throw new Error(`event-details failed ${res.status}`);
  }
  const events = Array.isArray(json) ? json : json?.content || [];
  const matched = events.filter((e) => TITLE_HINTS.some((re) => re.test(e.title || '')));
  const focus = matched.length ? matched : events.slice(0, 8);

  const rows = [];
  for (const event of focus) {
    const mediaQs = new URLSearchParams({
      'tenantId.equals': TENANT_ID,
      'eventId.equals': String(event.id),
      size: '50',
    });
    const mediaResp = await apiFetch(`/api/event-medias?${mediaQs}`);
    const medias = Array.isArray(mediaResp.json)
      ? mediaResp.json
      : mediaResp.json?.content || [];
    const resolved = resolveLikeHomepage(medias);
    const url = resolved?.url || null;
    const host = hostnameOf(url);
    rows.push({
      id: event.id,
      title: event.title,
      isActive: event.isActive,
      startDate: event.startDate,
      endDate: event.endDate,
      isFeaturedEvent: event.isFeaturedEvent,
      mediaCount: medias.length,
      mediaFlags: medias.map((m) => ({
        id: m.id,
        isHomePageHeroImage: m.isHomePageHeroImage === true,
        isHeroImage: m.isHeroImage === true,
        isFeaturedEventImage: m.isFeaturedEventImage === true,
        isActiveHeroImage: m.isActiveHeroImage === true,
        eventFlyer: m.eventFlyer === true,
        fileHost: hostnameOf(m.fileUrl || m.file_url),
        preSignedHost: hostnameOf(m.preSignedUrl || m.pre_signed_url),
        preSignedExpiresAt: m.preSignedUrlExpiresAt || m.pre_signed_url_expires_at || null,
      })),
      homepageResolved: resolved
        ? {
            flag: resolved.flag,
            mediaId: resolved.mediaId,
            host,
            allowlisted: host === '(local-public)' || ALLOWED_HOSTS.has(host),
            urlPreview: url ? `${url.slice(0, 120)}${url.length > 120 ? '…' : ''}` : null,
          }
        : null,
    });
  }

  const settingsQs = new URLSearchParams({
    'tenantId.equals': TENANT_ID,
    size: '1',
  });
  const settingsResp = await apiFetch(`/api/tenant-settings?${settingsQs}`);
  const settingsRow = Array.isArray(settingsResp.json)
    ? settingsResp.json[0]
    : settingsResp.json?.content?.[0] || settingsResp.json;
  const tenantHero = {
    displayEventHeroImages: settingsRow?.displayEventHeroImages,
    defaultHeroIncludeWithEvents: settingsRow?.defaultHeroIncludeWithEvents,
    defaultHeroDisplayMode: settingsRow?.defaultHeroDisplayMode,
    defaultHeroMaxDisplayCount: settingsRow?.defaultHeroMaxDisplayCount,
    defaultHeroImageUrlsJsonPresent: Boolean(settingsRow?.defaultHeroImageUrlsJson?.trim()),
    defaultHeroImageUrlsJsonPreview: settingsRow?.defaultHeroImageUrlsJson
      ? String(settingsRow.defaultHeroImageUrlsJson).slice(0, 240)
      : null,
  };

  const report = {
    generatedAt: new Date().toISOString(),
    apiBaseUrl: API_BASE_URL,
    tenantId: TENANT_ID,
    nextImageRemotePatternsHosts: [...ALLOWED_HOSTS],
    fallbackSlide: {
      path: '/images/hero_section/hero_images/fallback/default-hero.webp',
      usedWhen: 'HeroSlider receives zero slides (no event images, no match slides, no tenant hero URLs)',
    },
    christmasNewYearMatchCount: matched.length,
    focusedOnAllActiveEventsSample: matched.length === 0,
    events: rows,
    tenantHeroSettings: tenantHero,
    vpcGapHypotheses: [
      'SSR in Amplify/VPC uses a different API base or tenant than local .env.local',
      'Production preSignedUrl expired or private fileUrl returns 403 in the browser',
      'Production media host is not in next.config remotePatterns (only eventapp-media-bucket.s3.us-east-2.amazonaws.com for S3)',
      'Production rows missing isHomePageHeroImage / isHeroImage / isFeaturedEventImage',
      'displayEventHeroImages=false or empty default_hero_image_urls_json in prod tenant_settings',
      'Events filtered out by endDate / isActive on the homepage list query',
    ],
  };

  if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });
  const outPath = join(OUT_DIR, 'local-hero-analysis.json');
  writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  console.log(`\nWrote ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
