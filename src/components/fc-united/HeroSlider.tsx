'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { cn } from '@/lib/utils';

/** Text shown in the band under the slide (kept off the flyer so it never covers the artwork). */
export type HeroSlideCaption = { kicker: string; title: string; meta?: string; href?: string; cta?: string };

export type HeroSlide =
  | { kind: 'image'; key: string; src: string; alt: string; caption?: HeroSlideCaption }
  | {
      kind: 'match';
      caption?: HeroSlideCaption;
      key: string;
      home: string;
      away: string;
      homeName: string;
      awayName: string;
      date: string;
      league: string;
      /** "Sat · Dec 19". */
      dayLabel?: string;
      /** Big matchday block: "Sat" / "19" / "Dec". */
      dateParts?: { weekday: string; day: string; month: string };
      /** "7:30 PM EST" when the match has a kickoff time. */
      kickoff?: string;
      /** "In 4 days". */
      countdown?: string;
    };

const AUTOPLAY_MS = 5000;
/** Above this many slides the dot row is replaced by a "3 / 40" counter. */
const MAX_DOTS = 12;

const FALLBACK_SLIDE: HeroSlide = {
  kind: 'image',
  key: 'fallback',
  src: '/images/md_strikers_media/gallery/Capital_Cup_Hero_Image.jpg',
  alt: 'Capital Cup 2026 — Maryland Strikers',
};

function MatchSide({ logo, name, side }: { logo: string; name: string; side: 'Home' | 'Away' }) {
  return (
    <div className={cn('md-hm-side', side === 'Home' ? 'md-hm-side--home' : 'md-hm-side--away')}>
      <div className="md-hm-plate">
        <div className="md-hm-crest">
          <Image src={logo} alt={name ? `${name} crest` : ''} fill className="object-contain" sizes="(max-width: 640px) 96px, 220px" loading="eager" />
        </div>
      </div>
      {name ? <p className="md-hm-name">{name}</p> : null}
      <p className="md-hm-sidelabel">{side}</p>
    </div>
  );
}

/**
 * Fill the hero frame edge to edge (no letterbox bars) when the picture's shape is close to the
 * frame's, which crops at most a thin strip. Very different shapes (e.g. a portrait flyer) stay
 * fully visible over the blurred backdrop so no text is cut off.
 */
const COVER_TOLERANCE = 0.2;

function HeroImage({ src, alt, first }: { src: string; alt: string; first: boolean }) {
  const [cover, setCover] = useState(true);
  return (
    <Image
      src={src}
      alt={alt}
      fill
      className={cn('object-center', cover ? 'object-cover' : 'object-contain')}
      sizes="(max-width: 768px) 100vw, 70vw"
      priority={first}
      loading={first ? undefined : 'eager'}
      onLoad={(e) => {
        const img = e.currentTarget;
        const frame = img.parentElement?.getBoundingClientRect();
        if (!img.naturalWidth || !img.naturalHeight || !frame?.width || !frame.height) return;
        const imageRatio = img.naturalWidth / img.naturalHeight;
        const frameRatio = frame.width / frame.height;
        setCover(Math.abs(Math.log(imageRatio / frameRatio)) <= COVER_TOLERANCE);
      }}
    />
  );
}

const controlClass =
  'md-hero-control flex h-11 w-11 items-center justify-center rounded-full border border-pitch-chalk/20 text-pitch-chalk backdrop-blur transition-colors duration-300 hover:border-pitch-lime hover:text-pitch-lime focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pitch-lime motion-reduce:transition-none';

/** Controls show on hover or keyboard focus; always visible on touch screens (no hover there). */
const hoverReveal =
  'opacity-0 transition-opacity duration-300 group-hover/hero:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100';

export function HeroSlider({ slides: upcomingSlides }: { slides: HeroSlide[] }) {
  const slides = upcomingSlides.length > 0 ? upcomingSlides : [FALLBACK_SLIDE];
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = slides.length;

  const go = useCallback((next: number) => setIndex(((next % count) + count) % count), [count]);

  // Timeout keyed on index so a manual arrow/dot click also gets a full interval; wraps to loop.
  useEffect(() => {
    if (count < 2 || paused) return;
    const id = window.setTimeout(() => setIndex((i) => (i + 1) % count), AUTOPLAY_MS);
    return () => window.clearTimeout(id);
  }, [count, index, paused]);

  const caption = slides[index]?.caption;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
    <div
      className="group/hero relative aspect-[16/9] grow overflow-hidden sm:aspect-[16/10]"
      role="region"
      aria-roledescription="carousel"
      aria-label="Upcoming events and matches"
    >
      {slides.map((slide, i) => (
        <div
          key={slide.key}
          className={cn(
            'absolute inset-0 transition-opacity duration-700 ease-in-out motion-reduce:transition-none',
            i === index ? 'opacity-100' : 'pointer-events-none opacity-0',
          )}
          aria-hidden={i !== index}
          aria-roledescription="slide"
          aria-label={`${i + 1} of ${count}`}
        >
          {slide.kind === 'image' ? (
            <>
              {/* Blurred copy fills the frame behind the uncropped flyer */}
              <Image
                src={slide.src}
                alt=""
                fill
                className="scale-110 object-cover opacity-40 blur-2xl"
                sizes="10vw"
                loading={i === 0 ? undefined : 'eager'}
              />
              <HeroImage src={slide.src} alt={slide.alt} first={i === 0} />
            </>
          ) : (
            <div className="md-hero-match md-hm">
              <div className="md-hm-beam md-hm-beam--home" aria-hidden />
              <div className="md-hm-beam md-hm-beam--away" aria-hidden />
              <div className="md-hm-top">
                <span className="md-hm-kicker">Matchday</span>
                {slide.league ? (
                  <span className="md-hm-league">
                    <span>{slide.league}</span>
                  </span>
                ) : null}
              </div>
              <div className="md-hm-grid">
                <MatchSide logo={slide.home} name={slide.homeName} side="Home" />
                <div className="md-hm-centre">
                  {slide.dateParts ? (
                    <div className="md-hm-date" aria-label={slide.dayLabel}>
                      <span className="md-hm-date__wk">{slide.dateParts.weekday}</span>
                      <span className="md-hm-date__day">{slide.dateParts.day}</span>
                      <span className="md-hm-date__mon">{slide.dateParts.month}</span>
                    </div>
                  ) : null}
                  <span className="md-hm-vs">VS</span>
                  {slide.kickoff ? (
                    <span className="md-hm-kick">
                      Kickoff <strong>{slide.kickoff}</strong>
                    </span>
                  ) : null}
                </div>
                <MatchSide logo={slide.away} name={slide.awayName} side="Away" />
              </div>
              {slide.countdown ? <p className="md-hm-countdown">{slide.countdown}</p> : null}
            </div>
          )}
        </div>
      ))}

      {count > 1 && (
        <>
          <button
            type="button"
            onClick={() => go(index - 1)}
            className={cn(controlClass, hoverReveal, 'absolute left-4 top-1/2 z-10 -translate-y-1/2')}
            aria-label="Previous slide"
            title="Previous slide"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => go(index + 1)}
            className={cn(controlClass, hoverReveal, 'absolute right-4 top-1/2 z-10 -translate-y-1/2')}
            aria-label="Next slide"
            title="Next slide"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className={cn(controlClass, hoverReveal, 'absolute inset-x-0 top-1/2 z-10 mx-auto -translate-y-1/2', paused && 'opacity-100')}
            aria-label={paused ? 'Play slideshow' : 'Pause slideshow'}
            aria-pressed={paused}
            title={paused ? 'Play slideshow' : 'Pause slideshow'}
          >
            {paused ? (
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <path d="M8 5.5v13a1 1 0 001.5.86l10.4-6.5a1 1 0 000-1.72L9.5 4.64A1 1 0 008 5.5z" />
              </svg>
            ) : (
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <rect x="6.5" y="5" width="4" height="14" rx="1.2" />
                <rect x="13.5" y="5" width="4" height="14" rx="1.2" />
              </svg>
            )}
          </button>

        </>
      )}
    </div>

      {/* Caption band: what the current slide is, with a link; dots live here so they never cover a flyer. */}
      <div className="md-hero-band flex flex-col gap-3 px-5 py-4 md:px-7 xl:flex-row xl:items-center xl:justify-between xl:gap-6" aria-live="polite">
        <div className="min-w-0 xl:flex-1">
          <p className="md-hero-band__kicker">{caption?.kicker ?? 'Maryland Strikers Sports Club'}</p>
          <p className="md-hero-band__title truncate">{caption?.title ?? 'Community football in Germantown, Maryland'}</p>
          {caption?.meta ? <p className="md-hero-band__meta truncate">{caption.meta}</p> : null}
        </div>
        <div className="flex shrink-0 items-center justify-between gap-5 xl:justify-end">
          {caption?.href ? (
            <Link href={caption.href} className="md-hero-band__cta group">
              {caption.cta ?? 'Details'}
              <svg className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </Link>
          ) : null}
          {count > 1 ? (
          <div className="md-hero-band__dots shrink-0">
            {count <= MAX_DOTS ? (
              <div className="md-hero-dots flex items-center gap-2">
                {slides.map((slide, i) => (
                  <button
                    key={slide.key}
                    type="button"
                    onClick={() => go(i)}
                    className={cn(
                      'h-2 rounded-full transition-[background-color,width] duration-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pitch-lime',
                      i === index ? 'w-6 bg-pitch-lime' : 'w-2 bg-pitch-chalk/40 hover:bg-pitch-chalk/70',
                    )}
                    aria-label={`Go to slide ${i + 1}`}
                    aria-current={i === index ? 'true' : undefined}
                  />
                ))}
              </div>
            ) : (
              <p
                className="md-hero-control rounded-full px-4 py-1.5 text-xs font-semibold tabular-nums tracking-[0.12em] text-pitch-chalk backdrop-blur"
              >
                <span className="text-pitch-lime">{index + 1}</span> / {count}
              </p>
            )}
          </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
