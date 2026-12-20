import { EventOrganizerRole } from "@prisma/client";
import { z } from "zod";
import { isDateOnOrAfterJakartaToday } from "@/lib/datetime";
import { uuidSchema } from "@/lib/validation";

export const EVENT_ORGANIZER_ROLE_LABELS: Record<EventOrganizerRole, string> = {
  creator: "Pembuat",
  owner: "Pemilik",
  manager: "Pengelola",
};

export function parseCalendarDateToUtc(dateStr: string): Date {
  return new Date(`${dateStr.trim()}T00:00:00.000Z`);
}

export function formatDateToInputValue(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function buildEventDateSchema(now?: Date) {
  return z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal kegiatan harus YYYY-MM-DD.")
    .refine(
      (value) => isDateOnOrAfterJakartaToday(value, now),
      "Tanggal kegiatan tidak boleh sebelum hari ini (WIB)."
    );
}

export const createEventSchema = z.object({
  name: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 1, "Nama kegiatan wajib diisi.")
    .refine((v) => v.length <= 255, "Nama kegiatan maksimal 255 karakter."),
  description: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 1, "Deskripsi kegiatan wajib diisi."),
  eventDate: buildEventDateSchema(),
});

export type CreateEventFormValues = z.input<typeof createEventSchema>;
export type CreateEventInput = z.output<typeof createEventSchema>;

export const updateEventSchema = createEventSchema.extend({
  eventId: uuidSchema,
});

export type UpdateEventFormValues = z.input<typeof updateEventSchema>;
export type UpdateEventInput = z.output<typeof updateEventSchema>;

export const deleteEventSchema = z.object({
  eventId: uuidSchema,
  confirmation: z.literal(true, {
    error: "Konfirmasi penghapusan kegiatan wajib dicentang.",
  }),
});

export type DeleteEventInput = z.infer<typeof deleteEventSchema>;
