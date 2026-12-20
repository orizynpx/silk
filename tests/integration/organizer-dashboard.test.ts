import { describe, expect, it } from "vitest";
import {
  ApplicationStatus,
  EventOrganizerRole,
  InterviewFormat,
  Role,
  VacancyStatus,
  VerificationStatus,
} from "@prisma/client";
import { buildOrganizerDashboardData } from "@/features/dashboards/organizer";

describe("Organizer dashboard read models (US13)", () => {
  it("computes funnel with pending emphasis, past-event marking, top-5 interviews, and collaborators", () => {
    // 2026-12-20 10:00 WIB
    const now = new Date("2026-12-20T03:00:00.000Z");

    const data = buildOrganizerDashboardData({
      actorId: "org-user-1",
      now,
      events: [
        {
          id: "evt-1",
          name: "Tech Fest 2026",
          eventDate: new Date("2026-12-25T00:00:00.000Z"),
          createdAt: new Date("2026-12-15T00:00:00.000Z"),
          createdBy: {
            role: Role.organization,
            organizationProfile: {
              verificationStatus: VerificationStatus.verified,
              official: true,
            },
          },
          organizers: [
            {
              userId: "org-user-1",
              role: EventOrganizerRole.creator,
              user: {
                id: "org-user-1",
                name: "BEM FT",
                role: Role.organization,
                avatarStorageKey: null,
              },
            },
            {
              userId: "collab-1",
              role: EventOrganizerRole.manager,
              user: {
                id: "collab-1",
                name: "Budi Santoso",
                role: Role.student,
                avatarStorageKey: null,
              },
            },
          ],
          vacancies: [
            {
              id: "vac-1",
              division: "Acara",
              status: VacancyStatus.OPEN,
              applications: [
                {
                  id: "app-pending",
                  status: ApplicationStatus.pending,
                  interviewScheduledAt: null,
                  interviewTimezone: null,
                  interviewFormat: null,
                  interviewLocation: null,
                  applicant: { name: "Ani" },
                },
                {
                  id: "app-interview",
                  status: ApplicationStatus.interviewing,
                  interviewScheduledAt: new Date("2026-12-21T07:00:00.000Z"),
                  interviewTimezone: "Asia/Jakarta",
                  interviewFormat: InterviewFormat.online,
                  interviewLocation: "https://meet.google.com/xyz",
                  applicant: { name: "Citra" },
                },
              ],
            },
          ],
        },
        {
          id: "evt-past",
          name: "Seminar Kemarin",
          eventDate: new Date("2026-12-19T00:00:00.000Z"),
          createdAt: new Date("2026-12-01T00:00:00.000Z"),
          createdBy: { role: Role.student, organizationProfile: null },
          organizers: [
            {
              userId: "org-user-1",
              role: EventOrganizerRole.owner,
              user: {
                id: "org-user-1",
                name: "BEM FT",
                role: Role.organization,
                avatarStorageKey: null,
              },
            },
          ],
          vacancies: [],
        },
      ],
    });

    expect(data.totalEvents).toBe(2);
    expect(data.openVacancies).toBe(1);
    expect(data.totalApplications).toBe(2);
    expect(data.funnel).toEqual({
      pending: 1,
      interviewing: 1,
      accepted: 0,
      rejected: 0,
      needsReview: true,
    });
    expect(data.ownEvents.find((e) => e.id === "evt-past")?.isPast).toBe(true);
    expect(data.ownEvents.find((e) => e.id === "evt-1")?.official).toBe(true);
    expect(data.upcomingInterviews.map((i) => i.id)).toEqual(["app-interview"]);
    expect(data.collaborators.map((c) => c.userId)).toEqual(["collab-1"]);
  });
});
