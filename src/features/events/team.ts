"use server";

import { Prisma, Role } from "@prisma/client";
import { revalidatePath } from "next/cache";
import {
  fail,
  mapActionError,
  ok,
  type ActionResult,
} from "@/lib/action-result";
import { requireActionVerifiedOrganizerOrStudent } from "@/lib/auth/dal";
import { prisma } from "@/lib/prisma";
import {
  TEAM_SEARCH_LIMIT,
  addTeamMemberSchema,
  canManageEventTeam,
  changeTeamMemberRoleSchema,
  isEligibleTeamCandidateRole,
  removeTeamMemberSchema,
  searchTeamCandidatesSchema,
  validateTeamMemberRemoval,
  validateTeamRoleChange,
  type AssignableTeamRole,
} from "@/features/events/team-rules";

export interface TeamCandidateDto {
  id: string;
  name: string;
  role: Role;
  nim: string | null;
}

export async function searchTeamCandidates(input: {
  eventId: string;
  query: string;
}): Promise<ActionResult<TeamCandidateDto[]>> {
  const auth = await requireActionVerifiedOrganizerOrStudent();
  if (!auth.ok) {
    return fail(auth.error);
  }

  const parsed = searchTeamCandidatesSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      parsed.error.issues[0]?.message ?? "Kata kunci pencarian tidak valid."
    );
  }

  try {
    const actorMembership = await prisma.eventOrganizer.findUnique({
      where: {
        eventId_userId: {
          eventId: parsed.data.eventId,
          userId: auth.user.id,
        },
      },
      select: { role: true },
    });

    if (!canManageEventTeam(actorMembership?.role)) {
      return fail(
        "Hanya pembuat atau pemilik kegiatan yang dapat mencari anggota tim."
      );
    }

    const candidates = await prisma.user.findMany({
      where: {
        role: { in: [Role.student, Role.organization] },
        blockedAt: null,
        eventOrganizers: {
          none: { eventId: parsed.data.eventId },
        },
        OR: [
          {
            name: {
              contains: parsed.data.query,
              mode: "insensitive",
            },
          },
          {
            studentProfile: {
              nim: {
                contains: parsed.data.query,
                mode: "insensitive",
              },
            },
          },
        ],
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      take: TEAM_SEARCH_LIMIT,
      select: {
        id: true,
        name: true,
        role: true,
        studentProfile: {
          select: { nim: true },
        },
      },
    });

    return ok(
      candidates.map((c) => ({
        id: c.id,
        name: c.name,
        role: c.role,
        nim: c.studentProfile?.nim ?? null,
      }))
    );
  } catch (error) {
    return fail(mapActionError(error, "Gagal mencari kandidat tim."));
  }
}

export async function addTeamMember(input: {
  eventId: string;
  userId: string;
  role: AssignableTeamRole;
}): Promise<ActionResult<null>> {
  const auth = await requireActionVerifiedOrganizerOrStudent();
  if (!auth.ok) {
    return fail(auth.error);
  }

  const parsed = addTeamMemberSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      parsed.error.issues[0]?.message ?? "Data penambahan anggota tidak valid."
    );
  }

  try {
    const actorMembership = await prisma.eventOrganizer.findUnique({
      where: {
        eventId_userId: {
          eventId: parsed.data.eventId,
          userId: auth.user.id,
        },
      },
      select: { role: true },
    });

    if (!canManageEventTeam(actorMembership?.role)) {
      return fail(
        "Hanya pembuat atau pemilik kegiatan yang dapat menambahkan anggota tim."
      );
    }

    const target = await prisma.user.findUnique({
      where: { id: parsed.data.userId },
      select: { id: true, role: true, blockedAt: true },
    });

    if (!target || target.blockedAt !== null) {
      return fail("Pengguna tidak ditemukan atau sedang dinonaktifkan.");
    }

    if (!isEligibleTeamCandidateRole(target.role)) {
      return fail(
        "Hanya akun mahasiswa atau organisasi yang dapat ditambahkan ke tim."
      );
    }

    await prisma.eventOrganizer.create({
      data: {
        eventId: parsed.data.eventId,
        userId: parsed.data.userId,
        role: parsed.data.role,
      },
    });

    revalidatePath(`/organizer/events/${parsed.data.eventId}`);
    revalidatePath(`/organizer/events/${parsed.data.eventId}/team`);
    return ok(null);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return fail("Pengguna ini sudah tergabung dalam tim kegiatan.");
    }
    return fail(mapActionError(error, "Gagal menambahkan anggota tim."));
  }
}

export async function removeTeamMember(input: {
  eventId: string;
  userId: string;
}): Promise<ActionResult<null>> {
  const auth = await requireActionVerifiedOrganizerOrStudent();
  if (!auth.ok) {
    return fail(auth.error);
  }

  const parsed = removeTeamMemberSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      parsed.error.issues[0]?.message ?? "Data penghapusan anggota tidak valid."
    );
  }

  try {
    const [actorMembership, targetMembership] = await Promise.all([
      prisma.eventOrganizer.findUnique({
        where: {
          eventId_userId: {
            eventId: parsed.data.eventId,
            userId: auth.user.id,
          },
        },
        select: { role: true },
      }),
      prisma.eventOrganizer.findUnique({
        where: {
          eventId_userId: {
            eventId: parsed.data.eventId,
            userId: parsed.data.userId,
          },
        },
        select: { id: true, role: true },
      }),
    ]);

    const check = validateTeamMemberRemoval({
      actorId: auth.user.id,
      actorRole: actorMembership?.role,
      targetUserId: parsed.data.userId,
      targetRole: targetMembership?.role,
    });

    if (!check.ok) {
      return fail(check.error);
    }

    await prisma.eventOrganizer.delete({
      where: {
        eventId_userId: {
          eventId: parsed.data.eventId,
          userId: parsed.data.userId,
        },
      },
    });

    revalidatePath(`/organizer/events/${parsed.data.eventId}`);
    revalidatePath(`/organizer/events/${parsed.data.eventId}/team`);
    return ok(null);
  } catch (error) {
    return fail(mapActionError(error, "Gagal menghapus anggota tim."));
  }
}

export async function changeTeamMemberRole(input: {
  eventId: string;
  userId: string;
  role: AssignableTeamRole;
}): Promise<ActionResult<null>> {
  const auth = await requireActionVerifiedOrganizerOrStudent();
  if (!auth.ok) {
    return fail(auth.error);
  }

  const parsed = changeTeamMemberRoleSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      parsed.error.issues[0]?.message ?? "Data perubahan peran tidak valid."
    );
  }

  try {
    const [actorMembership, targetMembership] = await Promise.all([
      prisma.eventOrganizer.findUnique({
        where: {
          eventId_userId: {
            eventId: parsed.data.eventId,
            userId: auth.user.id,
          },
        },
        select: { role: true },
      }),
      prisma.eventOrganizer.findUnique({
        where: {
          eventId_userId: {
            eventId: parsed.data.eventId,
            userId: parsed.data.userId,
          },
        },
        select: { id: true, role: true },
      }),
    ]);

    const check = validateTeamRoleChange({
      actorRole: actorMembership?.role,
      targetRole: targetMembership?.role,
      nextRole: parsed.data.role,
    });

    if (!check.ok) {
      return fail(check.error);
    }

    await prisma.eventOrganizer.update({
      where: {
        eventId_userId: {
          eventId: parsed.data.eventId,
          userId: parsed.data.userId,
        },
      },
      data: {
        role: parsed.data.role,
      },
    });

    revalidatePath(`/organizer/events/${parsed.data.eventId}`);
    revalidatePath(`/organizer/events/${parsed.data.eventId}/team`);
    return ok(null);
  } catch (error) {
    return fail(mapActionError(error, "Gagal mengubah peran anggota tim."));
  }
}
