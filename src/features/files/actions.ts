"use server";

import { Role } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  fail,
  mapActionError,
  ok,
  type ActionResult,
} from "@/lib/action-result";
import { getActionUser } from "@/lib/auth/dal";
import { prisma } from "@/lib/prisma";
import {
  ALLOWED_AVATAR_MIME_TYPES,
  MAX_AVATAR_BYTES,
  MAX_PDF_BYTES,
  MAX_ROSTER_BYTES,
  STORAGE_BUCKETS,
  createSignedUploadTicket,
  downloadStorageObject,
  removeStorageObjectsBestEffort,
  validateImageBytes,
  type UploadPurpose,
} from "@/lib/storage";

const createUploadTicketSchema = z.object({
  purpose: z.enum(["avatar", "application_attachment", "student_roster"]),
  filename: z
    .string()
    .trim()
    .min(1, "Nama file wajib diisi.")
    .max(255, "Nama file maksimal 255 karakter."),
  size: z
    .number()
    .int("Ukuran file tidak valid.")
    .positive("File tidak boleh kosong."),
  mimeType: z.string().trim().max(100),
});

export type CreateUploadTicketInput = z.infer<typeof createUploadTicketSchema>;

export interface UploadTicketResponse {
  storageKey: string;
  uploadUrl: string;
  token: string;
}

const ALLOWED_AVATAR_SET = new Set<string>(ALLOWED_AVATAR_MIME_TYPES);

function validatePurposeMetadata(
  purpose: UploadPurpose,
  filename: string,
  size: number,
  mimeType: string
): string | null {
  const lowerName = filename.toLowerCase();
  const lowerMime = mimeType.toLowerCase();

  switch (purpose) {
    case "avatar": {
      if (size > MAX_AVATAR_BYTES) {
        return "Ukuran gambar profil maksimal 5 MB.";
      }
      if (lowerMime && !ALLOWED_AVATAR_SET.has(lowerMime)) {
        return "Format gambar profil harus JPEG, PNG, WebP, atau GIF.";
      }
      return null;
    }
    case "application_attachment": {
      if (size > MAX_PDF_BYTES) {
        return "Ukuran file PDF maksimal 10 MB.";
      }
      const isPdfName = lowerName.endsWith(".pdf");
      const isPdfMime = lowerMime === "application/pdf" || lowerMime === "";
      if (!isPdfName && !isPdfMime) {
        return "Lampiran lamaran harus berformat PDF (.pdf).";
      }
      return null;
    }
    case "student_roster": {
      if (size > MAX_ROSTER_BYTES) {
        return "Ukuran file CSV maksimal 10 MB.";
      }
      if (!lowerName.endsWith(".csv")) {
        return "File daftar mahasiswa harus berformat CSV (.csv).";
      }
      return null;
    }
  }
}

/**
 * Issues a short-lived signed upload URL for direct browser-to-Storage upload
 * into private buckets (`avatars`, `application-attachments`, `rosters`).
 * Enforces role authorization and metadata pre-checks per purpose.
 */
export async function createUploadTicket(
  input: CreateUploadTicketInput
): Promise<ActionResult<UploadTicketResponse>> {
  const auth = await getActionUser();
  if (!auth.ok) {
    return fail(auth.error);
  }

  const parsed = createUploadTicketSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      parsed.error.issues[0]?.message ?? "Metadata file tidak valid."
    );
  }

  const { purpose, filename, size, mimeType } = parsed.data;

  // Per-purpose role authorization
  if (purpose === "application_attachment" && auth.user.role !== Role.student) {
    return fail("Hanya mahasiswa yang dapat mengunggah lampiran lamaran.");
  }

  if (purpose === "student_roster" && auth.user.role !== Role.admin) {
    return fail("Hanya admin yang dapat mengunggah file daftar mahasiswa.");
  }

  const metaError = validatePurposeMetadata(purpose, filename, size, mimeType);
  if (metaError) {
    return fail(metaError);
  }

  try {
    const ticket = await createSignedUploadTicket(
      purpose,
      auth.user.id,
      filename
    );

    return ok({
      storageKey: ticket.storageKey,
      uploadUrl: ticket.uploadUrl,
      token: ticket.token,
    });
  } catch (error) {
    return fail(
      mapActionError(
        error,
        "Gagal membuat tiket unggah file. Silakan coba lagi."
      )
    );
  }
}

const updateAvatarSchema = z.object({
  storageKey: z.string().trim().min(1, "Kunci gambar profil wajib diisi."),
});

/**
 * Shared signed-in action usable by students, organizations, and admins to commit
 * a newly uploaded avatar after server-side magic-byte and size (<= 5 MB) verification.
 */
export async function updateAvatar(input: {
  storageKey: string;
}): Promise<ActionResult<{ avatarUrl: string }>> {
  const auth = await getActionUser();
  if (!auth.ok) {
    return fail(auth.error);
  }

  const parsed = updateAvatarSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      parsed.error.issues[0]?.message ?? "Kunci gambar profil tidak valid."
    );
  }

  const { storageKey } = parsed.data;
  const expectedPrefix = `${STORAGE_BUCKETS.AVATARS}/${auth.user.id}/`;
  if (!storageKey.startsWith(expectedPrefix)) {
    return fail("Kunci gambar profil tidak valid untuk akun ini.");
  }

  try {
    const bytes = await downloadStorageObject(
      STORAGE_BUCKETS.AVATARS,
      storageKey
    );
    if (!bytes) {
      return fail("Gambar profil tidak ditemukan. Silakan unggah ulang.");
    }

    const validation = validateImageBytes(bytes);
    if (!validation.valid) {
      await removeStorageObjectsBestEffort(STORAGE_BUCKETS.AVATARS, [
        storageKey,
      ]);
      return fail(validation.error);
    }

    const oldAvatarKey = auth.user.avatarStorageKey;

    await prisma.user.update({
      where: { id: auth.user.id },
      data: { avatarStorageKey: storageKey },
    });

    if (oldAvatarKey && oldAvatarKey !== storageKey) {
      await removeStorageObjectsBestEffort(STORAGE_BUCKETS.AVATARS, [
        oldAvatarKey,
      ]);
    }

    revalidatePath("/profile");
    revalidatePath(`/portfolio/${auth.user.id}`);
    revalidatePath(`/portfolio/${auth.user.username}`);
    if (auth.user.studentProfile?.nim) {
      revalidatePath(`/portfolio/${auth.user.studentProfile.nim}`);
    }

    return ok({ avatarUrl: `/api/files/avatars/${auth.user.id}` });
  } catch (error) {
    await removeStorageObjectsBestEffort(STORAGE_BUCKETS.AVATARS, [storageKey]);
    return fail(mapActionError(error, "Gagal memperbarui foto profil."));
  }
}
