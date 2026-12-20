import { OrganizationLevel } from "@prisma/client";
import { z } from "zod";
import {
  emailSchema,
  passwordStrengthSchema,
  usernameSchema,
} from "@/lib/validation";

export const ORGANIZATION_LEVEL_LABELS: Record<OrganizationLevel, string> = {
  study_program: "Program Studi",
  faculty: "Fakultas",
  university: "Universitas",
};

export const organizationLevelSchema = z.nativeEnum(OrganizationLevel, {
  error: "Tingkat organisasi tidak valid.",
});

export const registerOrganizationSchema = z
  .object({
    name: z
      .string()
      .transform((v) => v.trim())
      .refine((v) => v.length >= 1, "Nama organisasi wajib diisi.")
      .refine((v) => v.length <= 255, "Nama organisasi maksimal 255 karakter."),
    username: usernameSchema,
    email: emailSchema,
    password: passwordStrengthSchema,
    confirmPassword: z.string().min(1, "Konfirmasi kata sandi wajib diisi."),
    level: organizationLevelSchema,
    description: z.string().optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Konfirmasi kata sandi tidak cocok.",
    path: ["confirmPassword"],
  });

export type RegisterOrganizationFormValues = z.input<
  typeof registerOrganizationSchema
>;
export type RegisterOrganizationInput = z.output<
  typeof registerOrganizationSchema
>;

export const updateOrganizationProfileSchema = z.object({
  name: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 1, "Nama organisasi wajib diisi.")
    .refine((v) => v.length <= 255, "Nama organisasi maksimal 255 karakter."),
  username: usernameSchema,
  email: emailSchema,
  level: organizationLevelSchema,
  description: z.string().optional(),
  avatarStorageKey: z.string().trim().min(1).optional().nullable(),
});

export type UpdateOrganizationProfileFormValues = z.input<
  typeof updateOrganizationProfileSchema
>;
export type UpdateOrganizationProfileInput = z.output<
  typeof updateOrganizationProfileSchema
>;
