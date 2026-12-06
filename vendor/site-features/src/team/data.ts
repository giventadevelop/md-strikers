import { getList, type SfBackend } from '../core/backend';
import { isPublicContactEmail, isPublishableExecutive, publishableText } from '../sports/names';
import type { SfTeamMember } from './types';

function sanitizePublicExecutive(member: SfTeamMember): SfTeamMember {
  return {
    ...member,
    title: publishableText(member.title) || null,
    designation: publishableText(member.designation) || null,
    bio: publishableText(member.bio) || null,
    email: isPublicContactEmail(member.email) ? member.email : null,
  };
}

/** Active executive committee members in priority order (GET /api/executive-committee-team-members). */
export async function loadExecutiveTeam(backend: SfBackend): Promise<SfTeamMember[]> {
  const { items } = await getList<SfTeamMember>(backend, '/api/executive-committee-team-members', {
    'isActive.equals': true,
    sort: 'priorityOrder,asc',
    size: 200,
  });
  return items.filter(isPublishableExecutive).map(sanitizePublicExecutive);
}

/** Expertise is stored as a JSON array or a comma-separated string. */
export function parseExpertise(expertise?: string | null): string[] {
  if (!expertise) return [];
  try {
    const parsed = JSON.parse(expertise);
    if (Array.isArray(parsed)) return parsed.map((x) => String(x).trim()).filter(Boolean);
  } catch {
    /* fall through to comma list */
  }
  return expertise.split(',').map((x) => x.trim()).filter(Boolean);
}

export const memberName = (m: SfTeamMember) => `${m.firstName ?? ''} ${m.lastName ?? ''}`.trim();
export const memberRole = (m: SfTeamMember) =>
  publishableText(m.designation) || publishableText(m.title) || '';
