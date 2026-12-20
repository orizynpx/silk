import { ApplicationStatus, type InterviewFormat } from "@prisma/client";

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
