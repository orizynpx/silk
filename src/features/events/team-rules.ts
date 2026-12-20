import { EventOrganizerRole, Role } from "@prisma/client";
import { z } from "zod";
import { uuidSchema } from "@/lib/validation";

export const TEAM_SEARCH_MIN_CHARS = 2;
export const TEAM_SEARCH_LIMIT = 5;

export const assignableTeamRoleSchema = z.enum([
  EventOrganizerRole.owner,
  EventOrganizerRole.manager,
]);

export type AssignableTeamRole = z.infer<typeof assignableTeamRoleSchema>;

export const searchTeamCandidatesSchema = z.object({
  eventId: uuidSchema,
  query: z
    .string()
    .transform((v) => v.trim())
    .refine(
      (v) => v.length >= TEAM_SEARCH_MIN_CHARS,
      `Kata kunci pencarian minimal ${TEAM_SEARCH_MIN_CHARS} karakter.`
    )
    .refine((v) => v.length <= 100, "Kata kunci pencarian terlalu panjang."),
});

export const addTeamMemberSchema = z.object({
  eventId: uuidSchema,
  userId: uuidSchema,
  role: assignableTeamRoleSchema,
});

export const removeTeamMemberSchema = z.object({
  eventId: uuidSchema,
  userId: uuidSchema,
});

export const changeTeamMemberRoleSchema = z.object({
  eventId: uuidSchema,
  userId: uuidSchema,
  role: assignableTeamRoleSchema,
});

export function canManageEventTeam(
  role: EventOrganizerRole | null | undefined
): boolean {
  return (
    role === EventOrganizerRole.creator || role === EventOrganizerRole.owner
  );
}

export function isEligibleTeamCandidateRole(role: Role): boolean {
  return role === Role.student || role === Role.organization;
}

export function validateTeamMemberRemoval(params: {
  actorId: string;
  actorRole: EventOrganizerRole | null | undefined;
  targetUserId: string;
  targetRole: EventOrganizerRole | null | undefined;
}): { ok: true } | { ok: false; error: string } {
  if (!canManageEventTeam(params.actorRole)) {
    return {
      ok: false,
      error: "Hanya pembuat atau pemilik kegiatan yang dapat mengelola tim.",
    };
  }
  if (!params.targetRole) {
    return { ok: false, error: "Anggota tim tidak ditemukan." };
  }
  if (params.targetRole === EventOrganizerRole.creator) {
    return {
      ok: false,
      error: "Pembuat kegiatan tidak dapat dihapus dari tim.",
    };
  }
  if (params.actorId === params.targetUserId) {
    return {
      ok: false,
      error: "Kamu tidak dapat menghapus diri sendiri dari tim.",
    };
  }
  return { ok: true };
}

export function validateTeamRoleChange(params: {
  actorRole: EventOrganizerRole | null | undefined;
  targetRole: EventOrganizerRole | null | undefined;
  nextRole: AssignableTeamRole;
}): { ok: true } | { ok: false; error: string } {
  if (!canManageEventTeam(params.actorRole)) {
    return {
      ok: false,
      error: "Hanya pembuat atau pemilik kegiatan yang dapat mengubah peran tim.",
    };
  }
  if (!params.targetRole) {
    return { ok: false, error: "Anggota tim tidak ditemukan." };
  }
  if (params.targetRole === EventOrganizerRole.creator) {
    return {
      ok: false,
      error: "Peran pembuat kegiatan tidak dapat diubah.",
    };
  }
  if (
    params.nextRole !== EventOrganizerRole.owner &&
    params.nextRole !== EventOrganizerRole.manager
  ) {
    return {
      ok: false,
      error: "Peran anggota hanya dapat diubah antara pemilik dan pengelola.",
    };
  }
  return { ok: true };
}
