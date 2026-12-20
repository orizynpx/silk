import { VacancyStatus } from "@prisma/client";
import { z } from "zod";
import { SKILL_NAME_MAX_LENGTH } from "@/lib/domain/skills";
import { uuidSchema } from "@/lib/validation";

export const vacancyStatusSchema = z.nativeEnum(VacancyStatus, {
  error: "Status lowongan tidak valid.",
});

const skillTagsArraySchema = z
  .array(
    z
      .string()
      .transform((v) => v.trim())
      .refine((v) => v.length >= 1, "Tag skill tidak boleh kosong.")
      .refine(
        (v) => v.length <= SKILL_NAME_MAX_LENGTH,
        `Nama skill maksimal ${SKILL_NAME_MAX_LENGTH} karakter.`
      )
  )
  .default([]);

export const createVacancySchema = z.object({
  eventId: uuidSchema,
  division: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 1, "Nama divisi wajib diisi.")
    .refine((v) => v.length <= 50, "Nama divisi maksimal 50 karakter."),
  description: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 1, "Deskripsi lowongan wajib diisi."),
  status: vacancyStatusSchema.default(VacancyStatus.OPEN),
  skillTags: skillTagsArraySchema,
});

export type CreateVacancyFormValues = z.input<typeof createVacancySchema>;
export type CreateVacancyInput = z.output<typeof createVacancySchema>;

export const updateVacancySchema = z.object({
  vacancyId: uuidSchema,
  division: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 1, "Nama divisi wajib diisi.")
    .refine((v) => v.length <= 50, "Nama divisi maksimal 50 karakter."),
  description: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 1, "Deskripsi lowongan wajib diisi."),
  status: vacancyStatusSchema,
  skillTags: skillTagsArraySchema,
});

export type UpdateVacancyFormValues = z.input<typeof updateVacancySchema>;
export type UpdateVacancyInput = z.output<typeof updateVacancySchema>;

export const deleteVacancySchema = z.object({
  vacancyId: uuidSchema,
  confirmation: z.literal(true, {
    error: "Konfirmasi penghapusan lowongan wajib dicentang.",
  }),
});

export type DeleteVacancyInput = z.infer<typeof deleteVacancySchema>;
