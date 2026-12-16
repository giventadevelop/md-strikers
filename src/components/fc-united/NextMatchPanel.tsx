import Image from 'next/image';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import type { LastMatchCard } from './ApiServerActions';
import { effectiveMatchKind, isUpcomingMatch, localIsoToday, parseMatchDateLabel } from './matchSchedule';
import { PitchShell, pitchFocus } from './pitchUi';
import { formatKickoff } from '@/lib/events/formatClockTime';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

type DateParts = { weekday: string; day: string; month: string; year: string };

function dateParts(label: string): DateParts | null {
  const iso = parseMatchDateLabel(label);
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return { weekday: DAYS[date.getUTCDay()], day: String(d), month: MONTHS[m - 1], year: String(y) };
}

/** "Today", "Tomorrow", "In 4 days", "In 3 weeks" (server-rendered, so it is in the first HTML). */
function countdownLabel(label: string): string | null {
  const iso = parseMatchDateLabel(label);
  if (!iso) return null;
  const today = localIsoToday();
  const days = Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  if (days < 0) return null;
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days < 14) return `In ${days} days`;
  return `In ${Math.round(days / 7)} weeks`;
}

function Crest({ logo, name, side, size = 'lg' }: { logo: string; name: string; side?: string; size?: 'lg' | 'sm' }) {
  const lg = size === 'lg';
  return (
    <div className={cn('flex min-w-0 flex-col items-center text-center', lg ? 'gap-3 sm:gap-4' : 'gap-0')}>
      <div className={cn('md-fx-crest relative shrink-0 rounded-full', lg ? 'h-20 w-20 p-3 sm:h-28 sm:w-28 sm:p-4 lg:h-32 lg:w-32' : 'h-10 w-10 p-1.5')}>
        <div className="relative h-full w-full">
          <Image src={logo} alt={name ? `${name} crest` : ''} fill className="object-contain" sizes={lg ? '128px' : '40px'} />
        </div>
      </div>
      {lg && name ? (
        <div className="min-w-0">
          <p className="md-fx-team truncate">{name}</p>
          {side ? <p className="md-fx-side">{side}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

function FixtureRow({ match }: { match: LastMatchCard }) {
  const parts = dateParts(match.date);
  const isPast = effectiveMatchKind(match) === 'PAST';
  return (
    <li className="md-fx-row flex items-center gap-3 rounded-2xl px-3 py-2">
      <div className="md-fx-row__date flex w-11 shrink-0 flex-col items-center rounded-xl py-1.5 leading-none">
        <span className="md-fx-row__month">{parts?.month ?? ''}</span>
        <span className="md-fx-row__day">{parts?.day ?? '–'}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="md-fx-row__teams truncate">
          {match.homeName} <span className="md-fx-row__vs">{isPast ? `${match.score[0]}–${match.score[1]}` : 'vs'}</span> {match.awayName}
        </p>
        {match.league ? <p className="md-fx-row__league truncate">{match.league}</p> : null}
      </div>
    </li>
  );
}

/**
 * Matchday band that overlaps the hero: the next fixture front and centre, its date and
 * countdown on the left, and the rest of the run-in (or the latest result) on the right.
 */
export function NextMatchPanel({ matches }: { matches: LastMatchCard[] }) {
  const upcomingAll = matches
    .filter((m) => isUpcomingMatch(m))
    .sort((a, b) => (parseMatchDateLabel(a.date) || '9999').localeCompare(parseMatchDateLabel(b.date) || '9999'));
  const pastAll = matches
    .filter((m) => effectiveMatchKind(m) === 'PAST')
    .sort((a, b) => (parseMatchDateLabel(b.date) || '').localeCompare(parseMatchDateLabel(a.date) || ''));
  const match = upcomingAll[0] ?? pastAll[0];
  if (!match) return null;
  const isUpcoming = isUpcomingMatch(match);
  const parts = dateParts(match.date);
  const countdown = isUpcoming ? countdownLabel(match.date) : null;
  const kickoff = isUpcoming ? formatKickoff(match.kickoffTime, match.timeZone, parseMatchDateLabel(match.date)) : '';
  const sideList = isUpcoming ? upcomingAll.slice(1, 3) : pastAll.slice(1, 3);
  const sideTitle = isUpcoming ? 'Also coming up' : 'Earlier results';
  const latestResult = isUpcoming ? pastAll[0] : undefined;

  return (
    <section aria-labelledby="next-match-heading" className="relative z-10 -mt-20 md:-mt-28">
      <PitchShell wide>
        <div className="md-fx relative overflow-hidden rounded-[28px]">
          <div className="md-fx__pitch" aria-hidden />
          <div className="relative grid gap-8 px-5 py-7 sm:px-8 md:px-10 md:py-9 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.6fr)_minmax(0,1fr)] lg:items-center lg:gap-10">
            {/* Date + countdown */}
            <div className="flex flex-col items-center gap-4 text-center lg:items-start lg:text-left">
              <p className="md-fx-kicker flex items-center gap-2.5">
                <span className="relative flex h-2 w-2" aria-hidden>
                  {isUpcoming && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--md-gold)] opacity-70 [animation-duration:2s] motion-reduce:animate-none" />
                  )}
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--md-gold)]" />
                </span>
                <span id="next-match-heading">{isUpcoming ? 'Next fixture' : 'Latest result'}</span>
              </p>
              {parts ? (
                <div className="flex items-end gap-3">
                  <span className="md-fx-day">{parts.day}</span>
                  <span className="flex flex-col pb-1.5 leading-tight">
                    <span className="md-fx-month">{parts.month} {parts.year}</span>
                    <span className="md-fx-weekday">{parts.weekday}</span>
                  </span>
                </div>
              ) : (
                <p className="md-fx-month">{match.date}</p>
              )}
              {kickoff ? (
                <p className="md-fx-kickoff">
                  Kickoff <span>{kickoff}</span>
                </p>
              ) : null}
              <div className="flex flex-wrap items-center justify-center gap-2 lg:justify-start">
                {countdown ? <span className="md-fx-chip md-fx-chip--gold">{countdown}</span> : null}
                {!isUpcoming ? <span className="md-fx-chip">Full time</span> : null}
                {match.league ? <span className="md-fx-chip">{match.league}</span> : null}
              </div>
            </div>

            {/* Matchup */}
            <div className="md-fx-stage grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 rounded-3xl px-3 py-6 sm:gap-6 sm:px-6 sm:py-8">
              <Crest logo={match.home} name={match.homeName} side="Home" />
              {isUpcoming ? (
                <span className="md-fx-vs" aria-label="versus">VS</span>
              ) : (
                <p className="md-fx-score tabular-nums" aria-label={`Final score ${match.score[0]} to ${match.score[1]}`}>
                  {match.score[0]}
                  <span className="md-fx-score__dash">–</span>
                  {match.score[1]}
                </p>
              )}
              <Crest logo={match.away} name={match.awayName} side="Away" />
            </div>

            {/* Run-in / latest result + links */}
            <div className="flex flex-col gap-4">
              {sideList.length > 0 || latestResult ? (
                <div className="flex flex-col gap-2">
                  {sideList.length > 0 ? (
                    <>
                      <p className="md-fx-side-title">{sideTitle}</p>
                      <ul className="flex flex-col gap-2">
                        {sideList.map((m) => (
                          <FixtureRow key={m.id} match={m} />
                        ))}
                      </ul>
                    </>
                  ) : null}
                  {latestResult ? (
                    <>
                      <p className={cn('md-fx-side-title', sideList.length > 0 && 'mt-2')}>Latest result</p>
                      <ul>
                        <FixtureRow match={latestResult} />
                      </ul>
                    </>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
            <div className="md-fx-foot relative flex flex-col items-center justify-between gap-4 px-5 py-4 sm:flex-row sm:px-8 md:px-10">
              <p className="md-fx-foot__note text-center sm:text-left">Every Maryland Strikers fixture and result, across all competitions.</p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Link href="/matches" className={cn('md-fx-btn md-fx-btn--primary group', pitchFocus)}>
                  All fixtures &amp; results
                  <svg className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14M13 6l6 6-6 6" />
                  </svg>
                </Link>
                <Link href="/calendar" className={cn('md-fx-btn md-fx-btn--ghost', pitchFocus)}>
                  Club calendar
                </Link>
              </div>
            </div>
        </div>
      </PitchShell>
    </section>
  );
}
