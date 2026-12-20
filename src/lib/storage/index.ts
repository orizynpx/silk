import { randomUUID } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const STORAGE_BUCKETS = {
  AVATARS: "avatars",
  APPLICATION_ATTACHMENTS: "application-attachments",
  ROSTERS: "rosters",
} as const;

export type StorageBucket =
  (typeof STORAGE_BUCKETS)[keyof typeof STORAGE_BUCKETS];

export type UploadPurpose =
  | "avatar"
  | "application_attachment"
  | "student_roster";

export const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_ROSTER_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_AVATAR_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const;

export type AllowedAvatarMimeType = (typeof ALLOWED_AVATAR_MIME_TYPES)[number];

export function getBucketForPurpose(purpose: UploadPurpose): StorageBucket {
  switch (purpose) {
    case "avatar":
      return STORAGE_BUCKETS.AVATARS;
    case "application_attachment":
      return STORAGE_BUCKETS.APPLICATION_ATTACHMENTS;
    case "student_roster":
      return STORAGE_BUCKETS.ROSTERS;
  }
}

export function sanitizeFileExtension(
  filename: string,
  fallback: string
): string {
  const lastDot = filename.lastIndexOf(".");
  if (lastDot === -1) return fallback;
  const ext = filename
    .slice(lastDot + 1)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  return ext || fallback;
}

export function buildStorageKey(
  purpose: UploadPurpose,
  actorUserId: string,
  filename: string
): string {
  const bucket = getBucketForPurpose(purpose);
  const id = randomUUID();

  switch (purpose) {
    case "avatar": {
      const ext = sanitizeFileExtension(filename, "jpg");
      return `${bucket}/${actorUserId}/${id}.${ext}`;
    }
    case "application_attachment":
      return `${bucket}/${actorUserId}/${id}.pdf`;
    case "student_roster":
      return `${bucket}/${actorUserId}/${id}.csv`;
  }
}

export interface SignedUploadTicket {
  bucket: StorageBucket;
  storageKey: string;
  uploadUrl: string;
  token: string;
}

export async function createSignedUploadTicket(
  purpose: UploadPurpose,
  actorUserId: string,
  filename: string
): Promise<SignedUploadTicket> {
  const bucket = getBucketForPurpose(purpose);
  const storageKey = buildStorageKey(purpose, actorUserId, filename);
  const supabaseAdmin = createSupabaseAdminClient();

  const { data, error } = await supabaseAdmin.storage
    .from(bucket)
    .createSignedUploadUrl(storageKey);

  if (error || !data) {
    throw new Error(
      `Failed to create signed upload URL for bucket ${bucket}: ${error?.message ?? "unknown error"}`
    );
  }

  return {
    bucket,
    storageKey,
    uploadUrl: data.signedUrl,
    token: data.token,
  };
}

/**
 * Checks whether bytes begin with the `%PDF-` signature.
 */
export function isPdfMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 5) return false;
  return (
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d // -
  );
}

/**
 * Detects JPEG, PNG, GIF, or WebP from actual file magic bytes.
 */
export function detectImageMimeType(
  bytes: Uint8Array
): AllowedAvatarMimeType | null {
  if (bytes.length < 4) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // GIF87a / GIF89a
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 && // G
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x38 && // 8
    (bytes[4] === 0x37 || bytes[4] === 0x39) && // 7 or 9
    bytes[5] === 0x61 // a
  ) {
    return "image/gif";
  }

  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46 && // F
    bytes[8] === 0x57 && // W
    bytes[9] === 0x45 && // E
    bytes[10] === 0x42 && // B
    bytes[11] === 0x50 // P
  ) {
    return "image/webp";
  }

  return null;
}

export type ByteValidationResult =
  | { valid: true; mimeType: string; sizeBytes: number }
  | { valid: false; error: string };

export function validatePdfBytes(bytes: Uint8Array): ByteValidationResult {
  if (bytes.byteLength === 0) {
    return { valid: false, error: "File PDF tidak boleh kosong." };
  }
  if (bytes.byteLength > MAX_PDF_BYTES) {
    return { valid: false, error: "Ukuran file PDF maksimal 10 MB." };
  }
  if (!isPdfMagicBytes(bytes)) {
    return { valid: false, error: "File harus berupa dokumen PDF yang valid." };
  }
  return {
    valid: true,
    mimeType: "application/pdf",
    sizeBytes: bytes.byteLength,
  };
}

export function validateImageBytes(bytes: Uint8Array): ByteValidationResult {
  if (bytes.byteLength === 0) {
    return { valid: false, error: "File gambar tidak boleh kosong." };
  }
  if (bytes.byteLength > MAX_AVATAR_BYTES) {
    return { valid: false, error: "Ukuran gambar maksimal 5 MB." };
  }
  const detectedMime = detectImageMimeType(bytes);
  if (!detectedMime) {
    return {
      valid: false,
      error: "Format gambar harus JPEG, PNG, WebP, atau GIF yang valid.",
    };
  }
  return {
    valid: true,
    mimeType: detectedMime,
    sizeBytes: bytes.byteLength,
  };
}

/**
 * Downloads a private object from Supabase Storage as bytes on the server.
 */
export async function downloadStorageObject(
  bucket: StorageBucket,
  storageKey: string
): Promise<Uint8Array | null> {
  const supabaseAdmin = createSupabaseAdminClient();
  const { data, error } = await supabaseAdmin.storage
    .from(bucket)
    .download(storageKey);

  if (error || !data) {
    return null;
  }

  return new Uint8Array(await data.arrayBuffer());
}

/**
 * Best-effort removal of Storage objects after DB commit or failed upload compensation.
 * Failures are logged and never rethrown so DB remains the source of truth.
 */
export async function removeStorageObjectsBestEffort(
  bucket: StorageBucket,
  storageKeys: readonly string[]
): Promise<void> {
  const uniqueKeys = Array.from(
    new Set(storageKeys.map((k) => k.trim()).filter((k) => k.length > 0))
  );
  if (uniqueKeys.length === 0) return;

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { error } = await supabaseAdmin.storage
      .from(bucket)
      .remove(uniqueKeys);
    if (error) {
      console.error(
        `[storage] Failed to remove ${uniqueKeys.length} object(s) from bucket "${bucket}":`,
        error.message
      );
    }
  } catch (err) {
    console.error(
      `[storage] Unexpected error removing object(s) from bucket "${bucket}":`,
      err
    );
  }
}
