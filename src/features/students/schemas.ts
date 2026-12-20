import { z } from "zod";

export const MAX_ROSTER_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const REQUIRED_ROSTER_HEADERS = [
  "nim",
  "name",
  "faculty",
  "study_program",
] as const;

export const OPTIONAL_ROSTER_HEADERS = ["email", "entry_year"] as const;

export const ALL_ROSTER_HEADERS = [
  "nim",
  "name",
  "email",
  "faculty",
  "study_program",
  "entry_year",
] as const;

export function normalizeRosterIdentifier(value: string): string {
  return value.trim().toLowerCase();
}

export function buildSyntheticStudentAuthEmail(nim: string): string {
  const normalized = normalizeRosterIdentifier(nim).replace(/[^a-z0-9._-]/g, "");
  return `nim-${normalized}@students.silk-ulm.invalid`;
}

const optionalEmailSchema = z
  .string()
  .optional()
  .default("")
  .transform((raw) => raw.trim().toLowerCase())
  .refine(
    (val) => val === "" || z.string().email().safeParse(val).success,
    "Format email tidak valid."
  )
  .transform((val) => (val === "" ? null : val));

const optionalEntryYearSchema = z
  .string()
  .optional()
  .default("")
  .transform((raw) => raw.trim())
  .refine(
    (val) => {
      if (val === "") return true;
      if (!/^\d{4}$/.test(val)) return false;
      const num = Number(val);
      return Number.isInteger(num) && num >= 1900 && num <= 2100;
    },
    "Tahun masuk harus berupa angka antara 1900 hingga 2100."
  )
  .transform((val) => (val === "" ? null : Number(val)));

export const studentRosterRowSchema = z.object({
  nim: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 1, "NIM wajib diisi.")
    .refine((v) => v.length <= 15, "NIM maksimal 15 karakter."),
  name: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 1, "Nama wajib diisi.")
    .refine((v) => v.length <= 255, "Nama maksimal 255 karakter."),
  email: optionalEmailSchema,
  faculty: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 1, "Fakultas wajib diisi.")
    .refine((v) => v.length <= 100, "Fakultas maksimal 100 karakter."),
  studyProgram: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 1, "Program studi wajib diisi.")
    .refine((v) => v.length <= 100, "Program studi maksimal 100 karakter."),
  entryYear: optionalEntryYearSchema,
});

export type ParsedStudentRosterRow = z.infer<typeof studentRosterRowSchema>;

export const createRosterUploadTicketInputSchema = z.object({
  filename: z
    .string()
    .trim()
    .min(1, "Nama file wajib diisi.")
    .max(255, "Nama file terlalu panjang.")
    .refine(
      (name) => name.toLowerCase().endsWith(".csv"),
      "File harus berformat CSV (.csv)."
    ),
  size: z
    .number()
    .int("Ukuran file tidak valid.")
    .positive("File CSV tidak boleh kosong.")
    .max(
      MAX_ROSTER_FILE_SIZE_BYTES,
      "Ukuran file CSV maksimal 10 MB."
    ),
  mimeType: z.string().trim().max(100),
});

export type CreateRosterUploadTicketInput = z.infer<
  typeof createRosterUploadTicketInputSchema
>;

export const runStudentSyncInputSchema = z.object({
  storageKey: z.string().trim().min(1, "Kunci penyimpanan file wajib diisi."),
  fileName: z
    .string()
    .trim()
    .min(1, "Nama file wajib diisi.")
    .max(255, "Nama file terlalu panjang."),
});

export type RunStudentSyncInput = z.infer<typeof runStudentSyncInputSchema>;

export interface StudentSyncConflict {
  rowNumber: number;
  reason: string;
}

export interface StudentSyncSummary {
  runId: string;
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  conflicts: StudentSyncConflict[];
}
