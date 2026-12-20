import { Role, type PrismaClient } from "@prisma/client";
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
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export interface DeleteUserActor {
  id: string;
  name: string;
}

export interface DeleteUserResult {
  userId: string;
  authUserId: string;
  username: string;
  role: Role;
  removedAvatarKey: string | null;
  removedAttachmentKeys: string[];
}

/**
 * Permanently deletes a non-admin user (student or organization) with full cascade:
 * - Refuses the single admin account server-side
 * - Collects avatar key + all attachment keys under target's applications and created events
 * - Deletes the User row (DB cascades profiles, experiences, skills, applications/attachments,
 *   password tokens, organizer memberships, created events/vacancies) and writes `user.deleted`
 *   audit entry in the same transaction
 * - Performs best-effort Storage cleanup and Supabase Auth user deletion after DB commit
 */
export async function deleteNonAdminUserWithCascade(params: {
  userId: string;
  actor: DeleteUserActor;
  prismaClient?: PrismaClient;
  removeAvatar?: (keys: readonly string[]) => Promise<void>;
  removeAttachments?: (keys: readonly string[]) => Promise<void>;
  deleteAuthUser?: (authUserId: string) => Promise<void>;
}): Promise<DeleteUserResult> {
  const db = params.prismaClient ?? defaultPrisma;

  const cleanupAvatar =
    params.removeAvatar ??
    ((keys: readonly string[]) =>
      removeStorageObjectsBestEffort(STORAGE_BUCKETS.AVATARS, keys));

  const cleanupAttachments =
    params.removeAttachments ??
    ((keys: readonly string[]) =>
      removeStorageObjectsBestEffort(
        STORAGE_BUCKETS.APPLICATION_ATTACHMENTS,
        keys
      ));

  const cleanupAuth =
    params.deleteAuthUser ??
    (async (authUserId: string) => {
      try {
        const supabaseAdmin = createSupabaseAdminClient();
        const { error } =
          await supabaseAdmin.auth.admin.deleteUser(authUserId);
        if (error) {
          console.error(
            `[admin] Failed to delete Supabase Auth user ${authUserId}:`,
            error.message
          );
        }
      } catch (err) {
        console.error(
          `[admin] Unexpected error deleting Supabase Auth user ${authUserId}:`,
          err
        );
      }
    });

  const deleted = await db.$transaction(async (tx) => {
    const target = await tx.user.findUnique({
      where: { id: params.userId },
      select: {
        id: true,
        authUserId: true,
        username: true,
        name: true,
        role: true,
        avatarStorageKey: true,
        applications: {
          select: {
            attachments: {
              select: { storageKey: true },
            },
          },
        },
        createdEvents: {
          select: {
            vacancies: {
              select: {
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
        },
      },
    });

    if (!target) {
      throw new AppActionError("Pengguna tidak ditemukan.", "NOT_FOUND");
    }

    if (target.role === Role.admin) {
      throw new AppActionError(
        "Akun admin tidak dapat dihapus.",
        "ADMIN_PROTECTED"
      );
    }

    const attachmentKeys = new Set<string>();
    for (const app of target.applications) {
      for (const att of app.attachments) {
        attachmentKeys.add(att.storageKey);
      }
    }
    for (const ev of target.createdEvents) {
      for (const vac of ev.vacancies) {
        for (const app of vac.applications) {
          for (const att of app.attachments) {
            attachmentKeys.add(att.storageKey);
          }
        }
      }
    }

    await tx.user.delete({
      where: { id: target.id },
    });

    await writeAuditEntry(tx, {
      actorId: params.actor.id,
      actorName: params.actor.name,
      action: AUDIT_ACTIONS.USER_DELETED,
      targetType: AUDIT_TARGET_TYPES.USER,
      targetId: target.id,
      metadata: {
        username: target.username,
        name: target.name,
        role: target.role,
        deletedAttachmentCount: attachmentKeys.size,
      },
    });

    return {
      userId: target.id,
      authUserId: target.authUserId,
      username: target.username,
      role: target.role,
      removedAvatarKey: target.avatarStorageKey,
      removedAttachmentKeys: Array.from(attachmentKeys),
    };
  });

  if (deleted.removedAvatarKey) {
    await cleanupAvatar([deleted.removedAvatarKey]);
  }
  if (deleted.removedAttachmentKeys.length > 0) {
    await cleanupAttachments(deleted.removedAttachmentKeys);
  }
  await cleanupAuth(deleted.authUserId);

  return deleted;
}
