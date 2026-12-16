#!/usr/bin/env node
/**
 * Seed contact / social / description on tenant_settings for md_strikers_10.
 *
 * Usage:
 *   node scripts/seed-md-strikers-tenant-settings-contact.mjs
 *   node scripts/seed-md-strikers-tenant-settings-contact.mjs --dry-run
 */
import path from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';
import { config } from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
config({ path: path.join(ROOT, '.env.local') });

const TENANT_ID =
  process.env.NEXT_PUBLIC_TENANT_ID ||
  process.env.AMPLIFY_NEXT_PUBLIC_TENANT_ID ||
  'md_strikers_10';
const DOCKER_CONTAINER = process.env.POSTGRES_DOCKER_CONTAINER || 'adwiise_agent_db-postgresql-1';
const DB = process.env.POSTGRES_DB || 'adwiise_agent_db';
const DB_USER = process.env.POSTGRES_USER || 'postgres';
const DRY_RUN = process.argv.includes('--dry-run');

function sqlEscape(s) {
  return String(s).replace(/'/g, "''");
}

function runPsql(sql, { tuplesOnly = true } = {}) {
  const args = ['exec', '-i', DOCKER_CONTAINER, 'psql', '-U', DB_USER, '-d', DB, '-v', 'ON_ERROR_STOP=1'];
  if (tuplesOnly) args.push('-t', '-A');
  const r = spawnSync('docker', args, { input: sql, encoding: 'utf8' });
  if (r.status !== 0) {
    console.error(r.stderr || r.stdout);
    throw new Error(`psql failed: ${r.status}`);
  }
  return (r.stdout || '').trim();
}

const SELECT_SQL = `
SELECT id, tenant_id, tenant_name,
  left(coalesce(description,''), 80) AS description,
  address_line_1, city, state_province, zip_code, country,
  phone_number, email,
  facebook_url, instagram_url, youtube_url
FROM tenant_settings
WHERE tenant_id = '${sqlEscape(TENANT_ID)}';
`;

const payload = {
  tenant_name: 'Maryland Strikers Sports Club',
  description:
    'Maryland Strikers Sports Club — community football across Maryland and the D.C. area.',
  address_line_1: '13881 Hopkins Rd',
  city: 'Germantown',
  state_province: 'MD',
  zip_code: '20874',
  country: 'United States',
  email: 'mdstrikersinc@gmail.com',
  phone_number: '+1 240 593 8510',
  facebook_url: 'https://www.facebook.com/MD-Strikers-Soccer-Sports-Club-100075880582177/',
  instagram_url: 'https://www.instagram.com/mdstrikers',
  youtube_url: 'https://www.youtube.com/@mdstrikersinc',
};

function main() {
  console.log(`[seed-tenant-settings] tenant=${TENANT_ID} dryRun=${DRY_RUN}`);
  console.log('\n[before]');
  console.log(runPsql(SELECT_SQL, { tuplesOnly: false }));

  const exists = runPsql(
    `SELECT count(*) FROM tenant_settings WHERE tenant_id = '${sqlEscape(TENANT_ID)}';`,
  );
  if (Number(exists) < 1) {
    throw new Error(`No tenant_settings row for tenant_id=${TENANT_ID}`);
  }

  const updateSql = `
UPDATE tenant_settings SET
  tenant_name = '${sqlEscape(payload.tenant_name)}',
  description = '${sqlEscape(payload.description)}',
  address_line_1 = '${sqlEscape(payload.address_line_1)}',
  city = '${sqlEscape(payload.city)}',
  state_province = '${sqlEscape(payload.state_province)}',
  zip_code = '${sqlEscape(payload.zip_code)}',
  country = '${sqlEscape(payload.country)}',
  email = '${sqlEscape(payload.email)}',
  phone_number = '${sqlEscape(payload.phone_number)}',
  facebook_url = '${sqlEscape(payload.facebook_url)}',
  instagram_url = '${sqlEscape(payload.instagram_url)}',
  youtube_url = '${sqlEscape(payload.youtube_url)}',
  updated_at = NOW()
WHERE tenant_id = '${sqlEscape(TENANT_ID)}';
`;

  if (DRY_RUN) {
    console.log('\n[dry-run] would run:');
    console.log(updateSql);
    return;
  }

  runPsql(updateSql);
  console.log('\n[after]');
  console.log(runPsql(SELECT_SQL, { tuplesOnly: false }));
  console.log('[seed-tenant-settings] done');
}

main();
