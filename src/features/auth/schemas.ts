import { z } from "zod";
import { emailSchema, usernameSchema } from "@/lib/validation";

export const passwordStrengthSchema = z
  .string()
  .min(8, "Kata sandi minimal 8 karakter.")
  .regex(/[A-Z]/, "Kata sandi harus mengandung minimal 1 huruf besar.")
  .regex(/[a-z]/, "Kata sandi harus mengandung minimal 1 huruf kecil.")
  .regex(/[0-9]/, "Kata sandi harus mengandung minimal 1 angka.");

export const loginSchema = z.object({
  identifier: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 1, "Username atau email wajib diisi."),
  password: z.string().min(1, "Kata sandi wajib diisi."),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const setPasswordFromTokenSchema = z
  .object({
    token: z.string().trim().min(1, "Token tidak valid."),
    password: passwordStrengthSchema,
    confirmPassword: z
      .string()
      .min(1, "Konfirmasi kata sandi wajib diisi."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Konfirmasi kata sandi tidak cocok.",
    path: ["confirmPassword"],
  });

export type SetPasswordFromTokenInput = z.infer<
  typeof setPasswordFromTokenSchema
>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Kata sandi saat ini wajib diisi."),
    newPassword: passwordStrengthSchema,
    confirmPassword: z
      .string()
      .min(1, "Konfirmasi kata sandi baru wajib diisi."),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Konfirmasi kata sandi baru tidak cocok.",
    path: ["confirmPassword"],
  });

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const updateAdminProfileSchema = z.object({
  name: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 1, "Nama wajib diisi.")
    .refine((v) => v.length <= 255, "Nama maksimal 255 karakter."),
  username: usernameSchema,
  email: emailSchema,
});

export type UpdateAdminProfileInput = z.infer<typeof updateAdminProfileSchema>;
