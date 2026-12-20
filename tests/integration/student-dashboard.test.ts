import { describe, expect, it } from "vitest";
import {
  ApplicationStatus,
  InterviewFormat,
  Role,
  VacancyStatus,
  VerificationStatus,
} from "@prisma/client";
import { buildStudentDashboardData } from "@/features/dashboards/student";

describe("Student dashboard read models (US8)", () => {
  it("computes status counts, excludes applied vacancies from top-5 recommendations, orders upcoming interviews soonest-first, and extracts rejection notes", () => {
    const now = new Date("2026-12-20T05:00:00.000Z");

    const data = buildStudentDashboardData({
      now,
      viewerSkillIds: new Set(["s1", "s2"]),
      applications: [
        {
          id: "app-1",
          vacancyId: "vac-applied",
          status: ApplicationStatus.interviewing,
          interviewScheduledAt: new Date("2026-12-22T07:00:00.000Z"),
          interviewTimezone: "Asia/Jakarta",
          interviewFormat: InterviewFormat.online,
          interviewLocation: "https://meet.google.com/abc",
          feedback: null,
          createdAt: new Date("2026-12-18T00:00:00.000Z"),
          updatedAt: new Date("2026-12-18T00:00:00.000Z"),
          vacancy: { division: "Acara", event: { name: "Event A" } },
        },
        {
          id: "app-2",
          vacancyId: "vac-2",
          status: ApplicationStatus.interviewing,
          interviewScheduledAt: new Date("2026-12-21T07:00:00.000Z"),
          interviewTimezone: "Asia/Jakarta",
          interviewFormat: InterviewFormat.offline,
          interviewLocation: "Ruang Rapat 2",
          feedback: null,
          createdAt: new Date("2026-12-19T00:00:00.000Z"),
          updatedAt: new Date("2026-12-19T00:00:00.000Z"),
          vacancy: { division: "Humas", event: { name: "Event B" } },
        },
        {
          id: "app-3",
          vacancyId: "vac-3",
          status: ApplicationStatus.rejected,
          interviewScheduledAt: null,
          interviewTimezone: null,
          interviewFormat: null,
          interviewLocation: null,
          feedback: "Perkuat portofolio desain terlebih dahulu.",
          createdAt: new Date("2026-12-17T00:00:00.000Z"),
          updatedAt: new Date("2026-12-19T12:00:00.000Z"),
          vacancy: { division: "Desain", event: { name: "Event C" } },
        },
      ],
      openVacancies: [
        {
          id: "vac-applied",
          division: "Acara",
          status: VacancyStatus.OPEN,
          createdAt: new Date("2026-12-10T00:00:00.000Z"),
          event: {
            name: "Event A",
            eventDate: new Date("2026-12-30T00:00:00.000Z"),
            createdBy: { role: Role.student, organizationProfile: null },
          },
          vacancySkills: [{ skill: { id: "s1", blacklisted: false } }],
        },
        {
          id: "vac-rec-official",
          division: "Dokumentasi",
          status: VacancyStatus.OPEN,
          createdAt: new Date("2026-12-10T00:00:00.000Z"),
          event: {
            name: "Event Resmi",
            eventDate: new Date("2026-12-30T00:00:00.000Z"),
            createdBy: {
              role: Role.organization,
              organizationProfile: {
                verificationStatus: VerificationStatus.verified,
                official: true,
              },
            },
          },
          vacancySkills: [{ skill: { id: "s1", blacklisted: false } }],
        },
        {
          id: "vac-rec-non-official",
          division: "Logistik",
          status: VacancyStatus.OPEN,
          createdAt: new Date("2026-12-12T00:00:00.000Z"),
          event: {
            name: "Event Biasa",
            eventDate: new Date("2026-12-30T00:00:00.000Z"),
            createdBy: { role: Role.student, organizationProfile: null },
          },
          vacancySkills: [{ skill: { id: "s1", blacklisted: false } }],
        },
      ],
    });

    expect(data.counts).toEqual({
      total: 3,
      pending: 0,
      interviewing: 2,
      accepted: 0,
      rejected: 1,
    });
    expect(data.recommendations.map((r) => r.id)).toEqual([
      "vac-rec-official",
      "vac-rec-non-official",
    ]);
    expect(data.upcomingInterviews.map((i) => i.id)).toEqual([
      "app-2",
      "app-1",
    ]);
    expect(data.rejectionNotes).toHaveLength(1);
    expect(data.rejectionNotes[0]?.feedback).toContain("portofolio desain");
  });
});
