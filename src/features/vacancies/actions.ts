"use server";

import { Role } from "@prisma/client";
import { revalidatePath } from "next/cache";
import {
  fail,
  mapActionError,
  ok,
  type ActionResult,
} from "@/lib/action-result";
import {
  getActionUser,
  requireActionVerifiedOrganizerOrStudent,
} from "@/lib/auth/dal";
import {
  dedupeSkillNames,
  findOrCreateAttachableSkill,
} from "@/lib/domain/skills";
import { prisma } from "@/lib/prisma";
import { deleteVacancyWithCascade } from "@/features/vacancies/delete";
import {
  createVacancySchema,
  deleteVacancySchema,
  updateVacancySchema,
  type CreateVacancyFormValues,
  type DeleteVacancyInput,
  type UpdateVacancyFormValues,
} from "@/features/vacancies/schemas";

export async function createVacancy(
  input: CreateVacancyFormValues
): Promise<ActionResult<{ vacancyId: string }>> {
  const auth = await requireActionVerifiedOrganizerOrStudent();
  if (!auth.ok) {
    return fail(auth.error);
  }

  const parsed = createVacancySchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      parsed.error.issues[0]?.message ?? "Data lowongan tidak valid."
    );
  }

  try {
    const membership = await prisma.eventOrganizer.findUnique({
      where: {
        eventId_userId: {
          eventId: parsed.data.eventId,
          userId: auth.user.id,
        },
      },
      select: { id: true },
    });

    if (!membership) {
      return fail("Akses ditolak. Kamu bukan penyelenggara kegiatan ini.");
    }

    const dedupedTags = dedupeSkillNames(parsed.data.skillTags);

    const created = await prisma.$transaction(async (tx) => {
      const resolvedSkillIds: string[] = [];
      for (const tag of dedupedTags) {
        const skill = await findOrCreateAttachableSkill(tx, tag.name);
        resolvedSkillIds.push(skill.id);
      }

      const vacancy = await tx.vacancy.create({
        data: {
          eventId: parsed.data.eventId,
          division: parsed.data.division,
          description: parsed.data.description,
          status: parsed.data.status,
          ...(resolvedSkillIds.length > 0
            ? {
                vacancySkills: {
                  create: resolvedSkillIds.map((skillId) => ({ skillId })),
                },
              }
            : {}),
        },
        select: { id: true },
      });

      return vacancy;
    });

    revalidatePath(`/organizer/events/${parsed.data.eventId}`);
    revalidatePath("/organizer/events");
    revalidatePath("/student/explore");

    return ok({ vacancyId: created.id });
  } catch (error) {
    return fail(mapActionError(error, "Gagal membuat lowongan."));
  }
}

export async function updateVacancy(
  input: UpdateVacancyFormValues
): Promise<ActionResult<null>> {
  const auth = await requireActionVerifiedOrganizerOrStudent();
  if (!auth.ok) {
    return fail(auth.error);
  }

  const parsed = updateVacancySchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      parsed.error.issues[0]?.message ?? "Data lowongan tidak valid."
    );
  }

  try {
    const existing = await prisma.vacancy.findUnique({
      where: { id: parsed.data.vacancyId },
      select: { id: true, eventId: true },
    });

    if (!existing) {
      return fail("Lowongan tidak ditemukan.");
    }

    const membership = await prisma.eventOrganizer.findUnique({
      where: {
        eventId_userId: {
          eventId: existing.eventId,
          userId: auth.user.id,
        },
      },
      select: { id: true },
    });

    if (!membership) {
      return fail("Akses ditolak. Kamu bukan penyelenggara kegiatan ini.");
    }

    const dedupedTags = dedupeSkillNames(parsed.data.skillTags);

    await prisma.$transaction(async (tx) => {
      const resolvedSkillIds: string[] = [];
      for (const tag of dedupedTags) {
        const skill = await findOrCreateAttachableSkill(tx, tag.name);
        resolvedSkillIds.push(skill.id);
      }

      await tx.vacancy.update({
        where: { id: existing.id },
        data: {
          division: parsed.data.division,
          description: parsed.data.description,
          status: parsed.data.status,
        },
      });

      // Wholesale replacement of required skill set
      await tx.vacancySkill.deleteMany({
        where: { vacancyId: existing.id },
      });

      if (resolvedSkillIds.length > 0) {
        await tx.vacancySkill.createMany({
          data: resolvedSkillIds.map((skillId) => ({
            vacancyId: existing.id,
            skillId,
          })),
          skipDuplicates: true,
        });
      }
    });

    revalidatePath(`/organizer/events/${existing.eventId}`);
    revalidatePath(`/organizer/vacancies/${existing.id}/edit`);
    revalidatePath("/student/explore");

    return ok(null);
  } catch (error) {
    return fail(mapActionError(error, "Gagal memperbarui lowongan."));
  }
}

export async function deleteVacancy(
  input: DeleteVacancyInput
): Promise<ActionResult<{ redirectTo: string }>> {
  const parsed = deleteVacancySchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      parsed.error.issues[0]?.message ?? "Konfirmasi penghapusan tidak valid."
    );
  }

  const auth = await getActionUser();
  if (!auth.ok) {
    return fail(auth.error);
  }

  const isAdmin = auth.user.role === Role.admin;

  try {
    const existing = await prisma.vacancy.findUnique({
      where: { id: parsed.data.vacancyId },
      select: { id: true, eventId: true },
    });

    if (!existing) {
      return fail("Lowongan tidak ditemukan.");
    }

    if (!isAdmin) {
      const orgCheck = await requireActionVerifiedOrganizerOrStudent();
      if (!orgCheck.ok) {
        return fail(orgCheck.error);
      }

      const membership = await prisma.eventOrganizer.findUnique({
        where: {
          eventId_userId: {
            eventId: existing.eventId,
            userId: auth.user.id,
          },
        },
        select: { id: true },
      });

      if (!membership) {
        return fail("Akses ditolak. Kamu bukan penyelenggara kegiatan ini.");
      }
    }

    await deleteVacancyWithCascade({
      vacancyId: existing.id,
      actor: { id: auth.user.id, name: auth.user.name },
    });

    revalidatePath(`/organizer/events/${existing.eventId}`);
    revalidatePath("/organizer/events");
    revalidatePath("/admin/vacancies");
    revalidatePath("/student/explore");

    return ok({
      redirectTo: isAdmin
        ? "/admin/vacancies"
        : `/organizer/events/${existing.eventId}`,
    });
  } catch (error) {
    return fail(mapActionError(error, "Gagal menghapus lowongan."));
  }
}
