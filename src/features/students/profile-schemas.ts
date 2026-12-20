import { z } from "zod";
import {
  normalizeIdentifier,
  usernameSchema,
  uuidSchema,
} from "@/lib/validation";

export const updateStudentProfileSchema = z.object({
  username: usernameSchema,
  email: z
    .string()
    .transform((v) => normalizeIdentifier(v))
    .refine((v) => v.length <= 255, "Email maksimal 255 karakter.")
    .refine(
      (v) => v === "" || z.string().email().safeParse(v).success,
      "Format email tidak valid."
    ),
  entryYear: z
    .string()
    .transform((v) => v.trim())
    .refine(
      (v) => {
        if (v === "") return true;
        if (!/^\d{4}$/.test(v)) return false;
        const num = Number.parseInt(v, 10);
        return Number.isInteger(num) && num >= 1900 && num <= 2100;
      },
      "Tahun masuk harus berupa angka antara 1900 hingga 2100."
    ),
  bio: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length <= 2000, "Bio maksimal 2000 karakter."),
});

export type UpdateStudentProfileFormValues = z.input<
  typeof updateStudentProfileSchema
>;

export const createExperienceSchema = z.object({
  title: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 1, "Judul pengalaman wajib diisi.")
    .refine((v) => v.length <= 100, "Judul pengalaman maksimal 100 karakter."),
  description: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 1, "Deskripsi pengalaman wajib diisi."),
});

export type CreateExperienceFormValues = z.input<typeof createExperienceSchema>;

export const updateExperienceSchema = createExperienceSchema.extend({
  experienceId: uuidSchema,
});

export type UpdateExperienceFormValues = z.input<typeof updateExperienceSchema>;

export const deleteExperienceSchema = z.object({
  experienceId: uuidSchema,
});
