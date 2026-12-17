#!/usr/bin/env node
/**
 * Local-only HeroSlider scenario harness for md_strikers.
 *
 * Snapshots Christmas / New Year event media + tenant settings + upcoming matches
 * from local Postgres, applies one scenario via SQL, verifies slider composition
 * (same rules as FcUnitedHomePage / HeroSlider), then ALWAYS restores.
 *
 * Does NOT call Amplify / production.
 *
 * Usage (Windows single line):
 *   node scripts/hero-slideshow-test/hero-slideshow-scenarios.mjs status
 *   node scripts/hero-slideshow-test/hero-slideshow-scenarios.mjs run --scenario=A
 *   node scripts/hero-slideshow-test/hero-slideshow-scenarios.mjs run-all
 *   node scripts/hero-slideshow-test/hero-slideshow-scenarios.mjs restore
 *   node scripts/hero-slideshow-test/hero-slideshow-scenarios.mjs verify-home --app-url=http://localhost:3003
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT_DIR = join(ROOT, 'scripts/hero-slideshow-test/out');
const SNAPSHOT_PATH = join(OUT_DIR, 'hero-slideshow-snapshot.json');
const REPORT_PATH = join(OUT_DIR, 'hero-slideshow-scenario-report.json');

const FALLBACK_SRC = '/images/hero_section/hero_images/fallback/default-hero.webp';
const FOCUS_TITLES = ['Christmas Day Family Celebration', "New Year's Eve Celebration"];
const ALLOWED_HOSTS = new Set([
  'eventapp-media-bucket.s3.us-east-2.amazonaws.com',
  'mosc.in',
  'www.mosc-temp.com',
  'img.rocket.new',
  'localhost',
]);

const PG = {
  container: process.env.HPTEST_PG_CONTAINER || 'adwiise_agent_db-postgresql-1',
  user: process.env.HPTEST_PG_USER || 'event_site_admin',
  db: process.env.HPTEST_PG_DB || 'adwiise_agent_db',
};

function loadDotEnvLocal() {
  const path = join(ROOT, '.env.local');
  if (!existsSync(path)) return {};
  const out = {};
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq < 1) continue;
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    out[trimmed.slice(0, eq).trim()] = value;
  }
  return out;
}

const envFile = loadDotEnvLocal();
const TENANT_ID =
  process.env.HERO_TEST_TENANT_ID ||
  process.env.NEXT_PUBLIC_TENANT_ID ||
  envFile.NEXT_PUBLIC_TENANT_ID ||
  envFile.AMPLIFY_NEXT_PUBLIC_TENANT_ID ||
  'md_strikers_10';

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (const raw of argv) {
    if (raw.startsWith('--')) {
      const eq = raw.indexOf('=');
      if (eq === -1) flags[raw.slice(2)] = true;
      else flags[raw.slice(2, eq)] = raw.slice(eq + 1);
    } else {
      positional.push(raw);
    }
  }
  return { command: positional[0] || 'help', flags };
}

function ensureOutDir() {
  if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });
}

function sqlLiteral(value) {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return `'${String(value).replace(/'/g, "''")}'`;
}

function psql(sql, { tuplesOnly = true } = {}) {
  const args = ['exec', '-i', PG.container, 'psql', '-U', PG.user, '-d', PG.db, '-v', 'ON_ERROR_STOP=1'];
  if (tuplesOnly) args.push('-t', '-A');
  const result = spawnSync('docker', args, {
    input: sql,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (result.error) throw new Error(`docker exec failed: ${result.error.message}`);
  if (result.status !== 0) {
    throw new Error((result.stderr || result.stdout || 'psql failed').trim());
  }
  return (result.stdout || '').trim();
}

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function hostnameOf(url) {
  if (!url || typeof url !== 'string') return null;
  if (url.startsWith('/')) return '(local-public)';
  try {
    return new URL(url).hostname;
  } catch {
    return '(unparseable)';
  }
}

function parseMatchLabelToIso(label) {
  if (!label) return null;
  const d = new Date(`${label} 12:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function loadSnapshot() {
  if (!existsSync(SNAPSHOT_PATH)) {
    throw new Error(`No snapshot at ${SNAPSHOT_PATH}`);
  }
  return JSON.parse(readFileSync(SNAPSHOT_PATH, 'utf8'));
}

function saveSnapshot(snapshot) {
  ensureOutDir();
  writeFileSync(SNAPSHOT_PATH, JSON.stringify(snapshot, null, 2));
}

function buildSnapshot() {
  const titleList = FOCUS_TITLES.map(sqlLiteral).join(', ');
  const eventsRaw = psql(`
    SELECT COALESCE(json_agg(row_to_json(t) ORDER BY t.start_date), '[]'::json)
    FROM (
      SELECT id, title, is_active, start_date::text, end_date::text, is_featured_event
      FROM event_details
      WHERE tenant_id = ${sqlLiteral(TENANT_ID)}
        AND title IN (${titleList})
    ) t;
  `);
  const events = JSON.parse(eventsRaw || '[]');
  if (!events.length) {
    throw new Error(`Focus events not found for tenant ${TENANT_ID}: ${FOCUS_TITLES.join(', ')}`);
  }

  const eventSnapshots = events.map((event) => {
    const mediasRaw = psql(`
      SELECT COALESCE(json_agg(row_to_json(m) ORDER BY m.id), '[]'::json)
      FROM (
        SELECT id, file_url, pre_signed_url, pre_signed_url_expires_at,
               is_home_page_hero_image, is_hero_image, is_featured_event_image,
               is_active_hero_image, event_flyer
        FROM event_media
        WHERE event_id = ${Number(event.id)}
      ) m;
    `);
    return {
      event: {
        id: event.id,
        title: event.title,
        isActive: event.is_active,
        startDate: event.start_date,
        endDate: event.end_date,
        isFeaturedEvent: event.is_featured_event,
      },
      medias: JSON.parse(mediasRaw || '[]').map((m) => ({
        id: m.id,
        fileUrl: m.file_url,
        preSignedUrl: m.pre_signed_url,
        preSignedUrlExpiresAt: m.pre_signed_url_expires_at,
        isHomePageHeroImage: m.is_home_page_hero_image === true,
        isHeroImage: m.is_hero_image === true,
        isFeaturedEventImage: m.is_featured_event_image === true,
        isActiveHeroImage: m.is_active_hero_image === true,
        eventFlyer: m.event_flyer === true,
      })),
    };
  });

  const settingsRaw = psql(`
    SELECT row_to_json(s)
    FROM (
      SELECT id, display_event_hero_images, default_hero_include_with_events,
             default_hero_image_urls_json, default_hero_display_mode, default_hero_max_display_count
      FROM tenant_settings
      WHERE tenant_id = ${sqlLiteral(TENANT_ID)}
      LIMIT 1
    ) s;
  `);
  if (!settingsRaw) throw new Error(`No tenant_settings for ${TENANT_ID}`);
  const settings = JSON.parse(settingsRaw);

  const matchesRaw = psql(`
    SELECT COALESCE(json_agg(row_to_json(m) ORDER BY m.id), '[]'::json)
    FROM (
      SELECT id, match_kind, match_date_label, title, is_active
      FROM last_matches
      WHERE tenant_id = ${sqlLiteral(TENANT_ID)}
        AND UPPER(COALESCE(match_kind, '')) = 'UPCOMING'
    ) m;
  `);

  return {
    capturedAt: new Date().toISOString(),
    tenantId: TENANT_ID,
    events: eventSnapshots,
    tenantSettings: {
      id: settings.id,
      displayEventHeroImages: settings.display_event_hero_images,
      defaultHeroIncludeWithEvents: settings.default_hero_include_with_events,
      defaultHeroImageUrlsJson: settings.default_hero_image_urls_json,
      defaultHeroDisplayMode: settings.default_hero_display_mode,
      defaultHeroMaxDisplayCount: settings.default_hero_max_display_count,
    },
    upcomingMatches: JSON.parse(matchesRaw || '[]').map((m) => ({
      id: m.id,
      matchKind: m.match_kind,
      matchDateLabel: m.match_date_label,
      title: m.title,
      isActive: m.is_active,
    })),
  };
}

function restoreSnapshot(snapshot = loadSnapshot()) {
  for (const row of snapshot.events) {
    psql(`
      UPDATE event_details
      SET is_active = ${sqlLiteral(row.event.isActive)},
          start_date = ${sqlLiteral(row.event.startDate)}::date,
          end_date = ${sqlLiteral(row.event.endDate)}::date,
          is_featured_event = ${sqlLiteral(row.event.isFeaturedEvent)},
          updated_at = now()
      WHERE id = ${Number(row.event.id)}
        AND tenant_id = ${sqlLiteral(TENANT_ID)};
    `);
    for (const media of row.medias) {
      psql(`
        UPDATE event_media
        SET file_url = ${sqlLiteral(media.fileUrl)},
            pre_signed_url = ${sqlLiteral(media.preSignedUrl)},
            pre_signed_url_expires_at = ${media.preSignedUrlExpiresAt ? sqlLiteral(media.preSignedUrlExpiresAt) : 'NULL'},
            is_home_page_hero_image = ${sqlLiteral(media.isHomePageHeroImage)},
            is_hero_image = ${sqlLiteral(media.isHeroImage)},
            is_featured_event_image = ${sqlLiteral(media.isFeaturedEventImage)},
            is_active_hero_image = ${sqlLiteral(media.isActiveHeroImage)},
            event_flyer = ${sqlLiteral(media.eventFlyer)},
            updated_at = now()
        WHERE id = ${Number(media.id)};
      `);
    }
  }

  const ts = snapshot.tenantSettings;
  psql(`
    UPDATE tenant_settings
    SET display_event_hero_images = ${sqlLiteral(ts.displayEventHeroImages)},
        default_hero_include_with_events = ${sqlLiteral(ts.defaultHeroIncludeWithEvents)},
        default_hero_image_urls_json = ${sqlLiteral(ts.defaultHeroImageUrlsJson)},
        default_hero_display_mode = ${sqlLiteral(ts.defaultHeroDisplayMode)},
        default_hero_max_display_count = ${ts.defaultHeroMaxDisplayCount == null ? 'NULL' : Number(ts.defaultHeroMaxDisplayCount)},
        updated_at = now()
    WHERE id = ${Number(ts.id)}
      AND tenant_id = ${sqlLiteral(TENANT_ID)};
  `);

  for (const match of snapshot.upcomingMatches || []) {
    psql(`
      UPDATE last_matches
      SET match_kind = ${sqlLiteral(match.matchKind)},
          match_date_label = ${sqlLiteral(match.matchDateLabel)},
          is_active = ${sqlLiteral(match.isActive)},
          updated_at = now()
      WHERE id = ${Number(match.id)}
        AND tenant_id = ${sqlLiteral(TENANT_ID)};
    `);
  }
  console.log(`[hero-slideshow] Restored snapshot from ${snapshot.capturedAt}`);
}

function evaluateHeroState() {
  const today = todayIso();
  const settingsRaw = psql(`
    SELECT row_to_json(s)
    FROM (
      SELECT display_event_hero_images, default_hero_include_with_events, default_hero_image_urls_json
      FROM tenant_settings WHERE tenant_id = ${sqlLiteral(TENANT_ID)} LIMIT 1
    ) s;
  `);
  const settings = JSON.parse(settingsRaw || '{}');
  const displayEventHeroImages = settings.display_event_hero_images !== false;

  const eventSlides = [];
  if (displayEventHeroImages) {
    const rowsRaw = psql(`
      SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json)
      FROM (
        SELECT e.id AS event_id, e.title,
               m.id AS media_id, m.file_url, m.pre_signed_url, m.pre_signed_url_expires_at,
               m.is_home_page_hero_image, m.is_hero_image, m.is_featured_event_image
        FROM event_details e
        JOIN event_media m ON m.event_id = e.id
        WHERE e.tenant_id = ${sqlLiteral(TENANT_ID)}
          AND COALESCE(e.is_active, true) = true
          AND COALESCE(e.end_date, e.start_date) >= CURRENT_DATE
          AND (
            m.is_home_page_hero_image = true
            OR m.is_hero_image = true
            OR m.is_featured_event_image = true
          )
        ORDER BY e.start_date ASC, e.id ASC, m.id ASC
      ) t;
    `);
    const rows = JSON.parse(rowsRaw || '[]');
    const seenEvents = new Set();
    for (const row of rows) {
      if (seenEvents.has(row.event_id)) continue;
      let url = null;
      let flag = null;
      if (row.is_home_page_hero_image) {
        flag = 'isHomePageHeroImage';
        url = row.pre_signed_url || row.file_url;
      } else if (row.is_hero_image) {
        flag = 'isHeroImage';
        url = row.pre_signed_url || row.file_url;
      } else if (row.is_featured_event_image) {
        flag = 'isFeaturedEventImage';
        url = row.pre_signed_url || row.file_url;
      }
      if (!url) continue;
      const path = String(url).split('?')[0].toLowerCase();
      if (path.endsWith('default_placeholder_hero_image.jpeg')) continue;
      seenEvents.add(row.event_id);
      eventSlides.push({
        eventId: row.event_id,
        title: row.title,
        url,
        host: hostnameOf(url),
        flag,
      });
    }
  }

  let tenantUrls = [];
  try {
    const raw = (settings.default_hero_image_urls_json || '').trim();
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        tenantUrls = parsed
          .map((item) => {
            if (typeof item === 'string') return item.trim();
            if (item && typeof item === 'object' && item.active === true && typeof item.url === 'string') {
              return item.url.trim();
            }
            return '';
          })
          .filter(Boolean);
      }
    }
  } catch {
    tenantUrls = [];
  }

  const matchesRaw = psql(`
    SELECT COALESCE(json_agg(row_to_json(m) ORDER BY m.id), '[]'::json)
    FROM (
      SELECT id, match_kind, match_date_label, title, is_active
      FROM last_matches
      WHERE tenant_id = ${sqlLiteral(TENANT_ID)}
        AND UPPER(COALESCE(match_kind, '')) = 'UPCOMING'
    ) m;
  `);
  const matchWindowEnd = (() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 6);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();
  const matchSlides = JSON.parse(matchesRaw || '[]')
    .map((m) => ({ ...m, iso: parseMatchLabelToIso(m.match_date_label) }))
    .filter((m) => m.iso && m.iso >= today && m.iso <= matchWindowEnd)
    .sort((a, b) => a.iso.localeCompare(b.iso))
    .slice(0, 3)
    .map((m) => ({ id: m.id, title: m.title, date: m.match_date_label }));

  const includeTenant =
    settings.default_hero_include_with_events !== false ||
    (eventSlides.length === 0 && matchSlides.length === 0);
  const tenantSlides = includeTenant ? tenantUrls : [];
  const usesFallback = eventSlides.length === 0 && matchSlides.length === 0 && tenantSlides.length === 0;

  return {
    today,
    displayEventHeroImages,
    eventSlides,
    matchSlides,
    tenantSlides,
    usesFallback,
    fallbackSrc: FALLBACK_SRC,
    christmasPresent: eventSlides.some((s) => /christmas/i.test(s.title)),
    newYearPresent: eventSlides.some((s) => /new\s*year/i.test(s.title)),
  };
}

const SCENARIOS = {
  A: {
    name: 'Christmas + New Year with hero media (baseline)',
    apply(snapshot) {
      for (const row of snapshot.events) {
        psql(`
          UPDATE event_details
          SET is_active = TRUE, updated_at = now()
          WHERE id = ${Number(row.event.id)} AND tenant_id = ${sqlLiteral(TENANT_ID)};
        `);
        for (const media of row.medias) {
          psql(`
            UPDATE event_media
            SET file_url = ${sqlLiteral(media.fileUrl)},
                is_home_page_hero_image = TRUE,
                is_hero_image = TRUE,
                is_featured_event_image = TRUE,
                updated_at = now()
            WHERE id = ${Number(media.id)};
          `);
        }
      }
      psql(`
        UPDATE tenant_settings
        SET display_event_hero_images = TRUE, updated_at = now()
        WHERE id = ${Number(snapshot.tenantSettings.id)};
      `);
    },
    expect(state) {
      const ok = state.christmasPresent && state.newYearPresent && !state.usesFallback;
      return {
        ok,
        detail: ok
          ? 'Both Christmas and New Year event slides present'
          : `christmas=${state.christmasPresent} newYear=${state.newYearPresent} fallback=${state.usesFallback}`,
      };
    },
  },
  B: {
    name: 'No upcoming holiday events (deactivate Christmas/New Year)',
    apply(snapshot) {
      for (const row of snapshot.events) {
        psql(`
          UPDATE event_details
          SET is_active = FALSE, updated_at = now()
          WHERE id = ${Number(row.event.id)} AND tenant_id = ${sqlLiteral(TENANT_ID)};
        `);
      }
    },
    expect(state) {
      const noHoliday = !state.christmasPresent && !state.newYearPresent;
      const ok =
        noHoliday &&
        (state.matchSlides.length > 0 || state.tenantSlides.length > 0 || state.usesFallback);
      return {
        ok,
        detail: ok
          ? `Holiday events omitted; matches=${state.matchSlides.length} tenant=${state.tenantSlides.length} fallback=${state.usesFallback}`
          : `christmas=${state.christmasPresent} newYear=${state.newYearPresent}`,
      };
    },
  },
  C: {
    name: 'No upcoming matches (mark UPCOMING as PAST)',
    apply(snapshot) {
      if (!snapshot.upcomingMatches?.length) {
        console.warn('[hero-slideshow] No upcoming matches in snapshot; scenario C is a no-op');
        return;
      }
      for (const match of snapshot.upcomingMatches) {
        psql(`
          UPDATE last_matches
          SET match_kind = 'PAST', updated_at = now()
          WHERE id = ${Number(match.id)} AND tenant_id = ${sqlLiteral(TENANT_ID)};
        `);
      }
    },
    expect(state) {
      const ok = state.matchSlides.length === 0;
      return {
        ok,
        detail: ok
          ? `No match slides; eventSlides=${state.eventSlides.length} tenant=${state.tenantSlides.length} fallback=${state.usesFallback}`
          : `matchSlides still ${state.matchSlides.length}`,
      };
    },
  },
  D: {
    name: 'No holiday events, no matches, empty tenant heroes → Capital Cup fallback',
    apply(snapshot) {
      SCENARIOS.B.apply(snapshot);
      SCENARIOS.C.apply(snapshot);
      psql(`
        UPDATE tenant_settings
        SET default_hero_image_urls_json = '[]', updated_at = now()
        WHERE id = ${Number(snapshot.tenantSettings.id)};
      `);
    },
    expect(state) {
      const ok = state.usesFallback && state.eventSlides.length === 0 && state.matchSlides.length === 0;
      return {
        ok,
        detail: ok
          ? `Default hero fallback expected (${state.fallbackSrc})`
          : `usesFallback=${state.usesFallback} events=${state.eventSlides.length} matches=${state.matchSlides.length} tenant=${state.tenantSlides.length}`,
      };
    },
  },
  E: {
    name: 'Events active but all hero media flags cleared',
    apply(snapshot) {
      for (const row of snapshot.events) {
        psql(`
          UPDATE event_details
          SET is_active = TRUE, updated_at = now()
          WHERE id = ${Number(row.event.id)} AND tenant_id = ${sqlLiteral(TENANT_ID)};
        `);
        for (const media of row.medias) {
          psql(`
            UPDATE event_media
            SET is_home_page_hero_image = FALSE,
                is_hero_image = FALSE,
                is_featured_event_image = FALSE,
                updated_at = now()
            WHERE id = ${Number(media.id)};
          `);
        }
      }
      psql(`
        UPDATE tenant_settings
        SET display_event_hero_images = TRUE, updated_at = now()
        WHERE id = ${Number(snapshot.tenantSettings.id)};
      `);
    },
    expect(state) {
      const ok = !state.christmasPresent && !state.newYearPresent;
      return {
        ok,
        detail: ok
          ? `Event slides omitted; fallback=${state.usesFallback} matches=${state.matchSlides.length}`
          : 'Unexpected holiday slides still present',
      };
    },
  },
  F: {
    name: 'displayEventHeroImages=false',
    apply(snapshot) {
      for (const row of snapshot.events) {
        psql(`
          UPDATE event_details
          SET is_active = TRUE, updated_at = now()
          WHERE id = ${Number(row.event.id)} AND tenant_id = ${sqlLiteral(TENANT_ID)};
        `);
        for (const media of row.medias) {
          psql(`
            UPDATE event_media
            SET file_url = ${sqlLiteral(media.fileUrl)},
                is_home_page_hero_image = TRUE,
                is_hero_image = TRUE,
                is_featured_event_image = TRUE,
                updated_at = now()
            WHERE id = ${Number(media.id)};
          `);
        }
      }
      psql(`
        UPDATE tenant_settings
        SET display_event_hero_images = FALSE, updated_at = now()
        WHERE id = ${Number(snapshot.tenantSettings.id)};
      `);
    },
    expect(state) {
      const ok = state.displayEventHeroImages === false && state.eventSlides.length === 0;
      return {
        ok,
        detail: ok
          ? `Event slides hidden; matches=${state.matchSlides.length} tenant=${state.tenantSlides.length} fallback=${state.usesFallback}`
          : `displayEventHeroImages=${state.displayEventHeroImages} eventSlides=${state.eventSlides.length}`,
      };
    },
  },
  G: {
    name: 'Christmas file_url on non-allowlisted host',
    apply(snapshot) {
      const christmas = snapshot.events.find((e) => /christmas/i.test(e.event.title));
      if (!christmas?.medias?.[0]) throw new Error('Christmas media missing');
      psql(`
        UPDATE event_media
        SET file_url = ${sqlLiteral('https://cdn.example-blocked.invalid/christmas.jpg')},
            pre_signed_url = NULL,
            pre_signed_url_expires_at = NULL,
            is_home_page_hero_image = TRUE,
            is_hero_image = TRUE,
            is_featured_event_image = TRUE,
            updated_at = now()
        WHERE id = ${Number(christmas.medias[0].id)};
      `);
      const nye = snapshot.events.find((e) => /new\s*year/i.test(e.event.title));
      if (nye?.medias?.[0]) {
        psql(`
          UPDATE event_media
          SET file_url = ${sqlLiteral(nye.medias[0].fileUrl)},
              is_home_page_hero_image = TRUE,
              is_hero_image = TRUE,
              is_featured_event_image = TRUE,
              updated_at = now()
          WHERE id = ${Number(nye.medias[0].id)};
        `);
      }
      for (const row of snapshot.events) {
        psql(`
          UPDATE event_details
          SET is_active = TRUE, updated_at = now()
          WHERE id = ${Number(row.event.id)} AND tenant_id = ${sqlLiteral(TENANT_ID)};
        `);
      }
      psql(`
        UPDATE tenant_settings
        SET display_event_hero_images = TRUE, updated_at = now()
        WHERE id = ${Number(snapshot.tenantSettings.id)};
      `);
    },
    expect(state) {
      const xmas = state.eventSlides.find((s) => /christmas/i.test(s.title));
      const nye = state.eventSlides.find((s) => /new\s*year/i.test(s.title));
      const xmasHost = xmas ? hostnameOf(xmas.url) : null;
      const xmasBlocked = Boolean(xmasHost && xmasHost !== '(local-public)' && !ALLOWED_HOSTS.has(xmasHost));
      const ok = Boolean(nye) && Boolean(xmas) && xmasBlocked;
      return {
        ok,
        detail: ok
          ? `Christmas host ${xmasHost} is outside remotePatterns; New Year still present`
          : `xmas=${Boolean(xmas)} host=${xmasHost} nye=${Boolean(nye)}`,
      };
    },
  },
};

function runScenario(id, snapshot) {
  const scenario = SCENARIOS[id];
  if (!scenario) throw new Error(`Unknown scenario ${id}`);
  const result = {
    scenario: id,
    name: scenario.name,
    startedAt: new Date().toISOString(),
    ok: false,
    detail: '',
    state: null,
    error: null,
    restored: false,
  };
  try {
    scenario.apply(snapshot);
    const state = evaluateHeroState();
    const expectation = scenario.expect(state);
    result.state = state;
    result.ok = expectation.ok;
    result.detail = expectation.detail;
    console.log(`[hero-slideshow] Scenario ${id}: ${expectation.ok ? 'PASS' : 'FAIL'} — ${expectation.detail}`);
  } catch (err) {
    result.error = String(err?.message || err);
    console.error(`[hero-slideshow] Scenario ${id} error:`, result.error);
  } finally {
    try {
      restoreSnapshot(snapshot);
      result.restored = true;
    } catch (restoreErr) {
      result.restored = false;
      result.restoreError = String(restoreErr?.message || restoreErr);
      console.error('[hero-slideshow] RESTORE FAILED:', result.restoreError);
      process.exitCode = 2;
    }
  }
  result.finishedAt = new Date().toISOString();
  return result;
}

function cmdStatus() {
  const snapshot = buildSnapshot();
  const state = evaluateHeroState();
  const report = {
    tenantId: TENANT_ID,
    fallbackSrc: FALLBACK_SRC,
    focusEvents: snapshot.events.map((e) => ({
      id: e.event.id,
      title: e.event.title,
      isActive: e.event.isActive,
      startDate: e.event.startDate,
      endDate: e.event.endDate,
      media: e.medias.map((m) => ({
        id: m.id,
        fileUrl: m.fileUrl,
        host: hostnameOf(m.fileUrl),
        isHomePageHeroImage: m.isHomePageHeroImage,
      })),
    })),
    upcomingMatchCount: snapshot.upcomingMatches.length,
    upcomingMatches: snapshot.upcomingMatches,
    tenantSettings: snapshot.tenantSettings,
    evaluated: state,
    note: 'Active holiday heroes should be S3 (eventapp-media-bucket). Local /images/.../test-hero/ rows should have homepage-hero flags cleared.',
  };
  ensureOutDir();
  writeFileSync(join(OUT_DIR, 'status.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

/** GET local HTML without following Clerk handshake redirects (Accept: text/html triggers 307 → Clerk TLS). */
function getLocalHtml(urlString) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlString);
    const lib = url.protocol === 'https:' ? https : http;
    const req = lib.get(
      url,
      {
        headers: {
          // Omit Accept: text/html — Clerk middleware 307s that to accounts.dev handshake.
          'User-Agent': 'hero-slideshow-test/1.0',
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          resolve({
            status: res.statusCode || 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      },
    );
    req.on('error', reject);
    req.setTimeout(30000, () => {
      req.destroy(new Error('timeout'));
    });
  });
}

async function cmdVerifyHome(flags) {
  // Prefer 127.0.0.1 — Node can resolve localhost to ::1 while the app listens on IPv4.
  const rawUrl = (flags['app-url'] || process.env.HERO_TEST_APP_URL || 'http://127.0.0.1:3003').replace(/\/$/, '');
  const appUrl = rawUrl.replace('://localhost', '://127.0.0.1');
  const state = evaluateHeroState();
  let htmlCheck = null;
  try {
    const res = await getLocalHtml(`${appUrl}/`);
    const html = res.body;
    htmlCheck = {
      status: res.status,
      redirectedToClerk: /clerk\.accounts\.dev/i.test(String(res.headers.location || '')),
      hasChristmasTitle: /Christmas Day Family Celebration/i.test(html),
      hasNewYearTitle: /New Year'?s Eve Celebration/i.test(html),
      hasTestHeroPath: /md_strikers_media\/test-hero\//i.test(html),
      hasDefaultHeroFallback: /hero_section\/hero_images\/fallback\/default-hero\.webp/i.test(html),
      hasHeroRegion: /Upcoming events and matches/i.test(html),
    };
  } catch (err) {
    htmlCheck = { error: String(err?.message || err) };
  }
  const report = { appUrl, evaluated: state, htmlCheck };
  ensureOutDir();
  writeFileSync(join(OUT_DIR, 'verify-home.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

function usage() {
  console.log(`hero-slideshow-scenarios (local Postgres + optional homepage HTML check)

Tenant: ${TENANT_ID}
PG:     docker exec ${PG.container}

  node scripts/hero-slideshow-test/hero-slideshow-scenarios.mjs status
  node scripts/hero-slideshow-test/hero-slideshow-scenarios.mjs run --scenario=A
  node scripts/hero-slideshow-test/hero-slideshow-scenarios.mjs run-all
  node scripts/hero-slideshow-test/hero-slideshow-scenarios.mjs restore
  node scripts/hero-slideshow-test/hero-slideshow-scenarios.mjs verify-home --app-url=http://localhost:3003

Scenarios: ${Object.keys(SCENARIOS).join(', ')}
`);
}

async function main() {
  const { command, flags } = parseArgs(process.argv.slice(2));
  if (command === 'help' || flags.help) {
    usage();
    return;
  }
  if (command === 'status') {
    cmdStatus();
    return;
  }
  if (command === 'restore') {
    restoreSnapshot();
    return;
  }
  if (command === 'verify-home') {
    await cmdVerifyHome(flags);
    return;
  }
  if (command === 'run') {
    const id = String(flags.scenario || '').toUpperCase();
    if (!SCENARIOS[id]) {
      usage();
      throw new Error('Pass --scenario=A|B|C|D|E|F|G');
    }
    const snapshot = buildSnapshot();
    saveSnapshot(snapshot);
    const result = runScenario(id, snapshot);
    ensureOutDir();
    writeFileSync(REPORT_PATH, JSON.stringify(result, null, 2));
    if (!result.ok || result.restored === false) process.exitCode = 1;
    return;
  }
  if (command === 'run-all') {
    const snapshot = buildSnapshot();
    saveSnapshot(snapshot);
    const results = [];
    for (const id of Object.keys(SCENARIOS)) {
      results.push(runScenario(id, snapshot));
    }
    ensureOutDir();
    const summary = {
      finishedAt: new Date().toISOString(),
      passed: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok).length,
      restoreFailures: results.filter((r) => r.restored === false).length,
      results,
    };
    writeFileSync(REPORT_PATH, JSON.stringify(summary, null, 2));
    console.log(
      JSON.stringify(
        { passed: summary.passed, failed: summary.failed, restoreFailures: summary.restoreFailures },
        null,
        2,
      ),
    );
    if (summary.failed || summary.restoreFailures) process.exitCode = 1;
    return;
  }
  usage();
  throw new Error(`Unknown command: ${command}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
