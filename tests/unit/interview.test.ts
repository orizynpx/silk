import { describe, expect, it } from "vitest";
import { ApplicationStatus, InterviewFormat } from "@prisma/client";
import {
  filterAndSortUpcomingInterviews,
  isSafeHttpUrl,
  validateAndNormalizeInterviewFields,
} from "@/lib/domain/interview";

describe("interview state machine and upcoming-interview helper (US12)", () => {
  it("requires schedule, timezone, format, and location when status is interviewing", () => {
    const missingAll = validateAndNormalizeInterviewFields({
      status: ApplicationStatus.interviewing,
    });
    expect(missingAll.ok).toBe(false);

    const valid = validateAndNormalizeInterviewFields({
      status: ApplicationStatus.interviewing,
      interviewScheduledAt: "2026-12-25T14:30",
      interviewTimezone: "Asia/Jakarta",
      interviewFormat: InterviewFormat.online,
      interviewLocation: "https://meet.google.com/abc-defg-hij",
    });

    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.data.interviewScheduledAt?.toISOString()).toBe(
        "2026-12-25T07:30:00.000Z"
      );
      expect(valid.data.interviewTimezone).toBe("Asia/Jakarta");
      expect(valid.data.interviewFormat).toBe(InterviewFormat.online);
      expect(valid.data.interviewLocation).toBe(
        "https://meet.google.com/abc-defg-hij"
      );
    }
  });

  it("clears all four interview fields when leaving interviewing status", () => {
    const leftInterview = validateAndNormalizeInterviewFields({
      status: ApplicationStatus.accepted,
      interviewScheduledAt: "2026-12-25T14:30",
      interviewTimezone: "Asia/Jakarta",
      interviewFormat: InterviewFormat.offline,
      interviewLocation: "Ruang 101",
    });

    expect(leftInterview.ok).toBe(true);
    if (leftInterview.ok) {
      expect(leftInterview.data).toEqual({
        interviewScheduledAt: null,
        interviewTimezone: null,
        interviewFormat: null,
        interviewLocation: null,
      });
    }
  });

  it("validates http/https URLs safely and orders upcoming interviews soonest-first", () => {
    expect(isSafeHttpUrl("https://meet.google.com/abc")).toBe(true);
    expect(isSafeHttpUrl("http://localhost:3000/room")).toBe(true);
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("Gedung A Ruang 201")).toBe(false);

    const now = new Date("2026-12-20T05:00:00.000Z");
    const sorted = filterAndSortUpcomingInterviews(
      [
        {
          id: "past",
          status: ApplicationStatus.interviewing,
          interviewScheduledAt: new Date("2026-12-20T04:00:00.000Z"),
        },
        {
          id: "later",
          status: ApplicationStatus.interviewing,
          interviewScheduledAt: new Date("2026-12-22T05:00:00.000Z"),
        },
        {
          id: "sooner",
          status: ApplicationStatus.interviewing,
          interviewScheduledAt: new Date("2026-12-21T05:00:00.000Z"),
        },
        {
          id: "not-interviewing",
          status: ApplicationStatus.pending,
          interviewScheduledAt: new Date("2026-12-20T06:00:00.000Z"),
        },
      ],
      now
    );

    expect(sorted.map((s) => s.id)).toEqual(["sooner", "later"]);
  });
});
