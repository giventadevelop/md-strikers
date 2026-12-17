# Hero slideshow local scenario harness

Local-only tests for the Maryland Strikers homepage `HeroSlider`. **Does not change production / Amplify.**

## Analysis

See [`documentation/hero-slideshow-local-vs-vpc-analysis.md`](../../documentation/hero-slideshow-local-vs-vpc-analysis.md).

**Default empty / loop slide:** `/images/hero_section/hero_images/fallback/default-hero.webp` (`BUNDLED_EMERGENCY_HERO_IMAGE` — same path as mosc-temp / kcnj-temp / mcefee-temp). With `defaultHeroIncludeWithEvents=true`, that image is interleaved into the slideshow with upcoming events and matches.

**Holiday heroes:** Christmas / New Year media should use allowlisted S3 (`eventapp-media-bucket`). Re-seed locally with:

```bash
node scripts/seed-event-from-flyer.mjs --spec scripts/flyers/md-strikers-holiday-heroes.json --event-type-id 15 --featured --asset-folder md_strikers_10
```

Then clear homepage-hero flags on any remaining `/images/.../test-hero/` rows for those events.

## Commands

```bash
node scripts/hero-slideshow-test/analyze-local-hero-events.mjs
node scripts/hero-slideshow-test/hero-slideshow-scenarios.mjs status
node scripts/hero-slideshow-test/hero-slideshow-scenarios.mjs run --scenario=A
node scripts/hero-slideshow-test/hero-slideshow-scenarios.mjs run-all
node scripts/hero-slideshow-test/hero-slideshow-scenarios.mjs restore
node scripts/hero-slideshow-test/hero-slideshow-scenarios.mjs verify-home --app-url=http://127.0.0.1:3003
```

Use `127.0.0.1` (not `localhost`) on Windows so Node hits IPv4. Default port for this repo is often `3003`. Do not send `Accept: text/html` in the HTML probe (Clerk middleware 307s that to a TLS handshake).

Each `run` / `run-all` scenario:

1. Snapshots Christmas + New Year `event_details` / `event_media`, `tenant_settings`, and upcoming `last_matches` rows via local Docker Postgres (`adwiise_agent_db-postgresql-1`).
2. Applies the scenario patch with `psql` SQL (REST PATCH rejected validation on these DTOs).
3. Evaluates expected slider composition against the same resolution rules as the homepage.
4. **Always restores** the snapshot (even on failure).

Requires Docker Desktop with the local Postgres container running. Does not touch Amplify/prod.

## Scenarios

| ID | Setup | Expect |
|----|--------|--------|
| A | Baseline hero flags | Christmas + New Year slides |
| B | Deactivate those events | No holiday slides; matches/tenant/fallback |
| C | Mark upcoming matches PAST | No match slides |
| D | B + C + empty tenant hero JSON | Capital Cup fallback only |
| E | Clear all hero media flags | No holiday slides |
| F | `displayEventHeroImages=false` | No event slides |
| G | Christmas `fileUrl` → blocked host | Christmas host not in `remotePatterns`; New Year remains |

Outputs land in `scripts/hero-slideshow-test/out/` (gitignored recommended; safe to delete).
