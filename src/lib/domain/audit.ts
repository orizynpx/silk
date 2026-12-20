import { Prisma, type PrismaClient } from "@prisma/client";

export const AUDIT_ACTIONS = {
  ORGANIZATION_APPROVED: "organization.approved",
  ORGANIZATION_REJECTED: "organization.rejected",
  ORGANIZATION_OFFICIAL_GRANTED: "organization.official_granted",
  ORGANIZATION_OFFICIAL_REVOKED: "organization.official_revoked",
  SKILL_BLACKLISTED: "skill.blacklisted",
  SKILL_UNBLACKLISTED: "skill.unblacklisted",
  USER_BLOCKED: "user.blocked",
  USER_UNBLOCKED: "user.unblocked",
  USER_DELETED: "user.deleted",
  EVENT_DELETED: "event.deleted",
  VACANCY_DELETED: "vacancy.deleted",
  PASSWORD_LINK_ISSUED: "password_link.issued",
  STUDENT_SYNC_COMPLETED: "student_sync.completed",
  APPLICATION_UPDATED: "application.updated",
} as const;

export type AuditActionCode =
  (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];

export const AUDIT_TARGET_TYPES = {
  ORGANIZATION: "organization",
  USER: "user",
  SKILL: "skill",
  EVENT: "event",
  VACANCY: "vacancy",
  APPLICATION: "application",
  PASSWORD_LINK: "password_link",
  STUDENT_SYNC: "student_sync",
} as const;

export type AuditTargetType =
  (typeof AUDIT_TARGET_TYPES)[keyof typeof AUDIT_TARGET_TYPES];

export const AUDIT_ACTION_LABELS: Record<AuditActionCode, string> = {
  "organization.approved": "Organisasi disetujui",
  "organization.rejected": "Organisasi ditolak",
  "organization.official_granted": "Status resmi organisasi diberikan",
  "organization.official_revoked": "Status resmi organisasi dicabut",
  "skill.blacklisted": "Tag skill diblokir",
  "skill.unblacklisted": "Blokir tag skill dibuka",
  "user.blocked": "Pengguna dinonaktifkan",
  "user.unblocked": "Pengguna diaktifkan kembali",
  "user.deleted": "Pengguna dihapus permanen",
  "event.deleted": "Kegiatan dihapus",
  "vacancy.deleted": "Lowongan dihapus",
  "password_link.issued": "Tautan atur ulang kata sandi dibuat",
  "student_sync.completed": "Sinkronisasi mahasiswa selesai",
  "application.updated": "Status/evaluasi lamaran diperbarui",
};

export function getAuditActionLabel(action: string): string {
  return (
    AUDIT_ACTION_LABELS[action as AuditActionCode] ?? action
  );
}

export interface WriteAuditEntryParams {
  actorId: string | null;
  actorName: string;
  action: AuditActionCode;
  targetType: AuditTargetType;
  targetId?: string | null;
  metadata?: Record<string, unknown> | null;
}

export function buildAuditEntryData(
  params: WriteAuditEntryParams
): Prisma.AuditLogEntryUncheckedCreateInput {
  const trimmedActorName = params.actorName.trim() || "system";

  return {
    actorId: params.actorId,
    actorName: trimmedActorName.slice(0, 255),
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId ? params.targetId.trim().slice(0, 255) : null,
    metadata:
      params.metadata !== undefined && params.metadata !== null
        ? (params.metadata as Prisma.InputJsonValue)
        : Prisma.JsonNull,
  };
}

export type AuditDbClient = PrismaClient | Prisma.TransactionClient;

/**
 * Persists an append-only AuditLogEntry inside the caller's transaction (or client).
 */
export async function writeAuditEntry(
  db: AuditDbClient,
  params: WriteAuditEntryParams
): Promise<{ id: string }> {
  const data = buildAuditEntryData(params);
  return db.auditLogEntry.create({
    data,
    select: { id: true },
  });
}
