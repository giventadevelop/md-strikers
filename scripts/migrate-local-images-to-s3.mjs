#!/usr/bin/env node
/**
 * Migrate local /images/... URLs in DB to S3 for md_strikers (or NEXT_PUBLIC_TENANT_ID).
 *
 * Targets:
 *   team     → team_members.profile_image_url
 *   matches  → last_matches.home_logo_url / away_logo_url
 *   gallery  → event_media.file_url
 *   all      → all of the above (default)
 *
 * Usage:
 *   node scripts/migrate-local-images-to-s3.mjs --dry-run
 *   node scripts/migrate-local-images-to-s3.mjs --target=all
 *   node scripts/migrate-local-images-to-s3.mjs --target=team
 *
 * Requires AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY and docker Postgres.
 * Uploads via amazon/aws-cli Docker image (host AWS CLI may fail SSL on Windows).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';
import { randomUUID } from 'crypto';
import { config } from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
config({ path: path.join(ROOT, '.env.local') });

const TENANT_ID =
  process.env.NEXT_PUBLIC_TENANT_ID ||
  process.env.AMPLIFY_NEXT_PUBLIC_TENANT_ID ||
  'md_strikers_10';
const BUCKET = process.env.AWS_S3_BUCKET_NAME || 'eventapp-media-bucket';
const REGION = process.env.AWS_REGION || 'us-east-2';
const PROFILE_PREFIX = process.env.S3_PROFILE_PREFIX || 'dev';
const DOCKER_CONTAINER = process.env.POSTGRES_DOCKER_CONTAINER || 'adwiise_agent_db-postgresql-1';
const DB = process.env.POSTGRES_DB || 'adwiise_agent_db';
const DB_USER = process.env.POSTGRES_USER || 'postgres';
const PUBLIC_DIR = path.join(ROOT, 'public');

const DRY_RUN = process.argv.includes('--dry-run');
const targetArg = process.argv.find((a) => a.startsWith('--target='));
const TARGET = (targetArg ? targetArg.slice('--target='.length) : 'all').toLowerCase();

function sqlEscape(s) {
  return String(s).replace(/'/g, "''");
}

function runPsql(sql) {
  const r = spawnSync(
    'docker',
    ['exec', '-i', DOCKER_CONTAINER, 'psql', '-U', DB_USER, '-d', DB, '-v', 'ON_ERROR_STOP=1', '-t', '-A'],
    { input: sql, encoding: 'utf8' },
  );
  if (r.status !== 0) {
    console.error(r.stderr || r.stdout);
    throw new Error(`psql failed: ${r.status}`);
  }
  return (r.stdout || '').trim();
}

function contentTypeFor(localPath) {
  const lower = localPath.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  return 'image/jpeg';
}

/**
 * Host AWS CLI on Windows often fails SSL (CERTIFICATE_VERIFY_FAILED).
 * Upload via amazon/aws-cli Docker image with public/ mounted at /public.
 */
function toContainerPath(localPath) {
  const abs = path.resolve(localPath);
  const rel = path.relative(PUBLIC_DIR, abs);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`File must be under public/: ${localPath}`);
  }
  return `/public/${rel.split(path.sep).join('/')}`;
}

function dockerAwsCp(args) {
  const publicMount = `${PUBLIC_DIR.replace(/\\/g, '/')}:/public`;
  return spawnSync(
    'docker',
    [
      'run',
      '--rm',
      '-e',
      'AWS_ACCESS_KEY_ID',
      '-e',
      'AWS_SECRET_ACCESS_KEY',
      '-e',
      `AWS_DEFAULT_REGION=${REGION}`,
      '-v',
      publicMount,
      'amazon/aws-cli',
      ...args,
    ],
    { encoding: 'utf8', env: process.env },
  );
}

function awsCp(localPath, s3Key) {
  const contentType = contentTypeFor(localPath);
  const containerPath = toContainerPath(localPath);
  const dest = `s3://${BUCKET}/${s3Key}`;
  const r = dockerAwsCp([
    's3',
    'cp',
    containerPath,
    dest,
    '--content-type',
    contentType,
    '--acl',
    'public-read',
  ]);
  if (r.status !== 0) {
    const r2 = dockerAwsCp(['s3', 'cp', containerPath, dest, '--content-type', contentType]);
    if (r2.status !== 0) {
      console.error(r.stderr || r.stdout);
      console.error(r2.stderr || r2.stdout);
      throw new Error(`aws s3 cp failed for ${localPath}`);
    }
  }
  return `https://${BUCKET}.s3.${REGION}.amazonaws.com/${s3Key}`;
}

function decodePublicUrl(urlPath) {
  const raw = (urlPath || '').split('?')[0];
  if (!raw.startsWith('/')) return null;
  const parts = raw.split('/').map((p) => {
    try {
      return decodeURIComponent(p);
    } catch {
      return p;
    }
  });
  return path.join(PUBLIC_DIR, ...parts.filter(Boolean));
}

function makeS3Key(folder, localPath) {
  const filename = path.basename(localPath);
  const base = path.basename(filename, path.extname(filename)).replace(/[^a-zA-Z0-9_-]/g, '_');
  const ext = path.extname(filename).toLowerCase() || '.jpg';
  const timestamp = Date.now();
  const uuid = randomUUID().slice(0, 8);
  return `${PROFILE_PREFIX}/media/tenantId/${TENANT_ID}/${folder}/${base}_${timestamp}_${uuid}${ext}`;
}

/** Cache local absolute path → S3 URL so shared logos upload once. */
const uploadCache = new Map();

function uploadLocalUrl(urlPath, folder) {
  const key = urlPath;
  if (uploadCache.has(key)) return uploadCache.get(key);

  const localPath = decodePublicUrl(urlPath);
  if (!localPath || !fs.existsSync(localPath)) {
    return { error: `missing file for ${urlPath}`, localPath };
  }
  if (DRY_RUN) {
    const fake = `https://${BUCKET}.s3.${REGION}.amazonaws.com/${PROFILE_PREFIX}/media/tenantId/${TENANT_ID}/${folder}/DRY_RUN${path.extname(localPath)}`;
    uploadCache.set(key, { s3Url: fake, localPath, dryRun: true });
    return uploadCache.get(key);
  }
  const s3Key = makeS3Key(folder, localPath);
  const s3Url = awsCp(localPath, s3Key);
  uploadCache.set(key, { s3Url, localPath });
  return uploadCache.get(key);
}

function migrateTeam() {
  console.log('\n[migrate] team_members.profile_image_url');
  const lines = runPsql(`
SELECT id || '|' || profile_image_url
FROM team_members
WHERE tenant_id = '${sqlEscape(TENANT_ID)}'
  AND profile_image_url LIKE '/images/%'
ORDER BY id;
`).split(/\r?\n/).filter(Boolean);

  console.log(`[migrate] found ${lines.length} team rows`);
  const updates = [];
  let skipped = 0;
  for (const line of lines) {
    const pipe = line.indexOf('|');
    const id = line.slice(0, pipe);
    const url = line.slice(pipe + 1);
    const result = uploadLocalUrl(url, 'team-members');
    if (result.error) {
      console.warn(`[migrate] ⚠ team id=${id}: ${result.error}`);
      skipped += 1;
      continue;
    }
    console.log(`[migrate] team #${id} → ${DRY_RUN ? '(dry-run) ' : ''}${result.s3Url.slice(0, 90)}…`);
    updates.push({ id, s3Url: result.s3Url });
  }

  if (!DRY_RUN && updates.length) {
    const sql = updates
      .map(
        (u) =>
          `UPDATE team_members SET profile_image_url = '${sqlEscape(u.s3Url)}', updated_at = NOW() WHERE id = ${u.id} AND tenant_id = '${sqlEscape(TENANT_ID)}';`,
      )
      .join('\n');
    runPsql(`BEGIN;\n${sql}\nCOMMIT;`);
  }

  const left = runPsql(
    `SELECT count(*) FROM team_members WHERE tenant_id='${sqlEscape(TENANT_ID)}' AND profile_image_url LIKE '/images/%';`,
  );
  console.log(`[migrate] team done updated=${updates.length} skipped=${skipped} remaining_local=${left}`);
  return { updated: updates.length, skipped, remaining: Number(left) || 0 };
}

function migrateMatches() {
  console.log('\n[migrate] last_matches logos');
  const lines = runPsql(`
SELECT id || '|' || coalesce(home_logo_url,'') || '|' || coalesce(away_logo_url,'')
FROM last_matches
WHERE tenant_id = '${sqlEscape(TENANT_ID)}'
  AND (home_logo_url LIKE '/images/%' OR away_logo_url LIKE '/images/%')
ORDER BY id;
`).split(/\r?\n/).filter(Boolean);

  console.log(`[migrate] found ${lines.length} match rows`);
  const updates = [];
  let skipped = 0;
  for (const line of lines) {
    const parts = line.split('|');
    const id = parts[0];
    const home = parts[1] || '';
    const away = parts[2] || '';
    let homeUrl = home;
    let awayUrl = away;
    let rowSkip = false;

    if (home.startsWith('/images/')) {
      const r = uploadLocalUrl(home, 'team-logos');
      if (r.error) {
        console.warn(`[migrate] ⚠ match ${id} home: ${r.error}`);
        rowSkip = true;
      } else {
        homeUrl = r.s3Url;
      }
    }
    if (away.startsWith('/images/')) {
      const r = uploadLocalUrl(away, 'team-logos');
      if (r.error) {
        console.warn(`[migrate] ⚠ match ${id} away: ${r.error}`);
        rowSkip = true;
      } else {
        awayUrl = r.s3Url;
      }
    }
    if (rowSkip) {
      skipped += 1;
      continue;
    }
    console.log(`[migrate] match #${id} logos → S3`);
    updates.push({ id, homeUrl, awayUrl });
  }

  if (!DRY_RUN && updates.length) {
    const sql = updates
      .map(
        (u) =>
          `UPDATE last_matches SET home_logo_url = '${sqlEscape(u.homeUrl)}', away_logo_url = '${sqlEscape(u.awayUrl)}', updated_at = NOW() WHERE id = ${u.id} AND tenant_id = '${sqlEscape(TENANT_ID)}';`,
      )
      .join('\n');
    runPsql(`BEGIN;\n${sql}\nCOMMIT;`);
  }

  const left = runPsql(`
SELECT count(*) FROM last_matches
WHERE tenant_id='${sqlEscape(TENANT_ID)}'
  AND (home_logo_url LIKE '/images/%' OR away_logo_url LIKE '/images/%');
`);
  console.log(`[migrate] matches done updated=${updates.length} skipped=${skipped} remaining_local=${left}`);
  return { updated: updates.length, skipped, remaining: Number(left) || 0 };
}

function migrateGallery() {
  console.log('\n[migrate] event_media.file_url (local /images/)');
  const lines = runPsql(`
SELECT id || '|' || file_url
FROM event_media
WHERE tenant_id = '${sqlEscape(TENANT_ID)}'
  AND file_url LIKE '/images/%'
ORDER BY id;
`).split(/\r?\n/).filter(Boolean);

  console.log(`[migrate] found ${lines.length} media rows`);
  const updates = [];
  let skipped = 0;
  for (const line of lines) {
    const pipe = line.indexOf('|');
    const id = line.slice(0, pipe);
    const url = line.slice(pipe + 1);
    const result = uploadLocalUrl(url, 'gallery');
    if (result.error) {
      console.warn(`[migrate] ⚠ media id=${id}: ${result.error}`);
      skipped += 1;
      continue;
    }
    if (updates.length < 5 || updates.length % 25 === 0) {
      console.log(`[migrate] media #${id} → ${DRY_RUN ? '(dry-run) ' : ''}${result.s3Url.slice(0, 90)}…`);
    }
    updates.push({ id, s3Url: result.s3Url });
  }

  if (!DRY_RUN && updates.length) {
    const chunkSize = 40;
    for (let i = 0; i < updates.length; i += chunkSize) {
      const chunk = updates.slice(i, i + chunkSize);
      const sql = chunk
        .map(
          (u) =>
            `UPDATE event_media SET file_url = '${sqlEscape(u.s3Url)}', updated_at = NOW() WHERE id = ${u.id} AND tenant_id = '${sqlEscape(TENANT_ID)}';`,
        )
        .join('\n');
      runPsql(`BEGIN;\n${sql}\nCOMMIT;`);
    }
  }

  const left = runPsql(
    `SELECT count(*) FROM event_media WHERE tenant_id='${sqlEscape(TENANT_ID)}' AND file_url LIKE '/images/%';`,
  );
  console.log(`[migrate] gallery/media done updated=${updates.length} skipped=${skipped} remaining_local=${left}`);
  return { updated: updates.length, skipped, remaining: Number(left) || 0 };
}

function main() {
  if (!['team', 'matches', 'gallery', 'all'].includes(TARGET)) {
    throw new Error(`Invalid --target=${TARGET} (use team|matches|gallery|all)`);
  }
  if (!DRY_RUN && (!process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY)) {
    throw new Error('AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY required in env (or use --dry-run)');
  }

  console.log(
    `[migrate] tenant=${TENANT_ID} bucket=${BUCKET} target=${TARGET} dryRun=${DRY_RUN}`,
  );

  const summary = {};
  if (TARGET === 'team' || TARGET === 'all') summary.team = migrateTeam();
  if (TARGET === 'matches' || TARGET === 'all') summary.matches = migrateMatches();
  if (TARGET === 'gallery' || TARGET === 'all') summary.gallery = migrateGallery();

  console.log('\n[migrate] Summary');
  console.log(JSON.stringify(summary, null, 2));
}

main();
