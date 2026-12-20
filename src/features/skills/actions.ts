"use server";

import { Role } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  fail,
  mapActionError,
  ok,
  type ActionResult,
} from "@/lib/action-result";
import { getActionUser, requireActionRole } from "@/lib/auth/dal";
import {
  AUDIT_ACTIONS,
  AUDIT_TARGET_TYPES,
  writeAuditEntry,
} from "@/lib/domain/audit";
import {
  SKILL_NAME_MAX_LENGTH,
  SKILL_SUGGESTION_LIMIT,
  attachUserSkillIdempotent,
  blacklistSkillWithLinkRemoval,
  countDistinctSkillUsers,
  filterSkillSuggestions,
  normalizeSkillName,
  unblacklistSkill,
} from "@/lib/domain/skills";
import { prisma } from "@/lib/prisma";
import { uuidSchema } from "@/lib/validation";

const searchSkillTagsSchema = z.object({
  query: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 1, "Kata kunci minimal 1 karakter.")
    .refine((v) => v.length <= SKILL_NAME_MAX_LENGTH, "Kata kunci terlalu panjang."),
});

const addUserSkillSchema = z
  .object({
    skillId: uuidSchema.optional(),
    name: z
      .string()
      .transform((v) => v.trim())
      .refine((v) => v.length >= 1, "Nama skill wajib diisi.")
      .refine(
        (v) => v.length <= SKILL_NAME_MAX_LENGTH,
        `Nama skill maksimal ${SKILL_NAME_MAX_LENGTH} karakter.`
      )
      .optional(),
  })
  .refine((data) => Boolean(data.skillId || data.name), {
    message: "Nama atau ID skill wajib diisi.",
  });

const removeUserSkillSchema = z.object({
  skillId: uuidSchema,
});

/**
 * Searches non-blacklisted skill tag suggestions (max 10) where `seeded = true`
 * OR used by >= 3 distinct users across UserSkill and VacancySkill combined.
 */
export async function searchSkillTags(input: {
  query: string;
}): Promise<ActionResult<Array<{ id: string; name: string }>>> {
  const auth = await getActionUser();
  if (!auth.ok) {
    return fail(auth.error);
  }

  const parsed = searchSkillTagsSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      parsed.error.issues[0]?.message ?? "Kata kunci pencarian tidak valid."
    );
  }

  const normalizedQuery = normalizeSkillName(parsed.data.query);

  try {
    const rawSkills = await prisma.skill.findMany({
      where: {
        blacklisted: false,
        normalizedName: {
          contains: normalizedQuery,
        },
      },
      select: {
        id: true,
        name: true,
        normalizedName: true,
        blacklisted: true,
        seeded: true,
        userSkills: {
          select: { userId: true },
        },
        vacancySkills: {
          select: {
            vacancy: {
              select: {
                event: {
                  select: { createdById: true },
                },
              },
            },
          },
        },
      },
    });

    const candidates = rawSkills.map((skill) => ({
      id: skill.id,
      name: skill.name,
      normalizedName: skill.normalizedName,
      blacklisted: skill.blacklisted,
      seeded: skill.seeded,
      distinctUserCount: countDistinctSkillUsers({
        studentUserIds: skill.userSkills.map((us) => us.userId),
        vacancyUserIds: skill.vacancySkills.map(
          (vs) => vs.vacancy.event.createdById
        ),
      }),
    }));

    return ok(
      filterSkillSuggestions(candidates, normalizedQuery, SKILL_SUGGESTION_LIMIT)
    );
  } catch (error) {
    return fail(mapActionError(error, "Gagal mencari saran skill."));
  }
}

/**
 * Student-only action: attaches any non-blacklisted skill tag (existing or free-form)
 * to the current student's profile idempotently.
 */
export async function addUserSkill(input: {
  skillId?: string;
  name?: string;
}): Promise<ActionResult<{ id: string; name: string }>> {
  const auth = await requireActionRole([Role.student]);
  if (!auth.ok) {
    return fail(auth.error);
  }

  const parsed = addUserSkillSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      parsed.error.issues[0]?.message ?? "Data tag skill tidak valid."
    );
  }

  try {
    const attached = await attachUserSkillIdempotent(
      prisma,
      auth.user.id,
      parsed.data
    );

    revalidatePath("/profile");
    revalidatePath("/student/dashboard");
    revalidatePath("/student/explore");
    revalidatePath(`/portfolio/${auth.user.id}`);
    revalidatePath(`/portfolio/${auth.user.username}`);
    if (auth.user.studentProfile?.nim) {
      revalidatePath(`/portfolio/${auth.user.studentProfile.nim}`);
    }

    return ok(attached);
  } catch (error) {
    return fail(mapActionError(error, "Gagal menambahkan tag skill."));
  }
}

/**
 * Student-only action: removes a skill tag from the current student's profile.
 */
export async function removeUserSkill(input: {
  skillId: string;
}): Promise<ActionResult<null>> {
  const auth = await requireActionRole([Role.student]);
  if (!auth.ok) {
    return fail(auth.error);
  }

  const parsed = removeUserSkillSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "ID skill tidak valid.");
  }

  try {
    await prisma.userSkill.deleteMany({
      where: {
        userId: auth.user.id,
        skillId: parsed.data.skillId,
      },
    });

    revalidatePath("/profile");
    revalidatePath("/student/dashboard");
    revalidatePath("/student/explore");
    revalidatePath(`/portfolio/${auth.user.id}`);
    revalidatePath(`/portfolio/${auth.user.username}`);
    if (auth.user.studentProfile?.nim) {
      revalidatePath(`/portfolio/${auth.user.studentProfile.nim}`);
    }

    return ok(null);
  } catch (error) {
    return fail(mapActionError(error, "Gagal menghapus tag skill."));
  }
}

const moderateSkillSchema = z.object({
  skillId: uuidSchema,
});

/**
 * Admin-only action: blacklists a skill tag, removes all UserSkill & VacancySkill links,
 * blocks future use, and writes `skill.blacklisted` audit entry in the same transaction.
 */
export async function blacklistSkillTag(input: {
  skillId: string;
}): Promise<ActionResult<null>> {
  const auth = await requireActionRole([Role.admin]);
  if (!auth.ok) {
    return fail(auth.error);
  }

  const parsed = moderateSkillSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "ID skill tidak valid.");
  }

  try {
    await prisma.$transaction(async (tx) => {
      const result = await blacklistSkillWithLinkRemoval(
        tx,
        parsed.data.skillId
      );

      await writeAuditEntry(tx, {
        actorId: auth.user.id,
        actorName: auth.user.name,
        action: AUDIT_ACTIONS.SKILL_BLACKLISTED,
        targetType: AUDIT_TARGET_TYPES.SKILL,
        targetId: result.skill.id,
        metadata: {
          name: result.skill.name,
          removedUserSkills: result.removedUserSkills,
          removedVacancySkills: result.removedVacancySkills,
        },
      });
    });

    revalidatePath("/admin");
    revalidatePath("/admin/skills");
    revalidatePath("/admin/audit-log");
    revalidatePath("/student/explore");
    return ok(null);
  } catch (error) {
    return fail(mapActionError(error, "Gagal memblokir tag skill."));
  }
}

/**
 * Admin-only action: unblacklists a skill tag (allows future use; seeded tags reappear
 * immediately as suggestions; previously removed links are not restored) and audits.
 */
export async function unblacklistSkillTag(input: {
  skillId: string;
}): Promise<ActionResult<null>> {
  const auth = await requireActionRole([Role.admin]);
  if (!auth.ok) {
    return fail(auth.error);
  }

  const parsed = moderateSkillSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "ID skill tidak valid.");
  }

  try {
    await prisma.$transaction(async (tx) => {
      const updated = await unblacklistSkill(tx, parsed.data.skillId);

      await writeAuditEntry(tx, {
        actorId: auth.user.id,
        actorName: auth.user.name,
        action: AUDIT_ACTIONS.SKILL_UNBLACKLISTED,
        targetType: AUDIT_TARGET_TYPES.SKILL,
        targetId: updated.id,
        metadata: {
          name: updated.name,
          seeded: updated.seeded,
        },
      });
    });

    revalidatePath("/admin");
    revalidatePath("/admin/skills");
    revalidatePath("/admin/audit-log");
    return ok(null);
  } catch (error) {
    return fail(mapActionError(error, "Gagal membuka blokir tag skill."));
  }
}
