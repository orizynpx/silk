import { z } from "zod";

export function normalizeIdentifier(value: string): string {
  return value.trim().toLowerCase();
}

export const normalizedIdentifierSchema = z
  .string()
  .transform((value) => normalizeIdentifier(value))
  .refine((value) => value.length >= 1, "Identifier wajib diisi.")
  .refine((value) => value.length <= 255, "Identifier maksimal 255 karakter.");

export const usernameSchema = z
  .string()
  .transform((value) => normalizeIdentifier(value))
  .refine((value) => value.length >= 3, "Username minimal 3 karakter.")
  .refine((value) => value.length <= 50, "Username maksimal 50 karakter.")
  .refine(
    (value) => /^[a-z0-9._-]+$/.test(value),
    "Username hanya boleh berisi huruf kecil, angka, titik, garis bawah, atau tanda hubung."
  );

export const emailSchema = z
  .string()
  .transform((value) => normalizeIdentifier(value))
  .refine((value) => value.length <= 255, "Email maksimal 255 karakter.")
  .refine(
    (value) => z.string().email().safeParse(value).success,
    "Format email tidak valid."
  );

export const optionalEmailSchema = z
  .string()
  .optional()
  .default("")
  .transform((value) => normalizeIdentifier(value))
  .refine((value) => value.length <= 255, "Email maksimal 255 karakter.")
  .refine(
    (value) => value === "" || z.string().email().safeParse(value).success,
    "Format email tidak valid."
  )
  .transform((value) => (value === "" ? null : value));

export const passwordStrengthSchema = z
  .string()
  .min(8, "Kata sandi minimal 8 karakter.")
  .regex(/[A-Z]/, "Kata sandi harus mengandung minimal 1 huruf besar.")
  .regex(/[a-z]/, "Kata sandi harus mengandung minimal 1 huruf kecil.")
  .regex(/[0-9]/, "Kata sandi harus mengandung minimal 1 angka.");

export const uuidSchema = z.string().uuid("Format ID tidak valid.");

export const pageParamSchema = z
  .union([z.string(), z.number(), z.undefined()])
  .transform((raw) => {
    if (typeof raw === "number") {
      return Number.isSafeInteger(raw) && raw >= 1 ? raw : 1;
    }
    if (typeof raw === "string") {
      const trimmed = raw.trim();
      if (/^\d+$/.test(trimmed)) {
        const parsed = Number.parseInt(trimmed, 10);
        return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : 1;
      }
    }
    return 1;
  });
