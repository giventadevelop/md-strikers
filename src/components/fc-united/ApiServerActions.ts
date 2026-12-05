'use server';

import { todayInTimezone } from '@adwiise/site-features/events';
import { getApiBaseUrl, getTenantId } from '@/lib/env';
import { fetchWithJwtRetry } from '@/lib/proxyHandler';
import type {
  EventDetailsDTO,
  EventSponsorsDTO,
  ExecutiveCommitteeTeamMemberDTO,
  LastMatchDTO,
  LeagueClubDTO,
  LeagueDTO,
  LeagueMatchDTO,
  LeagueStandingRowDTO,
  TeamGroupDTO,
  TeamGroupMembershipDTO,
  TeamMemberDTO,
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
import { buildSportProfiles, rosterSportRoles, type SportProfileView } from './playerSportProfiles';
import { isPublishableExecutive, publicPlayerName } from './publicRosterText';

const FIRST_TEAM_SLUG = 'first-team';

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

/**
 * Load First Team squad for the homepage carousel from the backend API.
 * Images are expected as absolute S3 URLs in profileImageUrl.
 */
export async function fetchFirstTeamSquadPlayersServer(): Promise<FcSquadPlayer[]> {
  try {
    const apiBase = getApiBaseUrl();
    if (!apiBase) {
      console.error('[fetchFirstTeamSquadPlayersServer] API base URL not configured');
      return [];
    }

    const tenantId = getTenantId();
    const groupParams = new URLSearchParams({
      'slug.equals': FIRST_TEAM_SLUG,
      'tenantId.equals': tenantId,
      'isActive.equals': 'true',
      size: '1',
    });

    const groupRes = await fetchWithJwtRetry(
      `${apiBase}/api/team-groups?${groupParams.toString()}`,
      { method: 'GET', headers: { 'Content-Type': 'application/json' }, cache: 'no-store' },
      'first-team-group',
    );

    if (!groupRes.ok) {
      console.error('[fetchFirstTeamSquadPlayersServer] team-groups failed:', groupRes.status);
      return [];
    }

    const groups = asList<TeamGroupDTO>(await groupRes.json());
    const group = groups[0];
    if (!group?.id) {
      console.warn('[fetchFirstTeamSquadPlayersServer] No first-team group found');
      return [];
    }

    const memberParams = new URLSearchParams({
      'teamGroupId.equals': String(group.id),
      'tenantId.equals': tenantId,
      'isActive.equals': 'true',
      sort: 'priorityOrder,asc',
      size: '100',
    });

    const memberRes = await fetchWithJwtRetry(
      `${apiBase}/api/team-members?${memberParams.toString()}`,
      { method: 'GET', headers: { 'Content-Type': 'application/json' }, cache: 'no-store' },
      'first-team-members',
    );

    if (!memberRes.ok) {
      console.error('[fetchFirstTeamSquadPlayersServer] team-members failed:', memberRes.status);
      return [];
    }

    const members = asList<TeamMemberDTO>(await memberRes.json());
    return members
      .filter((m) => m.profileImageUrl && m.profileImageUrl.trim().length > 0)
      .map((m, index) => {
        const numFromJersey =
          m.jerseyNumber != null && Number.isFinite(m.jerseyNumber)
            ? String(m.jerseyNumber).padStart(2, '0')
            : String(index + 1).padStart(2, '0');
        const name = publicPlayerName(m);
        const role =
          (m.lineupSubtitle && m.lineupSubtitle.trim()) ||
          (m.designation && m.designation.trim()) ||
          'First Team';
        return {
          img: m.profileImageUrl!.trim(),
          num: numFromJersey,
          name,
          role,
        };
      });
  } catch (error) {
    console.error('[fetchFirstTeamSquadPlayersServer] Error:', error);
    return [];
  }
}

export type PublicRosterPlayer = {
  id: number;
  name: string;
  givenName: string;
  familyName: string;
  role: string;
  position: string;
  jersey: string;
  imageUrl: string;
  /** Primary squad on the member row. Used when membership rows are missing. */
  primaryGroupId?: number | null;
  /** Sports this player is listed in, with the position played in each one. */
  sportRoles?: { id: string; label: string; position: string; jersey: string }[];
};

export type PublicSquadOption = {
  id: number;
  name: string;
  slug: string;
  categoryLabel: string;
};

export type PublicSquadMembership = {
  teamMemberId: number;
  teamGroupId: number;
  jerseyNumber?: number | null;
  position?: string;
  isActive?: boolean;
};

export type PublicPlayerAchievement = {
  id: number;
  title: string;
  description: string;
  achievementDate: string;
  category: string;
  categoryLabel: string;
  issuer: string;
};

export type PublicAchievementGroup = {
  heading: string;
  items: PublicPlayerAchievement[];
};

export type PublicPlayerMatch = {
  dateLabel: string;
  opponent: string;
  competition: string;
  home: boolean;
  homeScore: number;
  awayScore: number;
  result: string;
  goals: number;
  assists: number;
  minutes: number;
  passAccuracy: number | null;
  kickoff: string;
};

export type PublicPlayerDetail = PublicRosterPlayer & {
  fullName: string;
  preferredName: string;
  bio: string;
  skills: string[];
  nationality: string;
  dateOfBirth: string;
  ageLabel: string;
  spokenLanguages: string;
  preferredFoot: string;
  heightLabel: string;
  weightLabel: string;
  bodyBuild: string;
  clubName: string;
  leagueDivision: string;
  secondaryPositions: string;
  seasonLabel: string;
  seasonAppearances: number | null;
  seasonGoals: number | null;
  seasonAssists: number | null;
  seasonMinutes: number | null;
  seasonWins: number | null;
  seasonDraws: number | null;
  seasonLosses: number | null;
  passAccuracy: number | null;
  shotAccuracy: number | null;
  topSpeedKmh: number | null;
  careerAppearances: number | null;
  careerGoals: number | null;
  careerAssists: number | null;
  gpaLabel: string;
  academicScore: string;
  coachName: string;
  coachEmail: string;
  coachPhone: string;
  joinDate: string;
  links: { label: string; href: string }[];
  achievements: PublicPlayerAchievement[];
  achievementGroups: PublicAchievementGroup[];
  matches: PublicPlayerMatch[];
  sports: SportProfileView[];
};

function playerName(member: TeamMemberDTO): string {
  return publicPlayerName(member);
}

function playerRole(member: TeamMemberDTO): string {
  return member.designation?.trim() || member.lineupSubtitle?.trim() || '';
}

function parseSkills(raw?: string): string[] {
  if (!raw?.trim()) return [];
  if (raw.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item).trim()).filter(Boolean);
      }
    } catch {
      return [raw.trim()];
    }
  }
  return raw
    .split(/[,|]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function footLabel(value?: string): string {
  if (value === 'LEFT') return 'Left';
  if (value === 'RIGHT') return 'Right';
  if (value === 'BOTH') return 'Both';
  return '';
}

function formatIsoDate(value?: string): string {
  if (!value) return '';
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

function shortMatchDate(value?: string): string {
  if (!value) return '';
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return '';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${String(date.getDate()).padStart(2, '0')} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

function finiteNumber(value: unknown): number | null {
  if (value == null || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function ageLabel(value?: string): string {
  if (!value) return '';
  const dob = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(dob.getTime())) return '';
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const monthDelta = today.getMonth() - dob.getMonth();
  if (monthDelta < 0 || (monthDelta === 0 && today.getDate() < dob.getDate())) age -= 1;
  return age > 0 && age < 80 ? `${age} years` : '';
}

function detailName(member: TeamMemberDTO): string {
  const first = member.firstName?.trim() || '';
  const last = member.lastName?.trim() || '';
  const full = [first, last].filter(Boolean).join(' ');
  if (full && first.toLowerCase() !== 'player') return full;
  return member.preferredName?.trim() || playerName(member);
}

function parseMatches(raw?: string): PublicPlayerMatch[] {
  if (!raw?.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item) => {
      if (!item || typeof item !== 'object') return [];
      const row = item as Record<string, unknown>;
      const opponent = String(row.opponent || '').trim();
      if (!opponent) return [];
      const result = String(row.result || '').trim().toUpperCase();
      return [
        {
          dateLabel: shortMatchDate(String(row.date || '')),
          opponent,
          competition: String(row.competition || '').trim(),
          home: row.home !== false,
          homeScore: finiteNumber(row.homeScore) ?? 0,
          awayScore: finiteNumber(row.awayScore) ?? 0,
          result: result === 'WIN' || result === 'LOSS' || result === 'DRAW' ? result : '',
          goals: finiteNumber(row.goals) ?? 0,
          assists: finiteNumber(row.assists) ?? 0,
          minutes: finiteNumber(row.minutes) ?? 0,
          passAccuracy: finiteNumber(row.passAccuracy),
          kickoff: String(row.kickoff || '').trim(),
        },
      ];
    });
  } catch {
    return [];
  }
}

function toRosterPlayer(member: TeamMemberDTO): PublicRosterPlayer {
  return {
    id: member.id as number,
    name: playerName(member),
    givenName: member.firstName?.trim() || '',
    familyName: member.lastName?.trim() || '',
    role: playerRole(member),
    position: member.position?.trim() || '',
    jersey: member.jerseyNumber != null && Number.isFinite(member.jerseyNumber) ? String(member.jerseyNumber) : '',
    imageUrl: member.profileImageUrl?.trim() || '',
    primaryGroupId: member.teamGroupId ?? null,
    sportRoles: rosterSportRoles(member.sportProfiles, {
      position: member.position?.trim() || '',
      jersey: member.jerseyNumber != null && Number.isFinite(member.jerseyNumber) ? String(member.jerseyNumber) : '',
    }),
  };
}

/** Active squads for the team-page filter. */
export async function fetchPublicSquadsServer(): Promise<PublicSquadOption[]> {
  try {
    const apiBase = getApiBaseUrl();
    if (!apiBase) return [];
    const params = new URLSearchParams({
      'tenantId.equals': getTenantId(),
      'isActive.equals': 'true',
      sort: 'displayOrder,asc',
      size: '100',
    });
    const response = await fetchWithJwtRetry(
      `${apiBase}/api/team-groups?${params.toString()}`,
      { method: 'GET', headers: { 'Content-Type': 'application/json' }, cache: 'no-store' },
      'public-squads',
    );
    if (!response.ok) return [];
    return asList<TeamGroupDTO>(await response.json())
      .filter((group) => group.id != null && group.name)
      .map((group) => ({
        id: group.id as number,
        name: group.name,
        slug: group.slug?.trim() || '',
        categoryLabel: group.categoryLabel?.trim() || '',
      }));
  } catch (error) {
    console.error('[fetchPublicSquadsServer] Error:', error);
    return [];
  }
}

/** Squad assignments used to filter the public roster. */
export async function fetchPublicSquadMembershipsServer(): Promise<PublicSquadMembership[]> {
  try {
    const apiBase = getApiBaseUrl();
    if (!apiBase) return [];
    const params = new URLSearchParams({
      'tenantId.equals': getTenantId(),
      size: '2000',
    });
    const response = await fetchWithJwtRetry(
      `${apiBase}/api/team-group-memberships?${params.toString()}`,
      { method: 'GET', headers: { 'Content-Type': 'application/json' }, cache: 'no-store' },
      'public-squad-memberships',
    );
    if (!response.ok) return [];
    return asList<TeamGroupMembershipDTO>(await response.json())
      .filter((row) => row.teamMemberId != null && row.teamGroupId != null)
      .map((row) => ({
        teamMemberId: row.teamMemberId,
        teamGroupId: row.teamGroupId,
        jerseyNumber: row.jerseyNumber,
        position: row.position,
        isActive: row.isActive,
      }));
  } catch (error) {
    console.error('[fetchPublicSquadMembershipsServer] Error:', error);
    return [];
  }
}

/** Every active member once. The team page filters this list by squad membership. */
export async function fetchPublicRosterServer(): Promise<PublicRosterPlayer[]> {
  try {
    const apiBase = getApiBaseUrl();
    if (!apiBase) return [];
    const tenantId = getTenantId();
    const memberParams = new URLSearchParams({
      'tenantId.equals': tenantId,
      'isActive.equals': 'true',
      sort: 'priorityOrder,asc',
      size: '500',
    });
    const memberRes = await fetchWithJwtRetry(
      `${apiBase}/api/team-members?${memberParams.toString()}`,
      { method: 'GET', headers: { 'Content-Type': 'application/json' }, cache: 'no-store' },
      'public-roster',
    );
    if (!memberRes.ok) return [];
    const seen = new Set<number>();
    return asList<TeamMemberDTO>(await memberRes.json())
      .filter((member) => member.id != null)
      .filter((member) => {
        const id = member.id as number;
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      })
      .map(toRosterPlayer);
  } catch (error) {
    console.error('[fetchPublicRosterServer] Error:', error);
    return [];
  }
}

export type PublicLeagueBundle = {
  league: LeagueDTO;
  rows: LeagueStandingRowDTO[];
};

async function leagueList(query: string): Promise<LeagueDTO[]> {
  const apiBase = getApiBaseUrl();
  if (!apiBase) return [];
  const response = await fetchWithJwtRetry(
    `${apiBase}/api/leagues?${query}`,
    { method: 'GET', headers: { 'Content-Type': 'application/json' }, cache: 'no-store' },
    'public-leagues',
  );
  if (!response.ok) return [];
  return asList<LeagueDTO>(await response.json()).filter((league) => league.id != null && league.slug);
}

export async function fetchPublishedLeaguesServer(): Promise<LeagueDTO[]> {
  try {
    const params = new URLSearchParams({
      'tenantId.equals': getTenantId(),
      'isPublished.equals': 'true',
      sort: 'homepageDisplayOrder,asc',
      size: '100',
    });
    return await leagueList(params.toString());
  } catch (error) {
    console.error('[fetchPublishedLeaguesServer] Error:', error);
    return [];
  }
}

export async function fetchPublishedLeagueCatalogServer(): Promise<
  { league: LeagueDTO; clubs: LeagueClubDTO[]; matches: LeagueMatchDTO[]; rows: LeagueStandingRowDTO[] }[]
> {
  try {
    const leagues = await fetchPublishedLeaguesServer();
    return Promise.all(
      leagues.map(async (league) => {
        const id = league.id as number;
        const [clubs, matches, rows] = await Promise.all([
          fetchLeagueClubsServer(id),
          fetchLeagueMatchesServer(id),
          fetchLeagueStandingsServer(id),
        ]);
        return { league, clubs, matches, rows };
      }),
    );
  } catch (error) {
    console.error('[fetchPublishedLeagueCatalogServer] Error:', error);
    return [];
  }
}

export async function fetchHomepageLeagueTablesServer(): Promise<PublicLeagueBundle[]> {
  try {
    const params = new URLSearchParams({
      'tenantId.equals': getTenantId(),
      'isPublished.equals': 'true',
      'showOnHomepage.equals': 'true',
      sort: 'homepageDisplayOrder,asc',
      size: '20',
    });
    const leagues = await leagueList(params.toString());
    return Promise.all(
      leagues.map(async (league) => ({
        league,
        rows: await fetchLeagueStandingsServer(league.id as number),
      })),
    );
  } catch (error) {
    console.error('[fetchHomepageLeagueTablesServer] Error:', error);
    return [];
  }
}

export async function fetchLeagueBySlugServer(slug: string): Promise<LeagueDTO | null> {
  try {
    const params = new URLSearchParams({
      'tenantId.equals': getTenantId(),
      'slug.equals': slug,
      'isPublished.equals': 'true',
      size: '1',
    });
    const leagues = await leagueList(params.toString());
    return leagues[0] ?? null;
  } catch (error) {
    console.error('[fetchLeagueBySlugServer] Error:', error);
    return null;
  }
}

export async function fetchLeagueStandingsServer(leagueId: number): Promise<LeagueStandingRowDTO[]> {
  try {
    const apiBase = getApiBaseUrl();
    if (!apiBase) return [];
    const response = await fetchWithJwtRetry(
      `${apiBase}/api/leagues/${leagueId}/standings-table`,
      { method: 'GET', headers: { 'Content-Type': 'application/json' }, cache: 'no-store' },
      'league-standings-table',
    );
    if (!response.ok) return [];
    return asList<LeagueStandingRowDTO>(await response.json());
  } catch (error) {
    console.error('[fetchLeagueStandingsServer] Error:', error);
    return [];
  }
}

export async function fetchLeagueClubsServer(leagueId: number): Promise<LeagueClubDTO[]> {
  try {
    const apiBase = getApiBaseUrl();
    if (!apiBase) return [];
    const params = new URLSearchParams({
      'tenantId.equals': getTenantId(),
      'leagueId.equals': String(leagueId),
      sort: 'displayOrder,asc',
      size: '100',
    });
    const response = await fetchWithJwtRetry(
      `${apiBase}/api/league-clubs?${params.toString()}`,
      { method: 'GET', headers: { 'Content-Type': 'application/json' }, cache: 'no-store' },
      'league-clubs',
    );
    if (!response.ok) return [];
    return asList<LeagueClubDTO>(await response.json());
  } catch (error) {
    console.error('[fetchLeagueClubsServer] Error:', error);
    return [];
  }
}

export async function fetchLeagueMatchesServer(leagueId: number): Promise<LeagueMatchDTO[]> {
  try {
    const apiBase = getApiBaseUrl();
    if (!apiBase) return [];
    const params = new URLSearchParams({
      'tenantId.equals': getTenantId(),
      'leagueId.equals': String(leagueId),
      sort: 'playedAt,asc',
      size: '200',
    });
    const response = await fetchWithJwtRetry(
      `${apiBase}/api/league-matches?${params.toString()}`,
      { method: 'GET', headers: { 'Content-Type': 'application/json' }, cache: 'no-store' },
      'league-matches',
    );
    if (!response.ok) return [];
    return asList<LeagueMatchDTO>(await response.json());
  } catch (error) {
    console.error('[fetchLeagueMatchesServer] Error:', error);
    return [];
  }
}

const ACHIEVEMENT_SECTIONS: Record<string, { heading: string; order: number }> = {
  MEDAL: { heading: 'Medals', order: 1 },
  TROPHY: { heading: 'Trophies', order: 2 },
  RECOGNITION: { heading: 'Recognition', order: 3 },
  HONOR: { heading: 'Recognition', order: 3 },
  AWARD: { heading: 'Awards', order: 4 },
  CAP: { heading: 'Caps', order: 5 },
  OTHER: { heading: 'Other', order: 9 },
};

function readableCategory(code: string): string {
  const labels: Record<string, string> = {
    MEDAL: 'Medal',
    TROPHY: 'Trophy',
    RECOGNITION: 'Recognition',
    HONOR: 'Honor',
    AWARD: 'Award',
    CAP: 'Cap',
    OTHER: 'Other',
  };
  if (labels[code]) return labels[code];
  if (!code) return '';
  return code
    .toLowerCase()
    .split(/[_-]/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function groupAchievements(items: PublicPlayerAchievement[]): PublicAchievementGroup[] {
  const groups = new Map<string, PublicAchievementGroup & { order: number }>();
  for (const item of items) {
    const known = ACHIEVEMENT_SECTIONS[item.category];
    const heading = known?.heading || item.categoryLabel || 'Other';
    const order = known?.order ?? 8;
    const existing = groups.get(heading);
    if (existing) existing.items.push(item);
    else groups.set(heading, { heading, order, items: [item] });
  }
  return [...groups.values()].sort((a, b) => a.order - b.order).map(({ heading, items: rows }) => ({ heading, items: rows }));
}

export async function fetchPublicPlayerServer(id: number): Promise<PublicPlayerDetail | null> {
  try {
    const apiBase = getApiBaseUrl();
    if (!apiBase || !Number.isFinite(id)) return null;
    const tenantId = getTenantId();
    const res = await fetchWithJwtRetry(
      `${apiBase}/api/team-members/${id}`,
      { method: 'GET', headers: { 'Content-Type': 'application/json' }, cache: 'no-store' },
      'public-player',
    );
    if (!res.ok) return null;
    const member = (await res.json()) as TeamMemberDTO;
    if (!member?.id || member.tenantId !== tenantId || member.isActive === false) return null;

    let achievements: PublicPlayerAchievement[] = [];
    const achievementParams = new URLSearchParams({
      'teamMemberId.equals': String(member.id),
      'tenantId.equals': tenantId,
      sort: 'displayOrder,asc',
      size: '100',
    });
    const [achievementRes, categoryRes] = await Promise.all([
      fetchWithJwtRetry(
        `${apiBase}/api/team-member-achievements?${achievementParams.toString()}`,
        { method: 'GET', headers: { 'Content-Type': 'application/json' }, cache: 'no-store' },
        'public-player-achievements',
      ),
      fetchWithJwtRetry(
        `${apiBase}/api/achievement-categories?size=500&sort=sortOrder,asc`,
        {
          method: 'GET',
          headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
          cache: 'no-store',
        },
        'public-achievement-categories',
      ),
    ]);
    const categoryLabels = new Map<string, string>();
    if (categoryRes.ok) {
      const rows = asList<{ code?: string; label?: string; tenantId?: string | null }>(await categoryRes.json());
      for (const row of rows) {
        const code = row.code?.trim();
        const label = row.label?.trim();
        if (!code || !label) continue;
        if (!categoryLabels.has(code) || row.tenantId === tenantId) categoryLabels.set(code, label);
      }
    }
    if (achievementRes.ok) {
      achievements = asList<{
        id?: number;
        title?: string;
        description?: string;
        achievementDate?: string;
        category?: string;
        issuer?: string;
      }>(await achievementRes.json())
        .filter((row) => row.id != null && row.title?.trim())
        .map((row) => {
          const category = row.category?.trim() || '';
          return {
            id: row.id as number,
            title: row.title!.trim(),
            description: row.description?.trim() || '',
            achievementDate: formatIsoDate(row.achievementDate),
            category,
            categoryLabel: categoryLabels.get(category) || readableCategory(category),
            issuer: row.issuer?.trim() || '',
          };
        });
    }
    const achievementGroups = groupAchievements(achievements);

    const links = [
      member.instagramUrl?.trim() ? { label: 'Instagram', href: member.instagramUrl.trim() } : null,
      member.linkedinUrl?.trim() ? { label: 'LinkedIn', href: member.linkedinUrl.trim() } : null,
      member.twitterUrl?.trim() ? { label: 'X', href: member.twitterUrl.trim() } : null,
      member.websiteUrl?.trim() ? { label: 'Website', href: member.websiteUrl.trim() } : null,
    ].filter((link): link is { label: string; href: string } => link != null);

    const heightCm = finiteNumber(member.heightCm);
    const weightKg = finiteNumber(member.weightKg);
    const gpa = finiteNumber(member.gpa);
    const fullName = [member.firstName, member.lastName]
      .map((part) => part?.trim())
      .filter(Boolean)
      .join(' ');

    return {
      id: member.id,
      name: detailName(member),
      givenName: member.firstName?.trim() || '',
      familyName: member.lastName?.trim() || '',
      fullName: fullName && member.firstName?.trim().toLowerCase() !== 'player' ? fullName : detailName(member),
      preferredName: member.preferredName?.trim() || '',
      role: playerRole(member),
      position: member.position?.trim() || '',
      jersey:
        member.jerseyNumber != null && Number.isFinite(member.jerseyNumber) ? String(member.jerseyNumber) : '',
      imageUrl: member.profileImageUrl?.trim() || '',
      bio: member.bio?.trim() || '',
      skills: parseSkills(member.expertise),
      nationality: member.nationality?.trim() || '',
      dateOfBirth: formatIsoDate(member.dateOfBirth),
      ageLabel: ageLabel(member.dateOfBirth),
      spokenLanguages: member.spokenLanguages?.trim() || '',
      preferredFoot: footLabel(member.preferredFoot),
      heightLabel: heightCm != null ? `${(heightCm / 100).toFixed(2)} m` : '',
      weightLabel: weightKg != null ? `${weightKg} kg` : '',
      bodyBuild: member.bodyBuild?.trim() || '',
      clubName: member.clubName?.trim() || '',
      leagueDivision: member.leagueDivision?.trim() || '',
      secondaryPositions: member.secondaryPositions?.trim() || '',
      seasonLabel: member.seasonLabel?.trim() || '',
      seasonAppearances: finiteNumber(member.seasonAppearances),
      seasonGoals: finiteNumber(member.seasonGoals),
      seasonAssists: finiteNumber(member.seasonAssists),
      seasonMinutes: finiteNumber(member.seasonMinutes),
      seasonWins: finiteNumber(member.seasonWins),
      seasonDraws: finiteNumber(member.seasonDraws),
      seasonLosses: finiteNumber(member.seasonLosses),
      passAccuracy: finiteNumber(member.passAccuracyPct),
      shotAccuracy: finiteNumber(member.shotAccuracyPct),
      topSpeedKmh: finiteNumber(member.topSpeedKmh),
      careerAppearances: finiteNumber(member.careerAppearances),
      careerGoals: finiteNumber(member.careerGoals),
      careerAssists: finiteNumber(member.careerAssists),
      gpaLabel: gpa != null ? gpa.toFixed(2) : '',
      academicScore: member.academicScore?.trim() || '',
      coachName: member.coachName?.trim() || '',
      coachEmail: member.coachEmail?.trim() || '',
      coachPhone: member.coachPhone?.trim() || '',
      joinDate: formatIsoDate(member.joinDate),
      links,
      achievements,
      achievementGroups,
      matches: parseMatches(member.recentMatches),
      sports: buildSportProfiles(member.sportProfiles, {
        position: member.position?.trim() || '',
        secondaryPositions: member.secondaryPositions?.trim() || '',
        jersey:
          member.jerseyNumber != null && Number.isFinite(member.jerseyNumber) ? String(member.jerseyNumber) : '',
        seasonLabel: member.seasonLabel?.trim() || '',
        seasonWins: finiteNumber(member.seasonWins),
        seasonLosses: finiteNumber(member.seasonLosses),
        seasonDraws: finiteNumber(member.seasonDraws),
        seasonGoals: finiteNumber(member.seasonGoals),
        seasonAssists: finiteNumber(member.seasonAssists),
        seasonAppearances: finiteNumber(member.seasonAppearances),
        seasonMinutes: finiteNumber(member.seasonMinutes),
        passAccuracy: finiteNumber(member.passAccuracyPct),
        shotAccuracy: finiteNumber(member.shotAccuracyPct),
        topSpeedKmh: finiteNumber(member.topSpeedKmh),
        careerAppearances: finiteNumber(member.careerAppearances),
        careerGoals: finiteNumber(member.careerGoals),
        careerAssists: finiteNumber(member.careerAssists),
        preferredFoot: footLabel(member.preferredFoot),
        bodyBuild: member.bodyBuild?.trim() || '',
        leagueDivision: member.leagueDivision?.trim() || '',
        role: playerRole(member),
        dateOfBirth: formatIsoDate(member.dateOfBirth),
        spokenLanguages: member.spokenLanguages?.trim() || '',
        gpaLabel: gpa != null ? gpa.toFixed(2) : '',
        academicScore: member.academicScore?.trim() || '',
        coachName: member.coachName?.trim() || '',
        coachPhone: member.coachPhone?.trim() || '',
        skills: parseSkills(member.expertise),
        matches: parseMatches(member.recentMatches),
      }),
    };
  } catch (error) {
    console.error('[fetchPublicPlayerServer] Error:', error);
    return null;
  }
}

function finiteStat(value: number | null | undefined): number | null {
  return value != null && Number.isFinite(value) ? value : null;
}

export type TeamMemberImageTitle = {
  id: number;
  title: string;
  designation: string;
  profileImageUrl: string;
  position: string;
  jerseyNumber: number | null;
  seasonLabel: string;
  seasonAppearances: number | null;
  seasonGoals: number | null;
  seasonAssists: number | null;
  careerAppearances: number | null;
  careerGoals: number | null;
  careerAssists: number | null;
};

export type LastMatchCard = {
  id: number;
  home: string;
  away: string;
  date: string;
  score: [string, string];
  league: string;
  title: string;
  homeName: string;
  awayName: string;
  matchKind: 'PAST' | 'UPCOMING';
};

/** Team names come from last_matches.title written as "Home vs Away". */
function splitMatchTitle(title: string): [string, string] {
  const parts = title.split(/\s+vs\.?\s+/i);
  return parts.length === 2 ? [parts[0].trim(), parts[1].trim()] : ['', ''];
}

/**
 * Raw team_members rows for display: profile image, title, designation (no UI copy).
 */
export async function fetchTeamMembersImageTitleServer(): Promise<TeamMemberImageTitle[]> {
  try {
    const apiBase = getApiBaseUrl();
    if (!apiBase) {
      console.error('[fetchTeamMembersImageTitleServer] API base URL not configured');
      return [];
    }

    const tenantId = getTenantId();
    const params = new URLSearchParams({
      'tenantId.equals': tenantId,
      'isActive.equals': 'true',
      sort: 'priorityOrder,asc',
      size: '100',
    });

    const res = await fetchWithJwtRetry(
      `${apiBase}/api/team-members?${params.toString()}`,
      { method: 'GET', headers: { 'Content-Type': 'application/json' }, cache: 'no-store' },
      'team-members-image-title',
    );

    if (!res.ok) {
      console.error('[fetchTeamMembersImageTitleServer] team-members failed:', res.status);
      return [];
    }

    const members = asList<TeamMemberDTO>(await res.json());
    return members
      .filter(
        (m) =>
          m.id != null &&
          m.profileImageUrl &&
          m.profileImageUrl.trim().length > 0 &&
          m.title &&
          m.title.trim().length > 0,
      )
      .map((m) => ({
        id: m.id as number,
        title: publicPlayerName(m),
        designation: (m.designation && m.designation.trim()) || '',
        profileImageUrl: m.profileImageUrl!.trim(),
        position: (m.position && m.position.trim()) || '',
        jerseyNumber: m.jerseyNumber != null && Number.isFinite(m.jerseyNumber) ? m.jerseyNumber : null,
        seasonLabel: (m.seasonLabel && m.seasonLabel.trim()) || '',
        seasonAppearances: finiteStat(m.seasonAppearances),
        seasonGoals: finiteStat(m.seasonGoals),
        seasonAssists: finiteStat(m.seasonAssists),
        careerAppearances: finiteStat(m.careerAppearances),
        careerGoals: finiteStat(m.careerGoals),
        careerAssists: finiteStat(m.careerAssists),
      }));
  } catch (error) {
    console.error('[fetchTeamMembersImageTitleServer] Error:', error);
    return [];
  }
}

/**
 * Homepage Last Match cards from last_matches (S3 logo URLs).
 * Includes PAST and UPCOMING; client toggle filters by matchKind.
 */
export async function fetchLastMatchesServer(): Promise<LastMatchCard[]> {
  try {
    const apiBase = getApiBaseUrl();
    if (!apiBase) {
      console.error('[fetchLastMatchesServer] API base URL not configured');
      return [];
    }

    const tenantId = getTenantId();
    const pageSize = 100;
    const maxRows = 400;
    const rows: LastMatchDTO[] = [];
    let page = 0;
    let total = Number.POSITIVE_INFINITY;
    while (rows.length < maxRows && rows.length < total && page < 10) {
      const params = new URLSearchParams({
        'tenantId.equals': tenantId,
        'isActive.equals': 'true',
        sort: 'priorityOrder,asc',
        page: String(page),
        size: String(pageSize),
      });
      const res = await fetchWithJwtRetry(
        `${apiBase}/api/last-matches?${params.toString()}`,
        { method: 'GET', headers: { 'Content-Type': 'application/json' }, cache: 'no-store' },
        'last-matches',
      );
      if (!res.ok) {
        console.error('[fetchLastMatchesServer] last-matches failed:', res.status);
        if (page === 0) return [];
        break;
      }
      const reported = Number.parseInt(res.headers.get('x-total-count') || '', 10);
      if (Number.isFinite(reported)) total = reported;
      const batch = asList<LastMatchDTO>(await res.json());
      rows.push(...batch);
      if (batch.length < pageSize) break;
      page += 1;
    }
    return rows
      .filter(
        (m) =>
          m.id != null &&
          m.homeLogoUrl &&
          m.awayLogoUrl &&
          m.title &&
          m.matchDateLabel,
      )
      .map((m) => {
        const kindRaw = (m.matchKind || 'PAST').toUpperCase();
        const matchKind: 'PAST' | 'UPCOMING' = kindRaw === 'UPCOMING' ? 'UPCOMING' : 'PAST';
        const [homeName, awayName] = splitMatchTitle(m.title.trim());
        return {
          id: m.id as number,
          home: m.homeLogoUrl.trim(),
          away: m.awayLogoUrl.trim(),
          date: m.matchDateLabel.trim(),
          score: [String(m.homeScore), String(m.awayScore)] as [string, string],
          league: (m.leagueName && m.leagueName.trim()) || '',
          title: m.title.trim(),
          homeName,
          awayName,
          matchKind,
        };
      });
  } catch (error) {
    console.error('[fetchLastMatchesServer] Error:', error);
    return [];
  }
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
export async function fetchEventsCatalogPageServer(): Promise<EventsCatalogPage> {
  const empty: EventsCatalogPage = { events: [], totalCount: 0 };
  try {
    const apiBase = getApiBaseUrl();
    if (!apiBase) return empty;
    const today = todayInTimezone(); // site-local, @adwiise/site-features/events
    const params = new URLSearchParams({
      'tenantId.equals': getTenantId(),
      'isActive.equals': 'true',
      'endDate.greaterThanOrEqual': today,
      sort: 'startDate,asc',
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
    const list = collapseRecurringEvents(normalizeEventDetailsList(await res.json()), false).sort((a, b) =>
      (a.startDate || '').localeCompare(b.startDate || ''),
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
        if (isPublishableExecutive(row)) kept.push(row);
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
