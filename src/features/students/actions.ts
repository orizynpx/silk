"use server";

import { randomUUID } from "node:crypto";
import { Role } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { requireActionRole } from "@/lib/auth/dal";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  createRosterUploadTicketInputSchema,
  runStudentSyncInputSchema,
  type CreateRosterUploadTicketInput,
  type RunStudentSyncInput,
  type StudentSyncSummary,
} from "@/features/students/schemas";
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
