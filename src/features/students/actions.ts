"use server";

import { randomUUID } from "node:crypto";
import { Role } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { mapActionError } from "@/lib/action-result";
import { requireActionRole } from "@/lib/auth/dal";
import { prisma } from "@/lib/prisma";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  buildSyntheticStudentAuthEmail,
  createRosterUploadTicketInputSchema,
  runStudentSyncInputSchema,
  type CreateRosterUploadTicketInput,
  type RunStudentSyncInput,
  type StudentSyncSummary,
} from "@/features/students/schemas";
import {
  createExperienceSchema,
  deleteExperienceSchema,
  updateExperienceSchema,
  updateStudentProfileSchema,
  type CreateExperienceFormValues,
  type UpdateExperienceFormValues,
  type UpdateStudentProfileFormValues,
} from "@/features/students/profile-schemas";
import { syncStudentRoster } from "@/features/students/sync";

export type StudentActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string };

const ROSTERS_BUCKET = "rosters";

export interface RosterUploadTicket {
  storageKey: string;
  token: string;
  signedUrl: string;
}

/**
 * Issues a short-lived signed upload URL for direct browser-to-Storage CSV upload
 * into the private `rosters` bucket (Constitution VIII: no local disk writes).
 */
export async function createRosterUploadTicket(
  input: CreateRosterUploadTicketInput
): Promise<StudentActionResult<RosterUploadTicket>> {
  const auth = await requireActionRole([Role.admin]);
  if (!auth.ok) {
    return { success: false, error: auth.error };
  }

  const parsed = createRosterUploadTicketInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Metadata file CSV tidak valid.",
    };
  }

  const storageKey = `${ROSTERS_BUCKET}/${auth.user.id}/${randomUUID()}.csv`;

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data, error } = await supabaseAdmin.storage
      .from(ROSTERS_BUCKET)
      .createSignedUploadUrl(storageKey);

    if (error || !data) {
      return {
        success: false,
        error: "Gagal membuat tiket unggah CSV. Silakan coba lagi.",
      };
    }

    return {
      success: true,
      data: {
        storageKey,
        token: data.token,
        signedUrl: data.signedUrl,
      },
    };
  } catch {
    return {
      success: false,
      error: "Terjadi kesalahan saat menyiapkan unggahan CSV.",
    };
  }
}

/**
 * Consumes a staged CSV roster from private Supabase Storage (`rosters` bucket),
 * parses it in memory, syncs student accounts, and records the sync run + audit entry.
 */
export async function runStudentSync(
  input: RunStudentSyncInput
): Promise<StudentActionResult<StudentSyncSummary>> {
  const auth = await requireActionRole([Role.admin]);
  if (!auth.ok) {
    return { success: false, error: auth.error };
  }

  const parsed = runStudentSyncInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Input sinkronisasi tidak valid.",
    };
  }

  const expectedPrefix = `${ROSTERS_BUCKET}/${auth.user.id}/`;
  if (!parsed.data.storageKey.startsWith(expectedPrefix)) {
    return {
      success: false,
      error: "Kunci file tidak valid untuk akun admin ini.",
    };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data: blob, error: downloadError } = await supabaseAdmin.storage
      .from(ROSTERS_BUCKET)
      .download(parsed.data.storageKey);

    if (downloadError || !blob) {
      return {
        success: false,
        error: "File CSV tidak ditemukan di penyimpanan. Silakan unggah ulang.",
      };
    }

    const bytes = new Uint8Array(await blob.arrayBuffer());
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let csvContent: string;
    try {
      csvContent = decoder.decode(bytes);
    } catch {
      await supabaseAdmin.storage
        .from(ROSTERS_BUCKET)
        .remove([parsed.data.storageKey])
        .catch(() => {});
      return {
        success: false,
        error: "File CSV harus menggunakan encoding UTF-8 yang valid.",
      };
    }

    const result = await syncStudentRoster({
      csvContent,
      fileName: parsed.data.fileName,
      actor: {
        id: auth.user.id,
        name: auth.user.name,
      },
    });

    revalidatePath("/admin/student-sync");

    if (!result.ok) {
      return {
        success: false,
        error: result.error,
      };
    }

    return {
      success: true,
      data: result.summary,
    };
  } catch {
    return {
      success: false,
      error: "Terjadi kesalahan saat menjalankan sinkronisasi mahasiswa.",
    };
  }
}

/**
 * Updates editable student profile fields (bio, entryYear, username, email).
 * Academic fields (NIM, name, faculty, studyProgram) remain strictly read-only.
 * Syncs Supabase Auth email + User.authEmail when login email changes.
 */
export async function updateStudentProfile(
  input: UpdateStudentProfileFormValues
): Promise<StudentActionResult<null>> {
  const auth = await requireActionRole([Role.student]);
  if (!auth.ok) {
    return { success: false, error: auth.error };
  }

  const parsed = updateStudentProfileSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error:
        parsed.error.issues[0]?.message ?? "Data profil mahasiswa tidak valid.",
    };
  }

  const studentProfile = auth.user.studentProfile;
  if (!studentProfile) {
    return { success: false, error: "Profil mahasiswa tidak ditemukan." };
  }

  const { username, email: rawEmail, entryYear, bio } = parsed.data;
  const email = rawEmail === "" ? null : rawEmail;
  const parsedEntryYear =
    entryYear === "" ? null : Number.parseInt(entryYear, 10);
  const normalizedBio = bio === "" ? null : bio;
  const nextAuthEmail = email ?? buildSyntheticStudentAuthEmail(studentProfile.nim);

  try {
    if (username !== auth.user.username) {
      const existingUsername = await prisma.user.findUnique({
        where: { username },
        select: { id: true },
      });
      if (existingUsername && existingUsername.id !== auth.user.id) {
        return {
          success: false,
          error: "Username sudah digunakan oleh akun lain.",
        };
      }
    }

    if (email && email !== auth.user.email) {
      const existingEmail = await prisma.user.findFirst({
        where: {
          OR: [{ email }, { authEmail: email }],
        },
        select: { id: true },
      });
      if (existingEmail && existingEmail.id !== auth.user.id) {
        return {
          success: false,
          error: "Email sudah digunakan oleh akun lain.",
        };
      }
    }

    const authEmailChanged = nextAuthEmail !== auth.user.authEmail;
    const supabaseAdmin = authEmailChanged ? createSupabaseAdminClient() : null;

    if (authEmailChanged && supabaseAdmin) {
      const { error: authUpdateError } =
        await supabaseAdmin.auth.admin.updateUserById(auth.user.authUserId, {
          email: nextAuthEmail,
          email_confirm: true,
        });

      if (authUpdateError) {
        return {
          success: false,
          error: "Gagal memperbarui email autentikasi. Silakan coba lagi.",
        };
      }
    }

    try {
      await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: auth.user.id },
          data: {
            username,
            email,
            authEmail: nextAuthEmail,
          },
        });

        await tx.studentProfile.update({
          where: { id: studentProfile.id },
          data: {
            entryYear: parsedEntryYear,
            bio: normalizedBio,
          },
        });
      });
    } catch (dbError) {
      if (authEmailChanged && supabaseAdmin) {
        await supabaseAdmin.auth.admin
          .updateUserById(auth.user.authUserId, {
            email: auth.user.authEmail,
            email_confirm: true,
          })
          .catch(() => {});
      }
      return {
        success: false,
        error: mapActionError(dbError, "Gagal memperbarui profil mahasiswa."),
      };
    }

    revalidatePath("/profile");
    revalidatePath(`/portfolio/${auth.user.id}`);
    revalidatePath(`/portfolio/${auth.user.username}`);
    revalidatePath(`/portfolio/${username}`);
    revalidatePath(`/portfolio/${studentProfile.nim}`);

    return { success: true, data: null };
  } catch (error) {
    return {
      success: false,
      error: mapActionError(error, "Gagal memperbarui profil mahasiswa."),
    };
  }
}

export async function createExperience(
  input: CreateExperienceFormValues
): Promise<StudentActionResult<{ id: string }>> {
  const auth = await requireActionRole([Role.student]);
  if (!auth.ok) {
    return { success: false, error: auth.error };
  }

  const parsed = createExperienceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data pengalaman tidak valid.",
    };
  }

  try {
    const created = await prisma.experience.create({
      data: {
        userId: auth.user.id,
        title: parsed.data.title,
        description: parsed.data.description,
      },
      select: { id: true },
    });

    revalidatePath("/profile");
    revalidatePath(`/portfolio/${auth.user.id}`);
    revalidatePath(`/portfolio/${auth.user.username}`);
    if (auth.user.studentProfile?.nim) {
      revalidatePath(`/portfolio/${auth.user.studentProfile.nim}`);
    }

    return { success: true, data: { id: created.id } };
  } catch (error) {
    return {
      success: false,
      error: mapActionError(error, "Gagal menambahkan pengalaman."),
    };
  }
}

export async function updateExperience(
  input: UpdateExperienceFormValues
): Promise<StudentActionResult<null>> {
  const auth = await requireActionRole([Role.student]);
  if (!auth.ok) {
    return { success: false, error: auth.error };
  }

  const parsed = updateExperienceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data pengalaman tidak valid.",
    };
  }

  try {
    const existing = await prisma.experience.findUnique({
      where: { id: parsed.data.experienceId },
      select: { id: true, userId: true },
    });

    if (!existing) {
      return { success: false, error: "Pengalaman tidak ditemukan." };
    }

    if (existing.userId !== auth.user.id) {
      return { success: false, error: "Akses ditolak." };
    }

    await prisma.experience.update({
      where: { id: existing.id },
      data: {
        title: parsed.data.title,
        description: parsed.data.description,
      },
    });

    revalidatePath("/profile");
    revalidatePath(`/portfolio/${auth.user.id}`);
    revalidatePath(`/portfolio/${auth.user.username}`);
    if (auth.user.studentProfile?.nim) {
      revalidatePath(`/portfolio/${auth.user.studentProfile.nim}`);
    }

    return { success: true, data: null };
  } catch (error) {
    return {
      success: false,
      error: mapActionError(error, "Gagal memperbarui pengalaman."),
    };
  }
}

export async function deleteExperience(input: {
  experienceId: string;
}): Promise<StudentActionResult<null>> {
  const auth = await requireActionRole([Role.student]);
  if (!auth.ok) {
    return { success: false, error: auth.error };
  }

  const parsed = deleteExperienceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "ID pengalaman tidak valid.",
    };
  }

  try {
    const existing = await prisma.experience.findUnique({
      where: { id: parsed.data.experienceId },
      select: { id: true, userId: true },
    });

    if (!existing) {
      return { success: false, error: "Pengalaman tidak ditemukan." };
    }

    if (existing.userId !== auth.user.id) {
      return { success: false, error: "Akses ditolak." };
    }

    await prisma.experience.delete({
      where: { id: existing.id },
    });

    revalidatePath("/profile");
    revalidatePath(`/portfolio/${auth.user.id}`);
    revalidatePath(`/portfolio/${auth.user.username}`);
    if (auth.user.studentProfile?.nim) {
      revalidatePath(`/portfolio/${auth.user.studentProfile.nim}`);
    }

    return { success: true, data: null };
  } catch (error) {
    return {
      success: false,
      error: mapActionError(error, "Gagal menghapus pengalaman."),
    };
  }
}
