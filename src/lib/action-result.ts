import { Prisma } from "@prisma/client";
import { ZodError } from "zod";

export type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string };

export const ACTION_ERRORS = {
  UNAUTHENTICATED: "Kamu belum masuk.",
  FORBIDDEN: "Akses ditolak.",
  NOT_FOUND: "Data tidak ditemukan.",
  INTERNAL: "Terjadi kesalahan. Silakan coba lagi.",
  VALIDATION: "Data yang dimasukkan tidak valid.",
  CONFLICT: "Data sudah terdaftar dan tidak boleh duplikat.",
  RELATION_INVALID: "Data terkait tidak ditemukan atau tidak dapat diproses.",
} as const;

export class AppActionError extends Error {
  readonly code: string;

  constructor(message: string, code = "APP_ERROR") {
    super(message);
    this.name = "AppActionError";
    this.code = code;
  }
}

export function ok<T>(data: T): ActionResult<T> {
  return { success: true, data };
}

export function fail(error: string): ActionResult<never> {
  return { success: false, error };
}

export function formatBlockedActionError(
  reason: string | null | undefined
): string {
  const cleaned = reason?.trim();
  return `Akun dinonaktifkan oleh administrator. Alasan: ${cleaned || "Tidak ada alasan yang dicantumkan."}`;
}

/**
 * Maps any thrown error to a safe user-facing Indonesian message.
 * Never leaks raw database exceptions, SQL, stack traces, or internal error codes.
 */
export function mapActionError(
  error: unknown,
  fallback: string = ACTION_ERRORS.INTERNAL
): string {
  if (error instanceof AppActionError) {
    return error.message;
  }

  if (error instanceof ZodError) {
    return error.issues[0]?.message ?? ACTION_ERRORS.VALIDATION;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    switch (error.code) {
      case "P2002":
        return ACTION_ERRORS.CONFLICT;
      case "P2025":
        return ACTION_ERRORS.NOT_FOUND;
      case "P2003":
        return ACTION_ERRORS.RELATION_INVALID;
      default:
        return fallback;
    }
  }

  return fallback;
}
