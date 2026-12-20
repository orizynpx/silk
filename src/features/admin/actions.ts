"use server";

import { Role } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { AppActionError, mapActionError } from "@/lib/action-result";
import { requireActionRole } from "@/lib/auth/dal";
import {
  AUDIT_ACTIONS,
  AUDIT_TARGET_TYPES,
  writeAuditEntry,
} from "@/lib/domain/audit";
import {
  buildPasswordResetUrl,
  issuePasswordResetToken,
} from "@/lib/domain/password-reset";
import { prisma } from "@/lib/prisma";
import { uuidSchema } from "@/lib/validation";
import { deleteNonAdminUserWithCascade } from "@/features/admin/delete-user";
import { deleteEventWithCascade } from "@/features/events/delete";
import {
  approveOrganizationTransition,
  rejectOrganizationTransition,
  setOrganizationOfficialTransition,
} from "@/features/organizations/verification";
import { deleteVacancyWithCascade } from "@/features/vacancies/delete";

export type AdminActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string };

const issuePasswordResetLinkInputSchema = z.object({
  userId: z.string().uuid("ID pengguna tidak valid."),
});

async function resolveRequestOrigin(): Promise<string> {
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL;
  }
  if (process.env.APP_URL) {
    return process.env.APP_URL;
  }
  const hdrs = await headers();
  const host = hdrs.get("x-forwarded-host") ?? hdrs.get("host");
  const proto = hdrs.get("x-forwarded-proto") ?? "http";
  if (host) {
    return `${proto}://${host}`;
  }
  return "http://localhost:3000";
}

/**
 * Issues a single-use, 1-hour copyable password reset link for an active non-admin user.
 * Refuses admin targets (admin recovery is CLI-only via scripts/admin-reset-link.ts)
 * and blocked accounts. Never sends email.
 */
export async function issuePasswordResetLink(input: {
  userId: string;
}): Promise<AdminActionResult<{ url: string; expiresAt: string }>> {
  const auth = await requireActionRole([Role.admin]);
  if (!auth.ok) {
    return { success: false, error: auth.error };
  }

  const parsed = issuePasswordResetLinkInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Input tidak valid.",
    };
  }

  try {
    const target = await prisma.user.findUnique({
      where: { id: parsed.data.userId },
      select: {
        id: true,
        role: true,
        blockedAt: true,
      },
    });

    if (!target) {
      return { success: false, error: "Pengguna tidak ditemukan." };
    }

    if (target.role === Role.admin) {
      return {
        success: false,
        error:
          "Tautan atur ulang kata sandi admin hanya dapat dibuat melalui CLI server.",
      };
    }

    if (target.blockedAt !== null) {
      return {
        success: false,
        error:
          "Tidak dapat membuat tautan kata sandi untuk akun yang sedang dinonaktifkan.",
      };
    }

    const issued = await issuePasswordResetToken({
      userId: target.id,
      issuedById: auth.user.id,
      issuedByName: auth.user.name,
      source: "web",
    });

    const origin = await resolveRequestOrigin();
    const url = buildPasswordResetUrl(issued.rawToken, origin);

    return {
      success: true,
      data: {
        url,
        expiresAt: issued.expiresAt.toISOString(),
      },
    };
  } catch {
    return {
      success: false,
      error: "Terjadi kesalahan saat membuat tautan atur ulang kata sandi.",
    };
  }
}

const issuePasswordResetLinksInputSchema = z.object({
  userIds: z
    .array(uuidSchema)
    .min(1, "Pilih minimal satu pengguna.")
    .max(100, "Maksimal 100 pengguna per batch."),
});

export interface BatchPasswordResetLinkResult {
  userId: string;
  name: string;
  username: string;
  email: string | null;
  url: string | null;
  expiresAt: string | null;
  error: string | null;
}

/**
 * Issues single-use 1-hour password reset links for several non-admin users at once.
 * Each user receives its own result entry; admin and blocked targets are reported per row.
 */
export async function issuePasswordResetLinks(input: {
  userIds: string[];
}): Promise<
  AdminActionResult<{
    results: BatchPasswordResetLinkResult[];
    issuedCount: number;
    failedCount: number;
  }>
> {
  const auth = await requireActionRole([Role.admin]);
  if (!auth.ok) {
    return { success: false, error: auth.error };
  }

  const parsed = issuePasswordResetLinksInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Input tidak valid.",
    };
  }

  const uniqueIds = [...new Set(parsed.data.userIds)];

  try {
    const targets = await prisma.user.findMany({
      where: { id: { in: uniqueIds } },
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        role: true,
        blockedAt: true,
      },
    });
    const targetById = new Map(targets.map((target) => [target.id, target]));
    const origin = await resolveRequestOrigin();
    const results: BatchPasswordResetLinkResult[] = [];

    for (const userId of uniqueIds) {
      const target = targetById.get(userId);
      if (!target) {
        results.push({
          userId,
          name: "Pengguna tidak ditemukan",
          username: "-",
          email: null,
          url: null,
          expiresAt: null,
          error: "Pengguna tidak ditemukan.",
        });
        continue;
      }

      if (target.role === Role.admin) {
        results.push({
          userId,
          name: target.name,
          username: target.username,
          email: target.email,
          url: null,
          expiresAt: null,
          error:
            "Tautan atur ulang kata sandi admin hanya dapat dibuat melalui CLI server.",
        });
        continue;
      }

      if (target.blockedAt !== null) {
        results.push({
          userId,
          name: target.name,
          username: target.username,
          email: target.email,
          url: null,
          expiresAt: null,
          error:
            "Tidak dapat membuat tautan kata sandi untuk akun yang sedang dinonaktifkan.",
        });
        continue;
      }

      try {
        const issued = await issuePasswordResetToken({
          userId: target.id,
          issuedById: auth.user.id,
          issuedByName: auth.user.name,
          source: "web",
        });
        results.push({
          userId: target.id,
          name: target.name,
          username: target.username,
          email: target.email,
          url: buildPasswordResetUrl(issued.rawToken, origin),
          expiresAt: issued.expiresAt.toISOString(),
          error: null,
        });
      } catch {
        results.push({
          userId: target.id,
          name: target.name,
          username: target.username,
          email: target.email,
          url: null,
          expiresAt: null,
          error: "Terjadi kesalahan saat membuat tautan atur ulang kata sandi.",
        });
      }
    }

    const issuedCount = results.filter((result) => result.url !== null).length;
    const failedCount = results.length - issuedCount;
    if (issuedCount > 0) {
      revalidatePath("/admin/audit-log");
    }

    return {
      success: true,
      data: { results, issuedCount, failedCount },
    };
  } catch {
    return {
      success: false,
      error: "Terjadi kesalahan saat membuat tautan atur ulang kata sandi.",
    };
  }
}

const organizationIdInputSchema = z.object({
  organizationId: uuidSchema,
});

const setOrganizationOfficialInputSchema = z.object({
  organizationId: uuidSchema,
  official: z.boolean(),
});

const blockUserInputSchema = z.object({
  userId: uuidSchema,
  reason: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 1, "Alasan penonaktifan wajib diisi.")
    .refine((v) => v.length <= 255, "Alasan penonaktifan maksimal 255 karakter."),
});

const unblockUserInputSchema = z.object({
  userId: uuidSchema,
});

const deleteWithConfirmationSchema = z.object({
  id: uuidSchema,
  confirmation: z.literal(true, {
    error: "Konfirmasi penghapusan wajib dicentang.",
  }),
});

export async function approveOrganization(input: {
  organizationId: string;
}): Promise<AdminActionResult<null>> {
  const auth = await requireActionRole([Role.admin]);
  if (!auth.ok) {
    return { success: false, error: auth.error };
  }

  const parsed = organizationIdInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "ID organisasi tidak valid.",
    };
  }

  try {
    await approveOrganizationTransition(prisma, {
      organizationId: parsed.data.organizationId,
      actor: { id: auth.user.id, name: auth.user.name },
    });

    revalidatePath("/admin");
    revalidatePath("/admin/verifications");
    revalidatePath("/admin/organizations");
    revalidatePath("/admin/audit-log");
    return { success: true, data: null };
  } catch (error) {
    return {
      success: false,
      error: mapActionError(error, "Gagal menyetujui organisasi."),
    };
  }
}

export async function rejectOrganization(input: {
  organizationId: string;
}): Promise<AdminActionResult<null>> {
  const auth = await requireActionRole([Role.admin]);
  if (!auth.ok) {
    return { success: false, error: auth.error };
  }

  const parsed = organizationIdInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "ID organisasi tidak valid.",
    };
  }

  try {
    await rejectOrganizationTransition(prisma, {
      organizationId: parsed.data.organizationId,
      actor: { id: auth.user.id, name: auth.user.name },
    });

    revalidatePath("/admin");
    revalidatePath("/admin/verifications");
    revalidatePath("/admin/organizations");
    revalidatePath("/admin/audit-log");
    return { success: true, data: null };
  } catch (error) {
    return {
      success: false,
      error: mapActionError(error, "Gagal menolak organisasi."),
    };
  }
}

export async function setOrganizationOfficial(input: {
  organizationId: string;
  official: boolean;
}): Promise<AdminActionResult<null>> {
  const auth = await requireActionRole([Role.admin]);
  if (!auth.ok) {
    return { success: false, error: auth.error };
  }

  const parsed = setOrganizationOfficialInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Input status resmi tidak valid.",
    };
  }

  try {
    await setOrganizationOfficialTransition(prisma, {
      organizationId: parsed.data.organizationId,
      official: parsed.data.official,
      actor: { id: auth.user.id, name: auth.user.name },
    });

    revalidatePath("/admin");
    revalidatePath("/admin/organizations");
    revalidatePath("/admin/audit-log");
    revalidatePath("/student/explore");
    return { success: true, data: null };
  } catch (error) {
    return {
      success: false,
      error: mapActionError(error, "Gagal memperbarui status resmi organisasi."),
    };
  }
}

export async function blockUser(input: {
  userId: string;
  reason: string;
}): Promise<AdminActionResult<null>> {
  const auth = await requireActionRole([Role.admin]);
  if (!auth.ok) {
    return { success: false, error: auth.error };
  }

  const parsed = blockUserInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error:
        parsed.error.issues[0]?.message ?? "Data penonaktifan tidak valid.",
    };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: parsed.data.userId },
        select: { id: true, username: true, role: true, blockedAt: true },
      });

      if (!target) {
        throw new AppActionError("Pengguna tidak ditemukan.", "NOT_FOUND");
      }

      if (target.role === Role.admin) {
        throw new AppActionError(
          "Akun admin tidak dapat dinonaktifkan.",
          "ADMIN_PROTECTED"
        );
      }

      if (target.blockedAt !== null) {
        throw new AppActionError(
          "Pengguna ini sudah dalam status dinonaktifkan.",
          "ALREADY_BLOCKED"
        );
      }

      await tx.user.update({
        where: { id: target.id },
        data: {
          blockedAt: new Date(),
          blockReason: parsed.data.reason,
        },
      });

      await writeAuditEntry(tx, {
        actorId: auth.user.id,
        actorName: auth.user.name,
        action: AUDIT_ACTIONS.USER_BLOCKED,
        targetType: AUDIT_TARGET_TYPES.USER,
        targetId: target.id,
        metadata: {
          username: target.username,
          reason: parsed.data.reason,
        },
      });
    });

    revalidatePath("/admin/users");
    revalidatePath("/admin/audit-log");
    return { success: true, data: null };
  } catch (error) {
    return {
      success: false,
      error: mapActionError(error, "Gagal menonaktifkan pengguna."),
    };
  }
}

export async function unblockUser(input: {
  userId: string;
}): Promise<AdminActionResult<null>> {
  const auth = await requireActionRole([Role.admin]);
  if (!auth.ok) {
    return { success: false, error: auth.error };
  }

  const parsed = unblockUserInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "ID pengguna tidak valid.",
    };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: parsed.data.userId },
        select: { id: true, username: true, role: true, blockedAt: true },
      });

      if (!target) {
        throw new AppActionError("Pengguna tidak ditemukan.", "NOT_FOUND");
      }

      if (target.role === Role.admin) {
        throw new AppActionError(
          "Status akun admin tidak dapat diubah.",
          "ADMIN_PROTECTED"
        );
      }

      if (target.blockedAt === null) {
        throw new AppActionError(
          "Pengguna ini sudah aktif.",
          "ALREADY_ACTIVE"
        );
      }

      await tx.user.update({
        where: { id: target.id },
        data: {
          blockedAt: null,
          blockReason: null,
        },
      });

      await writeAuditEntry(tx, {
        actorId: auth.user.id,
        actorName: auth.user.name,
        action: AUDIT_ACTIONS.USER_UNBLOCKED,
        targetType: AUDIT_TARGET_TYPES.USER,
        targetId: target.id,
        metadata: {
          username: target.username,
        },
      });
    });

    revalidatePath("/admin/users");
    revalidatePath("/admin/audit-log");
    return { success: true, data: null };
  } catch (error) {
    return {
      success: false,
      error: mapActionError(error, "Gagal mengaktifkan kembali pengguna."),
    };
  }
}

export async function deleteUser(input: {
  userId: string;
  confirmation: boolean;
}): Promise<AdminActionResult<{ redirectTo: string }>> {
  const auth = await requireActionRole([Role.admin]);
  if (!auth.ok) {
    return { success: false, error: auth.error };
  }

  const parsed = deleteWithConfirmationSchema.safeParse({
    id: input.userId,
    confirmation: input.confirmation,
  });
  if (!parsed.success) {
    return {
      success: false,
      error:
        parsed.error.issues[0]?.message ?? "Konfirmasi penghapusan tidak valid.",
    };
  }

  try {
    await deleteNonAdminUserWithCascade({
      userId: parsed.data.id,
      actor: { id: auth.user.id, name: auth.user.name },
    });

    revalidatePath("/admin");
    revalidatePath("/admin/users");
    revalidatePath("/admin/organizations");
    revalidatePath("/admin/events");
    revalidatePath("/admin/vacancies");
    revalidatePath("/admin/audit-log");
    return { success: true, data: { redirectTo: "/admin/users" } };
  } catch (error) {
    return {
      success: false,
      error: mapActionError(error, "Gagal menghapus pengguna."),
    };
  }
}

export async function deleteEventAsAdmin(input: {
  id: string;
  confirmation: boolean;
}): Promise<AdminActionResult<null>> {
  const auth = await requireActionRole([Role.admin]);
  if (!auth.ok) {
    return { success: false, error: auth.error };
  }

  const parsed = deleteWithConfirmationSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error:
        parsed.error.issues[0]?.message ?? "Konfirmasi penghapusan tidak valid.",
    };
  }

  try {
    await deleteEventWithCascade({
      eventId: parsed.data.id,
      actor: { id: auth.user.id, name: auth.user.name },
    });

    revalidatePath("/admin");
    revalidatePath("/admin/events");
    revalidatePath("/admin/vacancies");
    revalidatePath("/admin/audit-log");
    revalidatePath("/student/explore");
    return { success: true, data: null };
  } catch (error) {
    return {
      success: false,
      error: mapActionError(error, "Gagal menghapus kegiatan."),
    };
  }
}

export async function deleteVacancyAsAdmin(input: {
  id: string;
  confirmation: boolean;
}): Promise<AdminActionResult<null>> {
  const auth = await requireActionRole([Role.admin]);
  if (!auth.ok) {
    return { success: false, error: auth.error };
  }

  const parsed = deleteWithConfirmationSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error:
        parsed.error.issues[0]?.message ?? "Konfirmasi penghapusan tidak valid.",
    };
  }

  try {
    await deleteVacancyWithCascade({
      vacancyId: parsed.data.id,
      actor: { id: auth.user.id, name: auth.user.name },
    });

    revalidatePath("/admin");
    revalidatePath("/admin/vacancies");
    revalidatePath("/admin/audit-log");
    revalidatePath("/student/explore");
    return { success: true, data: null };
  } catch (error) {
    return {
      success: false,
      error: mapActionError(error, "Gagal menghapus lowongan."),
    };
  }
}
