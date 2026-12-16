# Homepage hero slideshow: local vs VPC analysis

Generated from local tenant `md_strikers_10` against `http://localhost:8080` (see `scripts/hero-slideshow-test/out/`). **Production / Amplify DB was not updated** in this work (local API/DB only).

## Live slider path

- Homepage: `src/app/page.tsx` → `FcUnitedHomePage` → right panel `HeroSlider`.
- Event images need a usable URL from media flags, in order: `isHomePageHeroImage`, `isHeroImage`, `isFeaturedEventImage`.
- URL pick: non-expired `preSignedUrl`, else `fileUrl` (`mediaImageUrl` in `src/lib/homepage/featuredEvents.ts`).
- Upcoming matches (max 3, next 6 months) are merged into dated slides with events.
- Tenant Homepage hero URLs (`default_hero_image_urls_json`) are interleaved via `resolveTenantHeroImageUrls` / `interleaveSlides`.

## Default image when there are no upcoming slides

When `HeroSlider` receives an empty `slides` array it uses the **shared** platform emergency hero (same path as mosc-temp / kcnj-temp / mcefee-temp; kcnj-prod’s `/images/KCNJ/default_hero_image.png` is an outlier):

| Field | Value |
|-------|--------|
| Path | `/images/hero_section/hero_images/fallback/default-hero.webp` |
| Constant | `BUNDLED_EMERGENCY_HERO_IMAGE` in `src/lib/hero/defaultHeroImages.ts` |
| Alt | `Maryland Strikers` |
| Code | `FALLBACK_SLIDE` in `src/components/fc-united/HeroSlider.tsx` |

Source art: `public/images/md-strikers-default-home-page-hero.png` (converted into the convention `.webp` file). Capital Cup gallery JPG remains on disk for gallery use only.

Local `tenant_settings` (id 15) has an active default-hero entry in `default_hero_image_urls_json` with `defaultHeroIncludeWithEvents=true`, so the default image is **interleaved in the same slideshow loop** as upcoming event images and upcoming matches. If the combined list would be a single slide, the bundled emergency is appended so the carousel can still loop.

```
dated event slides + match slides
  → interleave with tenant hero URLs (if include-with-events or dated empty)
  → if still empty → BUNDLED_EMERGENCY_HERO_IMAGE FALLBACK_SLIDE
```

## Christmas Day / New Year Eve — local state (after S3 seed)

| Event | ID | Dates | Active hero media |
|-------|-----|-------|-------------------|
| Christmas Day Family Celebration | 108 | 2026-12-25 | S3 `eventapp-media-bucket` …/event-id/108/… |
| New Year's Eve Celebration | 109 | 2026-12-31 | S3 `eventapp-media-bucket` …/event-id/109/… |

Re-seed (local API only):

```bash
node scripts/seed-event-from-flyer.mjs --spec scripts/flyers/md-strikers-holiday-heroes.json --event-type-id 15 --featured --asset-folder md_strikers_10
```

Then clear homepage-hero flags on any remaining `/images/.../test-hero/` rows for events 108/109 so the slider prefers S3.

## Why VPC / production may still differ

1. **Prod DB not updated** — this pass only wrote local `event_media` / `tenant_settings`. Amplify still needs the same seed against prod API (or a DB sync) for S3 URLs and flags to appear there.
2. **Different API or tenant on Amplify** (`AMPLIFY_NEXT_PUBLIC_*`, JWT).
3. **Expired / private presigned URLs** can drop slides even when `fileUrl` is on the allowlisted bucket.
4. **`remotePatterns`** — allowlisted host is `eventapp-media-bucket.s3.us-east-2.amazonaws.com`.
5. **Prod media flags / dates / `displayEventHeroImages`**.

## Local test harness

See `scripts/hero-slideshow-test/README.md`.

```bash
node scripts/hero-slideshow-test/hero-slideshow-scenarios.mjs status
node scripts/hero-slideshow-test/hero-slideshow-scenarios.mjs verify-home --app-url=http://127.0.0.1:3003
node scripts/hero-slideshow-test/hero-slideshow-scenarios.mjs run-all
```

### Verify after S3 + default-hero.webp alignment (2026-12-16, local)

- Event slides: Christmas + New Year via allowlisted S3 hosts (presigned).
- Match slides: 3 upcoming (cap / 6-month window).
- Tenant slide: `/images/hero_section/hero_images/fallback/default-hero.webp` (in loop with events + matches).
- `verify-home`: HTTP 200; Christmas + New Year titles present; no `test-hero` paths in SSR HTML; default-hero `.webp` path present; hero region present.
