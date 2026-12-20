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

export interface DeleteEventActor {
  id: string;
  name: string;
}

export interface DeleteEventResult {
  eventId: string;
  eventName: string;
  removedAttachmentKeys: string[];
}

/**
 * Shared cascade-delete service for events (reused by organizer deleteEvent and admin deleteEventAsAdmin).
 * - Collects all attachment storage keys under the event's vacancies/applications
 * - Deletes the event in a transaction (DB cascades vacancies, applications, attachments, skills, organizers)
 * - Writes `event.deleted` audit entry in the same transaction
 * - Removes collected attachment objects from private Storage best-effort after DB commit
 */
export async function deleteEventWithCascade(params: {
  eventId: string;
  actor: DeleteEventActor;
  prismaClient?: PrismaClient;
  removeAttachments?: (keys: readonly string[]) => Promise<void>;
}): Promise<DeleteEventResult> {
  const db = params.prismaClient ?? defaultPrisma;
  const cleanup =
    params.removeAttachments ??
    ((keys: readonly string[]) =>
      removeStorageObjectsBestEffort(
        STORAGE_BUCKETS.APPLICATION_ATTACHMENTS,
        keys
      ));

  const deleted = await db.$transaction(async (tx) => {
    const existing = await tx.event.findUnique({
      where: { id: params.eventId },
      select: {
        id: true,
        name: true,
        vacancies: {
          select: {
            id: true,
            applications: {
              select: {
                attachments: {
                  select: { storageKey: true },
                },
              },
            },
          },
        },
      },
    });

    if (!existing) {
      throw new AppActionError("Kegiatan tidak ditemukan.", "NOT_FOUND");
    }

    const attachmentKeys: string[] = [];
    for (const vacancy of existing.vacancies) {
      for (const application of vacancy.applications) {
        for (const attachment of application.attachments) {
          attachmentKeys.push(attachment.storageKey);
        }
      }
    }

    await tx.event.delete({
      where: { id: existing.id },
    });

    await writeAuditEntry(tx, {
      actorId: params.actor.id,
      actorName: params.actor.name,
      action: AUDIT_ACTIONS.EVENT_DELETED,
      targetType: AUDIT_TARGET_TYPES.EVENT,
      targetId: existing.id,
      metadata: {
        eventName: existing.name,
        vacancyCount: existing.vacancies.length,
        attachmentCount: attachmentKeys.length,
      },
    });

    return {
      eventId: existing.id,
      eventName: existing.name,
      removedAttachmentKeys: attachmentKeys,
    };
  });

  if (deleted.removedAttachmentKeys.length > 0) {
    await cleanup(deleted.removedAttachmentKeys);
  }

  return deleted;
}
