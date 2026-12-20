import { EventOrganizerRole } from "@prisma/client";

export interface SkillMatchResult {
  matchedCount: number;
  requiredCount: number;
  matchedSkillIds: string[];
  recommended: boolean;
}

/**
 * Computes skill match counts and the explore recommendation rule:
 * recommended = requiredCount > 0 && matchedCount * 2 >= requiredCount (>= 50% with >= 1 required skill).
 */
export function computeSkillMatch(
  viewerSkillIds: ReadonlySet<string>,
  requiredSkillIds: readonly string[]
): SkillMatchResult {
  const uniqueRequired = Array.from(new Set(requiredSkillIds));
  const matchedSkillIds = uniqueRequired.filter((id) => viewerSkillIds.has(id));
  const requiredCount = uniqueRequired.length;
  const matchedCount = matchedSkillIds.length;
  const recommended = requiredCount > 0 && matchedCount * 2 >= requiredCount;

  return {
    matchedCount,
    requiredCount,
    matchedSkillIds,
    recommended,
  };
}

export interface ExploreSortableVacancy {
  id: string;
  createdAt: Date;
  official: boolean;
  recommended: boolean;
}

/**
 * Deterministic comparator for Explore vacancies (FR-029):
 * 1. recommended desc
 * 2. event official desc
 * 3. createdAt desc
 * 4. id asc
 */
export function compareExploreVacancies(
  a: ExploreSortableVacancy,
  b: ExploreSortableVacancy
): number {
  if (a.recommended !== b.recommended) {
    return a.recommended ? -1 : 1;
  }
  if (a.official !== b.official) {
    return a.official ? -1 : 1;
  }
  const timeDiff = b.createdAt.getTime() - a.createdAt.getTime();
  if (timeDiff !== 0) {
    return timeDiff;
  }
  return a.id.localeCompare(b.id);
}

export interface DashboardSortableRecommendation {
  id: string;
  createdAt: Date;
  official: boolean;
  matchedCount: number;
}

/**
 * Deterministic comparator for Student Dashboard top-5 recommendations (FR-034):
 * 1. matchedCount desc
 * 2. event official desc
 * 3. createdAt desc
 * 4. id asc
 */
export function compareDashboardRecommendations(
  a: DashboardSortableRecommendation,
  b: DashboardSortableRecommendation
): number {
  if (a.matchedCount !== b.matchedCount) {
    return b.matchedCount - a.matchedCount;
  }
  if (a.official !== b.official) {
    return a.official ? -1 : 1;
  }
  const timeDiff = b.createdAt.getTime() - a.createdAt.getTime();
  if (timeDiff !== 0) {
    return timeDiff;
  }
  return a.id.localeCompare(b.id);
}

export interface OrganizerCandidate {
  role: EventOrganizerRole;
  createdAt: Date;
  id: string;
  name: string;
}

const ORGANIZER_DISPLAY_PRIORITY: Record<EventOrganizerRole, number> = {
  creator: 0,
  owner: 1,
  manager: 2,
};

/**
 * Picks the primary organizer name to display on vacancy/event cards:
 * creator preferred, else earliest owner, else earliest manager (ordered by createdAt asc, id asc).
 */
export function pickDisplayOrganizer(
  organizers: readonly OrganizerCandidate[]
): OrganizerCandidate | null {
  if (organizers.length === 0) return null;

  const sorted = [...organizers].sort((a, b) => {
    const roleDiff =
      ORGANIZER_DISPLAY_PRIORITY[a.role] - ORGANIZER_DISPLAY_PRIORITY[b.role];
    if (roleDiff !== 0) return roleDiff;
    const timeDiff = a.createdAt.getTime() - b.createdAt.getTime();
    if (timeDiff !== 0) return timeDiff;
    return a.id.localeCompare(b.id);
  });

  return sorted[0] ?? null;
}
