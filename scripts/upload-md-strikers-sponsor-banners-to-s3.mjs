#!/usr/bin/env node
/**
 * Upload MD Strikers sponsor banner images from public/images to S3 via the
 * backend sponsor-image upload endpoint, then PATCH event_sponsors.bannerImageUrl.
 *
 * Also rewrites existing SPONSOR_BANNER event_medias rows that still point at
 * local /images/... paths so homepage and /sponsors stay consistent.
 *
 * Adapted from kcnj-prod/scripts/seed-kcnj-bronze-sponsors-from-images.mjs.
 *
 * Usage (backend up, from repo root):
 *   node scripts/upload-md-strikers-sponsor-banners-to-s3.mjs
 *   node scripts/upload-md-strikers-sponsor-banners-to-s3.mjs --force
 *   node scripts/upload-md-strikers-sponsor-banners-to-s3.mjs --only=61,62
 *
 * Requires .env.local: NEXT_PUBLIC_API_BASE_URL, NEXT_PUBLIC_TENANT_ID, API_JWT_USER/PASS
 */
import { readFileSync, existsSync } from 'fs';
import { basename, dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { File } from 'node:buffer';
import {
  assertEnv,
  getServiceJwt,
  apiFetch,
  API_BASE_URL,
  TENANT_ID,
} from './mosc-in-migration/migration-api-lib.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const IMAGE_DIR = join(ROOT, 'public', 'images', 'md_strikers_media', 'sponsors');

const FORCE = process.argv.includes('--force');
const onlyArg = process.argv.find((a) => a.startsWith('--only='));
const ONLY_IDS = onlyArg
  ? onlyArg
      .slice('--only='.length)
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0)
  : null;

/** Known local banners → sponsor ids (from live DB / prior seed). */
const SPONSORS = [
  {
    id: 61,
    name: 'Certainty Home Lending',
    imageFile: 'certainty-home-lending.jpg',
  },
  {
    id: 62,
    name: 'Opal Ridge',
    imageFile: 'opal-ridge.jpg',
  },
  {
    id: 63,
    name: 'Samson Properties',
    imageFile: 'samson-properties.jpg',
  },
  {
    id: 64,
    name: 'Marriott',
    imageFile: 'marriott.jpg',
  },
];

function mimeFor(path) {
  const lower = path.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

function extractUploadUrl(result) {
  if (!result || typeof result !== 'object') return null;
  if (Array.isArray(result.data) && result.data[0]) {
    return result.data[0].fileUrl || result.data[0].url || null;
  }
  return result.fileUrl || result.url || null;
}

function isS3Url(url) {
  return /amazonaws\.com|cloudfront\.net|eventapp-media/i.test(url || '');
}

function isLocalPublicUrl(url) {
  return typeof url === 'string' && url.startsWith('/images/');
}

function asList(json) {
  if (Array.isArray(json)) return json;
  if (Array.isArray(json?.content)) return json.content;
  if (Array.isArray(json?._embedded?.eventSponsors)) return json._embedded.eventSponsors;
  if (Array.isArray(json?._embedded?.eventMedias)) return json._embedded.eventMedias;
  return json ? [json] : [];
}

async function getSponsor(id, token) {
  const { res, json } = await apiFetch(`/api/event-sponsors/${id}`, { method: 'GET' }, token);
  if (!res.ok) return null;
  return json;
}

async function listSponsorBanners(sponsorId, token) {
  const params = new URLSearchParams({
    'sponsorId.equals': String(sponsorId),
    'eventMediaType.equals': 'SPONSOR_BANNER',
    'tenantId.equals': TENANT_ID,
    sort: 'priorityRanking,asc',
    size: '20',
  });
  const { res, json } = await apiFetch(`/api/event-medias?${params.toString()}`, { method: 'GET' }, token);
  if (!res.ok) return [];
  return asList(json).filter((m) => m?.fileUrl);
}

async function uploadSponsorImage(sponsorId, imagePath, token) {
  const buf = readFileSync(imagePath);
  const safeFileName = basename(imagePath).replace(/[^a-zA-Z0-9._-]/g, '_');
  const formData = new FormData();
  formData.append('file', new File([buf], safeFileName, { type: mimeFor(imagePath) }));

  const params = new URLSearchParams({
    eventId: '0',
    entityId: String(sponsorId),
    imageType: 'BANNER_IMAGE',
    title: `Sponsor banner - ${sponsorId}`.slice(0, 120),
    description: 'MD Strikers sponsor banner upload to S3',
    tenantId: TENANT_ID,
    isPublic: 'true',
  });

  const url = `${API_BASE_URL}/api/event-medias/upload/sponsor-image?${params.toString()}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'X-Tenant-ID': TENANT_ID,
    },
    body: formData,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!res.ok) {
    throw new Error(`Upload banner for sponsor ${sponsorId} failed (${res.status}): ${text.slice(0, 400)}`);
  }
  return extractUploadUrl(json);
}

async function patchSponsorBannerUrl(sponsorId, bannerImageUrl, token) {
  const body = {
    id: sponsorId,
    tenantId: TENANT_ID,
    bannerImageUrl,
    updatedAt: new Date().toISOString(),
  };
  const { res, text } = await apiFetch(
    `/api/event-sponsors/${sponsorId}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/merge-patch+json' },
      body: JSON.stringify(body),
    },
    token,
  );
  if (!res.ok) {
    throw new Error(`PATCH sponsor ${sponsorId} bannerImageUrl failed (${res.status}): ${text.slice(0, 400)}`);
  }
}

async function deleteMedia(mediaId, token) {
  const { res, text } = await apiFetch(`/api/event-medias/${mediaId}`, { method: 'DELETE' }, token);
  if (!res.ok && res.status !== 204) {
    console.warn(`[upload-sponsors] ⚠ DELETE media ${mediaId} failed (${res.status}): ${text.slice(0, 200)}`);
    return false;
  }
  return true;
}

async function processOne(spec, token) {
  const imagePath = join(IMAGE_DIR, spec.imageFile);
  if (!existsSync(imagePath)) {
    throw new Error(`Image not found: ${imagePath}`);
  }

  const sponsor = await getSponsor(spec.id, token);
  if (!sponsor) {
    console.warn(`[upload-sponsors] ⚠ Sponsor id=${spec.id} "${spec.name}" not found — skip`);
    return { id: spec.id, skipped: true, reason: 'not_found' };
  }

  const existingBanner = (sponsor.bannerImageUrl || '').trim();
  if (isS3Url(existingBanner) && !FORCE) {
    console.log(`[upload-sponsors] Skip id=${spec.id} "${spec.name}" — already S3 banner (use --force to re-upload)`);
    // Still rewrite local media rows if any remain
    const banners = await listSponsorBanners(spec.id, token);
    let removedLocalMedia = 0;
    for (const m of banners) {
      if (m.id != null && isLocalPublicUrl(m.fileUrl)) {
        const ok = await deleteMedia(m.id, token);
        if (ok) removedLocalMedia += 1;
      }
    }
    return {
      id: spec.id,
      skipped: true,
      reason: 'already_s3',
      bannerImageUrl: existingBanner,
      removedLocalMedia,
    };
  }

  console.log(`[upload-sponsors] Uploading id=${spec.id} "${spec.name}" ← ${spec.imageFile}`);
  const fileUrl = await uploadSponsorImage(spec.id, imagePath, token);
  if (!fileUrl) {
    throw new Error(`Upload returned no fileUrl for sponsor ${spec.id}`);
  }
  if (!isS3Url(fileUrl)) {
    console.warn(`[upload-sponsors] ⚠ Upload URL does not look like S3: ${fileUrl}`);
  }

  await patchSponsorBannerUrl(spec.id, fileUrl, token);
  console.log(`[upload-sponsors] ✓ bannerImageUrl=${fileUrl}`);

  const banners = await listSponsorBanners(spec.id, token);
  let removedLocalMedia = 0;
  for (const m of banners) {
    if (m.id != null && isLocalPublicUrl(m.fileUrl)) {
      const ok = await deleteMedia(m.id, token);
      if (ok) {
        removedLocalMedia += 1;
        console.log(`[upload-sponsors] ✓ removed local media id=${m.id}`);
      }
    }
  }

  return { id: spec.id, skipped: false, bannerImageUrl: fileUrl, removedLocalMedia };
}

async function main() {
  assertEnv();
  const token = await getServiceJwt();
  console.log(`[upload-sponsors] API=${API_BASE_URL} tenant=${TENANT_ID} force=${FORCE}`);

  const targets = SPONSORS.filter((s) => !ONLY_IDS || ONLY_IDS.includes(s.id));
  if (targets.length === 0) {
    throw new Error('No sponsors matched --only filter');
  }

  const results = [];
  for (const spec of targets) {
    try {
      results.push(await processOne(spec, token));
    } catch (err) {
      console.error(`[upload-sponsors] ✗ id=${spec.id}: ${err.message || err}`);
      results.push({ id: spec.id, error: String(err.message || err) });
    }
  }

  console.log('\n[upload-sponsors] Summary');
  for (const r of results) {
    if (r.error) {
      console.log(`  id=${r.id} ERROR ${r.error}`);
    } else if (r.skipped) {
      console.log(`  id=${r.id} skipped (${r.reason}) removedLocal=${r.removedLocalMedia || 0}`);
    } else {
      console.log(`  id=${r.id} ok banner=${r.bannerImageUrl} removedLocal=${r.removedLocalMedia || 0}`);
    }
  }

  const failed = results.filter((r) => r.error);
  if (failed.length) process.exitCode = 1;
}

main().catch((err) => {
  console.error('[upload-sponsors] Fatal:', err);
  process.exit(1);
});
