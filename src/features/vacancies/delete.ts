import type { PrismaClient } from "@prisma/client";
import { AppActionError } from "@/lib/action-result";
import {
  AUDIT_ACTIONS,
  AUDIT_TARGET_TYPES,
  writeAuditEntry,
} from "@/lib/domain/audit";
import { prisma as defaultPrisma } from "@/lib/prisma";
import {
  STORAGE_BUCKETS,
  removeStorageObjectsBestEffort,
} from "@/lib/storage";

export interface DeleteVacancyActor {
  id: string;
  name: string;
}

export interface DeleteVacancyResult {
  vacancyId: string;
  eventId: string;
  division: string;
  removedAttachmentKeys: string[];
}

/**
 * Shared cascade-delete service for vacancies (reused by organizer deleteVacancy and admin deleteVacancyAsAdmin).
 * - Collects all attachment storage keys under the vacancy's applications
 * - Deletes the vacancy in a transaction (DB cascades VacancySkill, VacancyApplication -> DocumentAttachment)
 * - Writes `vacancy.deleted` audit entry in the same transaction
 * - Removes collected attachment objects from private Storage best-effort after DB commit
 */
export async function deleteVacancyWithCascade(params: {
  vacancyId: string;
  actor: DeleteVacancyActor;
  prismaClient?: PrismaClient;
  removeAttachments?: (keys: readonly string[]) => Promise<void>;
}): Promise<DeleteVacancyResult> {
  const db = params.prismaClient ?? defaultPrisma;
  const cleanup =
    params.removeAttachments ??
    ((keys: readonly string[]) =>
      removeStorageObjectsBestEffort(
        STORAGE_BUCKETS.APPLICATION_ATTACHMENTS,
        keys
      ));

  const deleted = await db.$transaction(async (tx) => {
    const existing = await tx.vacancy.findUnique({
      where: { id: params.vacancyId },
      select: {
        id: true,
        eventId: true,
        division: true,
        applications: {
          select: {
            attachments: {
              select: { storageKey: true },
            },
          },
        },
      },
    });

    if (!existing) {
      throw new AppActionError("Lowongan tidak ditemukan.", "NOT_FOUND");
    }

    const attachmentKeys: string[] = [];
    for (const application of existing.applications) {
      for (const attachment of application.attachments) {
        attachmentKeys.push(attachment.storageKey);
      }
    }

    await tx.vacancy.delete({
      where: { id: existing.id },
    });

    await writeAuditEntry(tx, {
      actorId: params.actor.id,
      actorName: params.actor.name,
      action: AUDIT_ACTIONS.VACANCY_DELETED,
      targetType: AUDIT_TARGET_TYPES.VACANCY,
      targetId: existing.id,
      metadata: {
        eventId: existing.eventId,
        division: existing.division,
        attachmentCount: attachmentKeys.length,
      },
    });

    return {
      vacancyId: existing.id,
      eventId: existing.eventId,
      division: existing.division,
      removedAttachmentKeys: attachmentKeys,
    };
  });

  if (deleted.removedAttachmentKeys.length > 0) {
    await cleanup(deleted.removedAttachmentKeys);
  }

  return deleted;
}
