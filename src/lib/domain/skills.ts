import type { Prisma, PrismaClient } from "@prisma/client";
import { AppActionError } from "@/lib/action-result";

export const SKILL_NAME_MAX_LENGTH = 50;
export const SKILL_SUGGESTION_MIN_USERS = 3;
export const SKILL_SUGGESTION_LIMIT = 10;

export type SkillDbClient = PrismaClient | Prisma.TransactionClient;

export function normalizeSkillName(raw: string): string {
  return raw.trim().toLowerCase();
}

export type SkillNameValidation =
  | { ok: true; name: string; normalizedName: string }
  | { ok: false; error: string };

export function validateSkillName(raw: string): SkillNameValidation {
  const name = raw.trim();
  if (name.length === 0) {
    return { ok: false, error: "Nama skill wajib diisi." };
  }
  if (name.length > SKILL_NAME_MAX_LENGTH) {
    return {
      ok: false,
      error: `Nama skill maksimal ${SKILL_NAME_MAX_LENGTH} karakter.`,
    };
  }
  return {
    ok: true,
    name,
    normalizedName: normalizeSkillName(name),
  };
}

export interface NormalizedSkillTag {
  name: string;
  normalizedName: string;
}

/**
 * Normalizes and deduplicates a list of free-form skill tag names case-insensitively.
 * Throws AppActionError if any non-empty tag exceeds 50 characters.
 */
export function dedupeSkillNames(
  rawNames: readonly string[]
): NormalizedSkillTag[] {
  const seen = new Map<string, NormalizedSkillTag>();

  for (const raw of rawNames) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const validated = validateSkillName(trimmed);
    if (!validated.ok) {
      throw new AppActionError(validated.error, "SKILL_VALIDATION");
    }
    if (!seen.has(validated.normalizedName)) {
      seen.set(validated.normalizedName, {
        name: validated.name,
        normalizedName: validated.normalizedName,
      });
    }
  }

  return Array.from(seen.values());
}

/**
 * Counts distinct users across student profile links (UserSkill) and
 * organizer vacancy links (VacancySkill -> owning event creator/organizer).
 */
export function countDistinctSkillUsers(params: {
  studentUserIds: Iterable<string>;
  vacancyUserIds: Iterable<string>;
}): number {
  const distinct = new Set<string>();
  for (const id of params.studentUserIds) {
    if (id) distinct.add(id);
  }
  for (const id of params.vacancyUserIds) {
    if (id) distinct.add(id);
  }
  return distinct.size;
}

export interface SkillSuggestionCandidate {
  id: string;
  name: string;
  normalizedName: string;
  blacklisted: boolean;
  seeded: boolean;
  distinctUserCount: number;
}

/**
 * Returns true if a skill tag is eligible to appear in typeahead suggestions:
 * must not be blacklisted, and must be either seeded OR used by >= 3 distinct users.
 */
export function isEligibleSkillSuggestion(
  candidate: Pick<
    SkillSuggestionCandidate,
    "blacklisted" | "seeded" | "distinctUserCount"
  >
): boolean {
  if (candidate.blacklisted) return false;
  return (
    candidate.seeded ||
    candidate.distinctUserCount >= SKILL_SUGGESTION_MIN_USERS
  );
}

/**
 * Filters and caps skill suggestion candidates by case-insensitive substring query.
 */
export function filterSkillSuggestions(
  candidates: readonly SkillSuggestionCandidate[],
  query: string,
  limit: number = SKILL_SUGGESTION_LIMIT
): Array<{ id: string; name: string }> {
  const normalizedQuery = normalizeSkillName(query);
  if (!normalizedQuery) return [];

  return candidates
    .filter(
      (candidate) =>
        isEligibleSkillSuggestion(candidate) &&
        candidate.normalizedName.includes(normalizedQuery)
    )
    .sort((a, b) => a.name.localeCompare(b.name, "id-ID"))
    .slice(0, limit)
    .map(({ id, name }) => ({ id, name }));
}

/**
 * Finds an existing skill by normalizedName or creates a new free-form skill tag.
 * Refuses blacklisted tags with a safe Indonesian error.
 */
export async function findOrCreateAttachableSkill(
  db: SkillDbClient,
  rawName: string
): Promise<{ id: string; name: string; normalizedName: string }> {
  const validated = validateSkillName(rawName);
  if (!validated.ok) {
    throw new AppActionError(validated.error, "SKILL_VALIDATION");
  }

  const existing = await db.skill.findUnique({
    where: { normalizedName: validated.normalizedName },
    select: {
      id: true,
      name: true,
      normalizedName: true,
      blacklisted: true,
    },
  });

  if (existing) {
    if (existing.blacklisted) {
      throw new AppActionError(
        "Tag skill ini diblokir dan tidak dapat digunakan.",
        "SKILL_BLACKLISTED"
      );
    }
    return {
      id: existing.id,
      name: existing.name,
      normalizedName: existing.normalizedName,
    };
  }

  const created = await db.skill.create({
    data: {
      name: validated.name,
      normalizedName: validated.normalizedName,
      blacklisted: false,
      seeded: false,
    },
    select: {
      id: true,
      name: true,
      normalizedName: true,
    },
  });

  return created;
}

/**
 * Idempotently attaches a non-blacklisted skill tag to a student account.
 */
export async function attachUserSkillIdempotent(
  db: SkillDbClient,
  userId: string,
  input: { skillId?: string; name?: string }
): Promise<{ id: string; name: string }> {
  let skill: { id: string; name: string };

  if (input.skillId) {
    const existing = await db.skill.findUnique({
      where: { id: input.skillId },
      select: { id: true, name: true, blacklisted: true },
    });
    if (!existing) {
      throw new AppActionError("Tag skill tidak ditemukan.", "NOT_FOUND");
    }
    if (existing.blacklisted) {
      throw new AppActionError(
        "Tag skill ini diblokir dan tidak dapat digunakan.",
        "SKILL_BLACKLISTED"
      );
    }
    skill = { id: existing.id, name: existing.name };
  } else if (input.name) {
    const resolved = await findOrCreateAttachableSkill(db, input.name);
    skill = { id: resolved.id, name: resolved.name };
  } else {
    throw new AppActionError("Nama atau ID skill wajib diisi.", "SKILL_VALIDATION");
  }

  await db.userSkill.upsert({
    where: {
      userId_skillId: {
        userId,
        skillId: skill.id,
      },
    },
    create: {
      userId,
      skillId: skill.id,
    },
    update: {},
  });

  return skill;
}

/**
 * Blacklists a skill tag and removes all UserSkill and VacancySkill links.
 * Caller should run this inside a transaction alongside writing the audit entry.
 */
export async function blacklistSkillWithLinkRemoval(
  db: SkillDbClient,
  skillId: string
): Promise<{
  skill: { id: string; name: string; blacklisted: boolean };
  removedUserSkills: number;
  removedVacancySkills: number;
}> {
  const existing = await db.skill.findUnique({
    where: { id: skillId },
    select: { id: true, name: true },
  });

  if (!existing) {
    throw new AppActionError("Tag skill tidak ditemukan.", "NOT_FOUND");
  }

  const [removedUsers, removedVacancies, updatedSkill] = await Promise.all([
    db.userSkill.deleteMany({ where: { skillId } }),
    db.vacancySkill.deleteMany({ where: { skillId } }),
    db.skill.update({
      where: { id: skillId },
      data: { blacklisted: true },
      select: { id: true, name: true, blacklisted: true },
    }),
  ]);

  return {
    skill: updatedSkill,
    removedUserSkills: removedUsers.count,
    removedVacancySkills: removedVacancies.count,
  };
}

/**
 * Unblacklists a skill tag (allows future use; does NOT restore previously removed links).
 */
export async function unblacklistSkill(
  db: SkillDbClient,
  skillId: string
): Promise<{ id: string; name: string; blacklisted: boolean; seeded: boolean }> {
  const existing = await db.skill.findUnique({
    where: { id: skillId },
    select: { id: true },
  });

  if (!existing) {
    throw new AppActionError("Tag skill tidak ditemukan.", "NOT_FOUND");
  }

  return db.skill.update({
    where: { id: skillId },
    data: { blacklisted: false },
    select: { id: true, name: true, blacklisted: true, seeded: true },
  });
}
