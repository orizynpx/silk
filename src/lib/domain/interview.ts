import { ApplicationStatus, InterviewFormat } from "@prisma/client";
import {
  DEFAULT_TIMEZONE,
  isValidIanaTimeZone,
  wallTimeToUtc,
} from "@/lib/datetime";

export const UPCOMING_INTERVIEWS_LIMIT = 5;

export interface UpcomingInterviewItem {
  applicationId: string;
  vacancyId: string;
  eventId: string;
  division: string;
  eventName: string;
  applicantId: string;
  applicantName: string;
  status: ApplicationStatus;
  interviewScheduledAt: Date;
  interviewTimezone: string;
  interviewFormat: InterviewFormat;
  interviewLocation: string;
}

/**
 * Checks whether a string parses as a safe http:// or https:// URL.
 * Used to decide whether interview locations render as clickable links or plain text.
 */
export function isSafeHttpUrl(value: string | null | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Filters applications to the shared upcoming-interview read model:
 * status = interviewing AND interviewScheduledAt > now,
 * ordered soonest-first (interviewScheduledAt ASC, applicationId ASC), capped at limit (default 5).
 * Reused identically by both Student Dashboard and Organizer Dashboard.
 */
export function filterAndSortUpcomingInterviews<
  T extends {
    id: string;
    status: ApplicationStatus;
    interviewScheduledAt: Date | null;
  },
>(
  items: readonly T[],
  now: Date = new Date(),
  limit: number = UPCOMING_INTERVIEWS_LIMIT
): Array<T & { interviewScheduledAt: Date }> {
  return items
    .filter(
      (item): item is T & { interviewScheduledAt: Date } =>
        item.status === ApplicationStatus.interviewing &&
        item.interviewScheduledAt !== null &&
        item.interviewScheduledAt.getTime() > now.getTime()
    )
    .sort((a, b) => {
      const timeDiff =
        a.interviewScheduledAt.getTime() - b.interviewScheduledAt.getTime();
      if (timeDiff !== 0) return timeDiff;
      return a.id.localeCompare(b.id);
    })
    .slice(0, limit);
}

/**
 * Builds the canonical Prisma `where` clause for upcoming interviews.
 */
export function buildUpcomingInterviewWhere(now: Date = new Date()) {
  return {
    status: ApplicationStatus.interviewing,
    interviewScheduledAt: {
      gt: now,
    },
  } as const;
}

export const INTERVIEW_LOCATION_MAX_LENGTH = 2083;

export interface InterviewFieldInput {
  status: ApplicationStatus;
  interviewScheduledAt?: string | Date | null;
  interviewTimezone?: string | null;
  interviewFormat?: InterviewFormat | string | null;
  interviewLocation?: string | null;
}

export interface NormalizedInterviewFields {
  interviewScheduledAt: Date | null;
  interviewTimezone: string | null;
  interviewFormat: InterviewFormat | null;
  interviewLocation: string | null;
}

export type InterviewValidationResult =
  | { ok: true; data: NormalizedInterviewFields }
  | { ok: false; error: string };

/**
 * Enforces interview state rules (FR-037/FR-038, data-model.md):
 * - When status === interviewing: schedule, valid IANA timezone (default Asia/Jakarta),
 *   format (online|offline), and non-empty location (<=2083) are all required.
 * - When status !== interviewing: all four interview fields are cleared to null.
 */
export function validateAndNormalizeInterviewFields(
  input: InterviewFieldInput
): InterviewValidationResult {
  if (input.status !== ApplicationStatus.interviewing) {
    return {
      ok: true,
      data: {
        interviewScheduledAt: null,
        interviewTimezone: null,
        interviewFormat: null,
        interviewLocation: null,
      },
    };
  }

  const rawTimezone = input.interviewTimezone?.trim() || DEFAULT_TIMEZONE;
  if (!isValidIanaTimeZone(rawTimezone)) {
    return {
      ok: false,
      error: "Zona waktu wawancara tidak valid.",
    };
  }

  const rawSchedule = input.interviewScheduledAt;
  let scheduledUtc: Date;
  if (rawSchedule instanceof Date) {
    if (Number.isNaN(rawSchedule.getTime())) {
      return {
        ok: false,
        error: "Jadwal wawancara wajib diisi dengan tanggal dan waktu yang valid.",
      };
    }
    scheduledUtc = rawSchedule;
  } else if (typeof rawSchedule === "string" && rawSchedule.trim().length > 0) {
    const trimmedSchedule = rawSchedule.trim();
    if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?$/.test(trimmedSchedule)) {
      try {
        scheduledUtc = wallTimeToUtc(trimmedSchedule, rawTimezone);
      } catch {
        return {
          ok: false,
          error: "Format jadwal wawancara tidak valid.",
        };
      }
    } else {
      const parsed = new Date(trimmedSchedule);
      if (Number.isNaN(parsed.getTime())) {
        return {
          ok: false,
          error: "Format jadwal wawancara tidak valid.",
        };
      }
      scheduledUtc = parsed;
    }
  } else {
    return {
      ok: false,
      error: "Jadwal wawancara wajib diisi saat status Wawancara.",
    };
  }

  const rawFormat = input.interviewFormat;
  if (
    rawFormat !== InterviewFormat.online &&
    rawFormat !== InterviewFormat.offline
  ) {
    return {
      ok: false,
      error: "Format wawancara (daring/luring) wajib dipilih saat status Wawancara.",
    };
  }

  const location = input.interviewLocation?.trim() ?? "";
  if (location.length === 0) {
    return {
      ok: false,
      error: "Lokasi atau tautan wawancara wajib diisi saat status Wawancara.",
    };
  }
  if (location.length > INTERVIEW_LOCATION_MAX_LENGTH) {
    return {
      ok: false,
      error: `Lokasi wawancara maksimal ${INTERVIEW_LOCATION_MAX_LENGTH} karakter.`,
    };
  }

  return {
    ok: true,
    data: {
      interviewScheduledAt: scheduledUtc,
      interviewTimezone: rawTimezone,
      interviewFormat: rawFormat,
      interviewLocation: location,
    },
  };
}
