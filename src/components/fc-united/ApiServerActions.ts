'use server';

import { todayInTimezone } from '@adwiise/site-features/events';
import {
  loadHomepageLeagueTables,
  loadLastMatches,
  loadLeagueBySlug,
  loadLeagueCatalog,
  loadLeagueClubs,
  loadLeagueMatches,
  loadLeagueStandings,
  loadPlayer,
  loadPlayerCards,
  loadPublishedLeagues,
  loadRoster,
  loadSquadCards,
  loadSquadMemberships,
  loadSquads,
  type SfAchievementGroup,
  type SfLastMatchCard,
  type SfPlayerAchievement,
  type SfPlayerCard,
  type SfPlayerDetail,
  type SfPlayerMatch,
  type SfRosterPlayer,
  type SfSquadMembership,
  type SfSquadOption,
} from '@adwiise/site-features/sports';
import { sfBackend } from '@/lib/site-features/backend';
import { getApiBaseUrl, getTenantId } from '@/lib/env';
import { fetchWithJwtRetry } from '@/lib/proxyHandler';
import type {
  EventDetailsDTO,
  EventSponsorsDTO,
  ExecutiveCommitteeTeamMemberDTO,
  LeagueClubDTO,
  LeagueDTO,
  LeagueMatchDTO,
  LeagueStandingRowDTO,
} from '@/types';
import { getNextOccurrenceDate, isRecurringEvent } from '@/lib/eventUtils';
import { mediaImageUrl } from '@/lib/homepage/featuredEvents';
import { usableImageUrl } from '@/lib/presignedUrl';
import { normalizeEventDetailsList, normalizeEventMediasList } from '@/lib/homepage/homepageApiNormalize';
import { parseExecutiveCommitteeTeamMembersResponse } from '@/lib/parseExecutiveCommitteeTeamMembersResponse';
import {
  applyContainsTokens,
  mergePublicSearchItems,
  parseProxyList,
  PUBLIC_SPONSOR_SEARCH_FIELDS,
} from '@/lib/publicTypeaheadSearch';
import type { FcSquadPlayer } from './FcSquadCarousel';
import { HOMEPAGE_SPONSOR_LIMIT } from './homepageLimits';
import { isPublicContactEmail, isPublishableExecutive, publishableText } from './publicRosterText';

function asList<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === 'object' && Array.isArray((data as { content?: unknown }).content)) {
    return (data as { content: T[] }).content;
  }
  return [];
}

async function fetchSponsorsSearchPage(options: {
  query: string;
  extraParams: URLSearchParams;
  page: number;
  size: number;
}): Promise<{ items: EventSponsorsDTO[]; totalCount: number }> {
  const trimmed = options.query.trim();
  const apiBase = getApiBaseUrl();
  if (!apiBase || !trimmed) return { items: [], totalCount: 0 };

  const fetchBy = async (apply: (params: URLSearchParams) => void) => {
    const params = new URLSearchParams(options.extraParams.toString());
    params.set('page', String(options.page));
    params.set('size', String(options.size));
    apply(params);
    const response = await fetchWithJwtRetry(
      `${apiBase}/api/event-sponsors?${params.toString()}`,
      { method: 'GET', headers: { 'Content-Type': 'application/json' }, cache: 'no-store' },
      'sponsors-search',
    );
    if (!response.ok) return { items: [] as EventSponsorsDTO[], totalCount: 0 };
    const items = parseProxyList<EventSponsorsDTO>(await response.json());
    const header = response.headers.get('x-total-count') || response.headers.get('X-Total-Count');
    const totalCount = header ? parseInt(header, 10) : items.length;
    return { items, totalCount: Number.isFinite(totalCount) ? totalCount : items.length };
  };

  const jobs: Promise<{ items: EventSponsorsDTO[]; totalCount: number }>[] =
    PUBLIC_SPONSOR_SEARCH_FIELDS.map((field) => fetchBy((p) => applyContainsTokens(p, field, trimmed)));
  if (/^\d+$/.test(trimmed)) {
    jobs.push(fetchBy((p) => p.set('id.equals', trimmed)));
  }

  const results = await Promise.all(jobs);
  const items = mergePublicSearchItems(
    results.map((r) => r.items),
    options.size,
  );
  const totalCount = Math.max(items.length, ...results.map((r) => r.totalCount));
  return { items, totalCount };
}

/*
 * Roster, squads, players, leagues, results and fixtures: the rules (tenant, active and published
 * filters, sorting, name and achievement rules) live in @adwiise/site-features/sports so every
 * sports site runs the same queries. These are this site's thin 'use server' wrappers.
 */
export type PublicRosterPlayer = SfRosterPlayer;
export type PublicSquadOption = SfSquadOption;
export type PublicSquadMembership = SfSquadMembership;
export type PublicPlayerAchievement = SfPlayerAchievement;
export type PublicAchievementGroup = SfAchievementGroup;
export type PublicPlayerMatch = SfPlayerMatch;
export type PublicPlayerDetail = SfPlayerDetail;
export type TeamMemberImageTitle = SfPlayerCard;
export type LastMatchCard = SfLastMatchCard;
export type PublicLeagueBundle = { league: LeagueDTO; rows: LeagueStandingRowDTO[] };

/** First Team squad for the homepage carousel (members with a photo). */
export async function fetchFirstTeamSquadPlayersServer(): Promise<FcSquadPlayer[]> {
  return loadSquadCards(sfBackend);
}

/** Active squads for the team-page filter. */
export async function fetchPublicSquadsServer(): Promise<PublicSquadOption[]> {
  return loadSquads(sfBackend);
}

/** Squad assignments used to filter the public roster. */
export async function fetchPublicSquadMembershipsServer(): Promise<PublicSquadMembership[]> {
  return loadSquadMemberships(sfBackend);
}

/** Every active member once. The team page filters this list by squad membership. */
export async function fetchPublicRosterServer(): Promise<PublicRosterPlayer[]> {
  return loadRoster(sfBackend);
}

export async function fetchPublishedLeaguesServer(): Promise<LeagueDTO[]> {
  return (await loadPublishedLeagues(sfBackend)) as LeagueDTO[];
}

export async function fetchPublishedLeagueCatalogServer(): Promise<
  { league: LeagueDTO; clubs: LeagueClubDTO[]; matches: LeagueMatchDTO[]; rows: LeagueStandingRowDTO[] }[]
> {
  return (await loadLeagueCatalog(sfBackend)) as { league: LeagueDTO; clubs: LeagueClubDTO[]; matches: LeagueMatchDTO[]; rows: LeagueStandingRowDTO[] }[];
}

export async function fetchHomepageLeagueTablesServer(): Promise<PublicLeagueBundle[]> {
  return (await loadHomepageLeagueTables(sfBackend)) as PublicLeagueBundle[];
}

export async function fetchLeagueBySlugServer(slug: string): Promise<LeagueDTO | null> {
  return (await loadLeagueBySlug(sfBackend, slug)) as LeagueDTO | null;
}

export async function fetchLeagueStandingsServer(leagueId: number): Promise<LeagueStandingRowDTO[]> {
  return loadLeagueStandings(sfBackend, leagueId);
}

export async function fetchLeagueClubsServer(leagueId: number): Promise<LeagueClubDTO[]> {
  return loadLeagueClubs(sfBackend, leagueId);
}

export async function fetchLeagueMatchesServer(leagueId: number): Promise<LeagueMatchDTO[]> {
  return loadLeagueMatches(sfBackend, leagueId);
}

/** One player of this tenant with achievements, recent matches and sport profiles. */
export async function fetchPublicPlayerServer(id: number): Promise<PublicPlayerDetail | null> {
  return loadPlayer(sfBackend, id);
}

/** Members with a photo and a title, with season and career numbers. */
export async function fetchTeamMembersImageTitleServer(): Promise<TeamMemberImageTitle[]> {
  return loadPlayerCards(sfBackend);
}

/** Homepage Last Match cards (PAST and UPCOMING; the client toggle filters by matchKind). */
export async function fetchLastMatchesServer(): Promise<LastMatchCard[]> {
  return loadLastMatches(sfBackend);
}

const MAX_HOMEPAGE_EVENTS = 6;

export type HomepageEventWithImage = { event: EventDetailsDTO; imageUrl: string | null };

/** `reachable` is false when event-details could not be loaded at all (backend down / misconfigured). */
export type HomepageEventList = {
  reachable: boolean;
  isUpcoming: boolean;
  items: HomepageEventWithImage[];
};

function localIsoDate(date: Date): string {
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${mm}-${dd}`;
}

/**
 * One row per recurring series (its next occurrence within a year); child occurrences dropped.
 * `keepFinishedSeries` keeps the stored date of a series with no next occurrence (past list).
 */
function collapseRecurringEvents(list: EventDetailsDTO[], keepFinishedSeries: boolean): EventDetailsDTO[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const oneYearFromNow = new Date(today);
  oneYearFromNow.setFullYear(today.getFullYear() + 1);
  oneYearFromNow.setHours(23, 59, 59, 999);

  const single: EventDetailsDTO[] = [];
  const series = new Map<unknown, EventDetailsDTO>();

  for (const event of list) {
    if (isRecurringEvent(event)) {
      const seriesId = event.recurrenceSeriesId || event.parentEventId || event.id;
      const next = getNextOccurrenceDate(event, today);
      if (!next) {
        if (keepFinishedSeries) single.push(event);
        continue;
      }
      if (next > oneYearFromNow) continue;
      const existing = series.get(seriesId);
      if (!existing || localIsoDate(next) < existing.startDate) {
        series.set(seriesId, { ...event, startDate: localIsoDate(next) });
      }
    } else if (!(event.recurrenceSeriesId || event.parentEventId)) {
      single.push(event);
    }
  }

  return [...single, ...series.values()];
}

async function resolveHomepageEventImageUrl(apiBase: string, tenantId: string, eventId: number): Promise<string | null> {
  for (const flag of ['isHomePageHeroImage', 'isHeroImage', 'isFeaturedEventImage']) {
    const params = new URLSearchParams({
      'tenantId.equals': tenantId,
      'eventId.equals': String(eventId),
      [`${flag}.equals`]: 'true',
    });
    const res = await fetchWithJwtRetry(
      `${apiBase}/api/event-medias?${params.toString()}`,
      { method: 'GET', headers: { 'Content-Type': 'application/json' }, cache: 'no-store' },
      'homepage-event-media',
    );
    if (!res.ok) continue;
    const url = normalizeEventMediasList(await res.json()).map(mediaImageUrl).find(Boolean);
    if (url) return url;
  }
  return null;
}

/**
 * Same image resolution as the homepage event list (event_media hero / featured flags).
 * Used by /events catalog so cards match homepage for the same event_details row.
 */
export async function resolveEventImageUrlServer(eventId: number): Promise<string | null> {
  try {
    const apiBase = getApiBaseUrl();
    if (!apiBase || !eventId) return null;
    return await resolveHomepageEventImageUrl(apiBase, getTenantId(), eventId);
  } catch (error) {
    console.error('[resolveEventImageUrlServer] Error:', error);
    return null;
  }
}

export async function resolveEventImageUrlsServer(
  eventIds: number[],
): Promise<Record<number, string | null>> {
  const unique = [...new Set(eventIds.filter((id) => Number.isFinite(id)))];
  const entries = await Promise.all(
    unique.map(async (id) => [id, await resolveEventImageUrlServer(id)] as const),
  );
  return Object.fromEntries(entries);
}

export type EventsCatalogPage = {
  events: Array<EventDetailsDTO & { thumbnailUrl?: string }>;
  totalCount: number;
};

/** First page of /events: active events whose end date is today or later. */
/** `past`: events that already ended, newest first (used when nothing is upcoming). */
export async function fetchEventsCatalogPageServer(past = false): Promise<EventsCatalogPage> {
  const empty: EventsCatalogPage = { events: [], totalCount: 0 };
  try {
    const apiBase = getApiBaseUrl();
    if (!apiBase) return empty;
    const today = todayInTimezone(); // site-local, @adwiise/site-features/events
    const params = new URLSearchParams({
      'tenantId.equals': getTenantId(),
      'isActive.equals': 'true',
      ...(past ? { 'endDate.lessThan': today } : { 'endDate.greaterThanOrEqual': today }),
      sort: past ? 'startDate,desc' : 'startDate,asc',
      page: '0',
      size: '20',
    });
    const res = await fetchWithJwtRetry(
      `${apiBase}/api/event-details?${params.toString()}`,
      { method: 'GET', headers: { 'Content-Type': 'application/json' }, cache: 'no-store' },
      'events-catalog-page',
    );
    if (!res.ok) {
      console.error('[fetchEventsCatalogPageServer] event-details failed:', res.status);
      return empty;
    }
    const reported = Number.parseInt(res.headers.get('x-total-count') || '', 10);
    const list = collapseRecurringEvents(normalizeEventDetailsList(await res.json()), past).sort((a, b) =>
      past ? (b.startDate || '').localeCompare(a.startDate || '') : (a.startDate || '').localeCompare(b.startDate || ''),
    );
    const imageMap = await resolveEventImageUrlsServer(
      list.map((event) => event.id).filter((id): id is number => id != null),
    );
    return {
      events: list.map((event) => ({
        ...event,
        thumbnailUrl: event.id != null ? imageMap[event.id] ?? undefined : undefined,
      })),
      totalCount: Number.isFinite(reported) ? reported : list.length,
    };
  } catch (error) {
    console.error('[fetchEventsCatalogPageServer] Error:', error);
    return empty;
  }
}

/**
 * Homepage events list: active events still running or not yet started (end date on or after today, max 6).
 * When none remain, past events (max 6).
 */
export async function fetchHomepageEventListServer(): Promise<HomepageEventList> {
  const unreachable: HomepageEventList = { reachable: false, isUpcoming: true, items: [] };
  try {
    const apiBase = getApiBaseUrl();
    if (!apiBase) {
      console.error('[fetchHomepageEventListServer] API base URL not configured');
      return unreachable;
    }

    const tenantId = getTenantId();
    const today = todayInTimezone(); // site-local, @adwiise/site-features/events

    const loadEvents = async (filters: Record<string, string>): Promise<EventDetailsDTO[] | null> => {
      const params = new URLSearchParams({
        'tenantId.equals': tenantId,
        'isActive.equals': 'true',
        page: '0',
        size: '15',
        ...filters,
      });
      const res = await fetchWithJwtRetry(
        `${apiBase}/api/event-details?${params.toString()}`,
        { method: 'GET', headers: { 'Content-Type': 'application/json' }, cache: 'no-store' },
        'homepage-events',
      );
      if (!res.ok) {
        console.error('[fetchHomepageEventListServer] event-details failed:', res.status);
        return null;
      }
      return normalizeEventDetailsList(await res.json());
    };

    const upcoming = await loadEvents({ sort: 'startDate,asc', 'endDate.greaterThanOrEqual': today });
    if (!upcoming) return unreachable;

    let isUpcoming = true;
    let events = collapseRecurringEvents(upcoming, false)
      .sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''))
      .slice(0, MAX_HOMEPAGE_EVENTS);

    if (events.length === 0) {
      isUpcoming = false;
      const past = await loadEvents({ sort: 'startDate,desc', 'endDate.lessThan': today });
      events = collapseRecurringEvents(past ?? [], true)
        .sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''))
        .slice(0, MAX_HOMEPAGE_EVENTS);
    }

    const items = await Promise.all(
      events.map(async (event) => ({
        event,
        imageUrl:
          event.id != null
            ? await resolveHomepageEventImageUrl(apiBase, tenantId, event.id).catch(() => null)
            : null,
      })),
    );

    return { reachable: true, isUpcoming, items };
  } catch (error) {
    console.error('[fetchHomepageEventListServer] Error:', error);
    return unreachable;
  }
}

export type HomepageSponsor = {
  id: number | null;
  name: string;
  type: string;
  tagline: string;
  imageUrl: string;
  websiteHref: string | null;
  priorityRanking?: number | null;
};

function sponsorWebsiteHref(url?: string | null): string | null {
  const trimmed = url?.trim();
  if (!trimmed) return null;
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export type SponsorsCatalogResult = {
  sponsors: HomepageSponsor[];
  totalCount: number;
};

/**
 * Active sponsors by priority, one page at a time.
 * Image: SPONSOR_BANNER media → banner → hero → logo.
 */
export async function fetchSponsorsCatalogServer(input: {
  page: number;
  size: number;
  name?: string;
  type?: string;
}): Promise<SponsorsCatalogResult> {
  const empty: SponsorsCatalogResult = { sponsors: [], totalCount: 0 };
  try {
    const apiBase = getApiBaseUrl();
    if (!apiBase) {
      console.error('[fetchSponsorsCatalogServer] API base URL not configured');
      return empty;
    }

    const page = Math.max(0, input.page);
    const size = Math.max(1, input.size);
    const tenantId = getTenantId();
    const extraParams = new URLSearchParams({
      'tenantId.equals': tenantId,
      'isActive.equals': 'true',
      sort: 'priorityRanking,asc',
    });
    const type = input.type?.trim();
    if (type) extraParams.append('type.equals', type);

    const name = input.name?.trim();
    let sponsors: EventSponsorsDTO[] = [];
    let totalCount = 0;

    if (name) {
      const pageResult = await fetchSponsorsSearchPage({
        query: name,
        extraParams,
        page,
        size,
      });
      sponsors = pageResult.items;
      totalCount = pageResult.totalCount;
    } else {
      extraParams.set('page', String(page));
      extraParams.set('size', String(size));
      const res = await fetchWithJwtRetry(
        `${apiBase}/api/event-sponsors?${extraParams.toString()}`,
        { method: 'GET', headers: { 'Content-Type': 'application/json' }, cache: 'no-store' },
        'sponsors-catalog',
      );

      if (!res.ok) {
        console.error('[fetchSponsorsCatalogServer] event-sponsors failed:', res.status);
        return empty;
      }

      const totalHeader = res.headers.get('x-total-count');
      sponsors = asList<EventSponsorsDTO>(await res.json());
      totalCount = totalHeader ? parseInt(totalHeader, 10) : sponsors.length;
    }

    const bannerUrl = async (sponsorId: number): Promise<string | undefined> => {
      try {
        const mediaParams = new URLSearchParams({
          'tenantId.equals': tenantId,
          'sponsorId.equals': String(sponsorId),
          'eventMediaType.equals': 'SPONSOR_BANNER',
          sort: 'priorityRanking,asc',
          size: '3',
        });
        const mediaRes = await fetchWithJwtRetry(
          `${apiBase}/api/event-medias?${mediaParams.toString()}`,
          { method: 'GET', headers: { 'Content-Type': 'application/json' }, cache: 'no-store' },
          'sponsor-banner',
        );
        if (!mediaRes.ok) return undefined;
        return normalizeEventMediasList(await mediaRes.json()).map(mediaImageUrl).find(Boolean);
      } catch {
        return undefined;
      }
    };

    const mapped = await Promise.all(
      sponsors.map(async (sp) => {
        const banner = sp.id != null ? await bannerUrl(sp.id) : undefined;
        return {
          id: sp.id ?? null,
          name: (sp.companyName || sp.name || '').trim(),
          type: (sp.type || '').trim(),
          tagline: (sp.tagline || '').trim(),
          imageUrl:
            banner ||
            usableImageUrl(sp.bannerImageUrl) ||
            usableImageUrl(sp.heroImageUrl) ||
            usableImageUrl(sp.logoUrl) ||
            '/images/default_placeholder_hero_image.jpeg',
          websiteHref: sponsorWebsiteHref(sp.websiteUrl),
          priorityRanking: typeof sp.priorityRanking === 'number' ? sp.priorityRanking : null,
        };
      }),
    );

    return {
      sponsors: mapped,
      totalCount: Number.isFinite(totalCount) ? totalCount : mapped.length,
    };
  } catch (error) {
    console.error('[fetchSponsorsCatalogServer] Error:', error);
    return empty;
  }
}

export type SponsorTypeCount = { type: string; count: number };

export type SponsorSuggestion = { id: number | null; name: string; type: string };

export type SponsorSuggestionResult = {
  suggestions: SponsorSuggestion[];
  totalCount: number;
};

const SPONSOR_SUGGESTION_LIMIT = 20;

function toSponsorSuggestions(sponsors: EventSponsorsDTO[]): SponsorSuggestion[] {
  return sponsors
    .slice(0, SPONSOR_SUGGESTION_LIMIT)
    .map((sponsor) => ({
      id: sponsor.id ?? null,
      name: (sponsor.companyName || sponsor.name || '').trim(),
      type: (sponsor.type || '').trim(),
    }))
    .filter((sponsor) => sponsor.name.length > 0);
}

/**
 * Name suggestions for the sponsors search menu.
 * An empty query returns the first 20 active sponsors (priority order).
 * A typed query matches PUBLIC_SPONSOR_SEARCH_FIELDS. At most 20 rows, plus the full match count.
 */
export async function fetchSponsorSuggestionsServer(name: string): Promise<SponsorSuggestionResult> {
  const empty: SponsorSuggestionResult = { suggestions: [], totalCount: 0 };
  const trimmed = name.trim();
  try {
    const apiBase = getApiBaseUrl();
    if (!apiBase) return empty;
    const tenantId = getTenantId();
    if (!trimmed) {
      const params = new URLSearchParams({
        'tenantId.equals': tenantId,
        'isActive.equals': 'true',
        sort: 'priorityRanking,asc',
        page: '0',
        size: String(SPONSOR_SUGGESTION_LIMIT),
      });
      const res = await fetchWithJwtRetry(
        `${apiBase}/api/event-sponsors?${params.toString()}`,
        { method: 'GET', headers: { 'Content-Type': 'application/json' }, cache: 'no-store' },
        'sponsor-suggestions-open',
      );
      if (!res.ok) return empty;
      const totalHeader = res.headers.get('x-total-count') || res.headers.get('X-Total-Count');
      const totalCount = totalHeader ? parseInt(totalHeader, 10) : 0;
      const suggestions = toSponsorSuggestions(asList<EventSponsorsDTO>(await res.json()));
      return {
        suggestions,
        totalCount: Number.isFinite(totalCount) ? totalCount : suggestions.length,
      };
    }
    const extraParams = new URLSearchParams({
      'tenantId.equals': tenantId,
      'isActive.equals': 'true',
      sort: 'priorityRanking,asc',
    });
    const pageResult = await fetchSponsorsSearchPage({
      query: trimmed,
      extraParams,
      page: 0,
      size: SPONSOR_SUGGESTION_LIMIT,
    });
    return {
      suggestions: toSponsorSuggestions(pageResult.items),
      totalCount: pageResult.totalCount,
    };
  } catch (error) {
    console.error('[fetchSponsorSuggestionsServer] Error:', error);
    return empty;
  }
}

/**
 * Type totals for the sponsors filter. Skips banner lookups.
 * Counts follow the same name search as the catalog.
 */
export async function fetchSponsorTypeCountsServer(name?: string): Promise<{
  total: number;
  types: SponsorTypeCount[];
}> {
  const empty = { total: 0, types: [] as SponsorTypeCount[] };
  try {
    const apiBase = getApiBaseUrl();
    if (!apiBase) return empty;
    const tenantId = getTenantId();
    const counts = new Map<string, number>();
    const order: string[] = [];
    let page = 0;
    let total = Number.POSITIVE_INFINITY;
    let seen = 0;
    const trimmed = name?.trim();

    while (seen < total && page < 8) {
      const extraParams = new URLSearchParams({
        'tenantId.equals': tenantId,
        'isActive.equals': 'true',
        sort: 'priorityRanking,asc',
      });
      let list: EventSponsorsDTO[] = [];
      if (trimmed) {
        const pageResult = await fetchSponsorsSearchPage({
          query: trimmed,
          extraParams,
          page,
          size: 100,
        });
        list = pageResult.items;
        if (page === 0) total = pageResult.totalCount;
      } else {
        extraParams.set('page', String(page));
        extraParams.set('size', '100');
        const res = await fetchWithJwtRetry(
          `${apiBase}/api/event-sponsors?${extraParams.toString()}`,
          { method: 'GET', headers: { 'Content-Type': 'application/json' }, cache: 'no-store' },
          'sponsor-type-counts',
        );
        if (!res.ok) return empty;
        list = asList<EventSponsorsDTO>(await res.json());
        if (page === 0) {
          const header = parseInt(res.headers.get('x-total-count') || '', 10);
          total = Number.isFinite(header) ? header : list.length;
        }
      }
      for (const sponsor of list) {
        const type = (sponsor.type || '').trim();
        if (!type) continue;
        if (!counts.has(type)) order.push(type);
        counts.set(type, (counts.get(type) ?? 0) + 1);
      }
      seen += list.length;
      if (list.length === 0) break;
      page += 1;
    }

    return {
      total: Number.isFinite(total) ? total : seen,
      types: order.map((type) => ({ type, count: counts.get(type) ?? 0 })),
    };
  } catch (error) {
    console.error('[fetchSponsorTypeCountsServer] Error:', error);
    return empty;
  }
}

/**
 * Active sponsors for the homepage. Never returns more than HOMEPAGE_SPONSOR_LIMIT.
 */
export async function fetchHomepageSponsorsServer(
  limit = HOMEPAGE_SPONSOR_LIMIT,
): Promise<HomepageSponsor[]> {
  const capped = Math.min(Math.max(1, limit), HOMEPAGE_SPONSOR_LIMIT);
  const { sponsors } = await fetchSponsorsCatalogServer({ page: 0, size: capped });
  return sponsors.slice(0, HOMEPAGE_SPONSOR_LIMIT);
}

/** Active executive committee (organization committee) members by priority. */
export async function fetchExecutiveTeamServer(size = 6): Promise<ExecutiveCommitteeTeamMemberDTO[]> {
  try {
    const apiBase = getApiBaseUrl();
    if (!apiBase) {
      console.error('[fetchExecutiveTeamServer] API base URL not configured');
      return [];
    }

    const pageSize = 100;
    const kept: ExecutiveCommitteeTeamMemberDTO[] = [];
    let seen = 0;
    let page = 0;
    let total = Number.POSITIVE_INFINITY;
    while (kept.length < size && seen < total && page < 10) {
      const params = new URLSearchParams({
        'tenantId.equals': getTenantId(),
        'isActive.equals': 'true',
        sort: 'priorityOrder,asc',
        page: String(page),
        size: String(pageSize),
      });
      const res = await fetchWithJwtRetry(
        `${apiBase}/api/executive-committee-team-members?${params.toString()}`,
        { method: 'GET', headers: { 'Content-Type': 'application/json' }, cache: 'no-store' },
        'homepage-executive-team',
      );
      if (!res.ok) {
        console.error('[fetchExecutiveTeamServer] executive-committee-team-members failed:', res.status);
        if (page === 0) return [];
        break;
      }
      const reported = Number.parseInt(res.headers.get('x-total-count') || '', 10);
      if (Number.isFinite(reported)) total = reported;
      const batch = parseExecutiveCommitteeTeamMembersResponse(await res.json());
      seen += batch.length;
      for (const row of batch) {
        if (!isPublishableExecutive(row)) continue;
        // Keep honorifics / fake inboxes out of the signed-out homepage HTML.
        kept.push({
          ...row,
          title: publishableText(row.title) || '',
          designation: publishableText(row.designation) || '',
          bio: publishableText(row.bio) || '',
          email: isPublicContactEmail(row.email) ? row.email : undefined,
        });
      }
      if (batch.length < pageSize) break;
      page += 1;
    }

    return kept.slice(0, size);
  } catch (error) {
    console.error('[fetchExecutiveTeamServer] Error:', error);
    return [];
  }
}
