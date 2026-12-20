import { ApplicationStatus, InterviewFormat } from "@prisma/client";
import { z } from "zod";
import { MAX_PDF_BYTES } from "@/lib/storage";
import { uuidSchema } from "@/lib/validation";

export const stagedAttachmentSchema = z.object({
  storageKey: z.string().trim().min(1, "Kunci file lampiran wajib diisi."),
  originalFilename: z
    .string()
    .trim()
    .min(1, "Nama file lampiran wajib diisi.")
    .max(255, "Nama file lampiran maksimal 255 karakter."),
  size: z
    .number()
    .int("Ukuran file tidak valid.")
    .positive("File PDF tidak boleh kosong.")
    .max(MAX_PDF_BYTES, "Ukuran file PDF maksimal 10 MB."),
  mimeType: z.string().trim().max(100),
});

export const submitApplicationSchema = z.object({
  vacancyId: uuidSchema,
  attachments: z
    .array(stagedAttachmentSchema)
    .min(1, "Minimal unggah 1 dokumen PDF untuk melamar."),
});

export type SubmitApplicationInput = z.infer<typeof submitApplicationSchema>;

export const updateApplicationEvaluationSchema = z.object({
  applicationId: uuidSchema,
  status: z.nativeEnum(ApplicationStatus, {
    error: "Status lamaran tidak valid.",
  }),
  feedback: z.string().optional(),
  interviewScheduledAt: z.string().optional(),
  interviewTimezone: z.string().optional(),
  interviewFormat: z
    .union([z.nativeEnum(InterviewFormat), z.literal("")])
    .optional(),
  interviewLocation: z.string().optional(),
});

export type UpdateApplicationEvaluationFormValues = z.input<
  typeof updateApplicationEvaluationSchema
>;
export type UpdateApplicationEvaluationInput = z.output<
  typeof updateApplicationEvaluationSchema
>;
