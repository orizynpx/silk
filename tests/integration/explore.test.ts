import { describe, expect, it } from "vitest";
import {
  EventOrganizerRole,
  Role,
  VacancyStatus,
  VerificationStatus,
} from "@prisma/client";
import {
  filterAndRankExploreVacancies,
  type RawExploreVacancy,
} from "@/features/vacancies/queries";

function makeVacancy(
  overrides: Partial<RawExploreVacancy> & { id: string; division: string }
): RawExploreVacancy {
  return {
    eventId: `evt-${overrides.id}`,
    description: "Deskripsi divisi",
    status: VacancyStatus.OPEN,
    createdAt: new Date("2026-12-15T00:00:00.000Z"),
    event: {
      id: `evt-${overrides.id}`,
      name: `Event ${overrides.id}`,
      eventDate: new Date("2026-12-28T00:00:00.000Z"),
      createdBy: {
        role: Role.organization,
        name: "BEM FT",
        organizationProfile: {
          verificationStatus: VerificationStatus.verified,
          official: false,
        },
      },
      organizers: [
        {
          id: `org-${overrides.id}`,
          role: EventOrganizerRole.creator,
          createdAt: new Date("2026-12-01T00:00:00.000Z"),
          user: { name: "BEM FT" },
        },
      ],
    },
    vacancySkills: [],
    ...overrides,
  };
}

describe("Explore vacancies filtering, sorting, and pagination (US6)", () => {
  it("excludes CLOSED vacancies, applies AND skill filters and officialOnly, and ranks deterministically", () => {
    const raw: RawExploreVacancy[] = [
      makeVacancy({
        id: "closed-1",
        division: "Desain",
        status: VacancyStatus.CLOSED,
      }),
      makeVacancy({
        id: "non-official-rec",
        division: "Desain Poster",
        vacancySkills: [
          { skill: { id: "s1", name: "Desain", blacklisted: false } },
          { skill: { id: "s2", name: "Foto", blacklisted: false } },
        ],
      }),
      makeVacancy({
        id: "official-rec",
        division: "Desain Grafis",
        event: {
          id: "evt-off",
          name: "Festival Resmi",
          eventDate: new Date("2026-12-28T00:00:00.000Z"),
          createdBy: {
            role: Role.organization,
            name: "UKM Resmi",
            organizationProfile: {
              verificationStatus: VerificationStatus.verified,
              official: true,
            },
          },
          organizers: [
            {
              id: "org-off",
              role: EventOrganizerRole.creator,
              createdAt: new Date("2026-12-01T00:00:00.000Z"),
              user: { name: "UKM Resmi" },
            },
          ],
        },
        vacancySkills: [
          { skill: { id: "s1", name: "Desain", blacklisted: false } },
        ],
      }),
    ];

    const viewerSkillIds = new Set(["s1"]);

    // Default explore: excludes closed, ranks recommended + official first
    const allOpen = filterAndRankExploreVacancies(raw, {
      viewerSkillIds,
      requestedPage: 1,
    });
    expect(allOpen.items.map((i) => i.id)).toEqual([
      "official-rec",
      "non-official-rec",
    ]);

    // AND skill filter: requires BOTH s1 and s2
    const andFiltered = filterAndRankExploreVacancies(raw, {
      viewerSkillIds,
      requiredFilterSkillIds: ["s1", "s2"],
      requestedPage: 1,
    });
    expect(andFiltered.items.map((i) => i.id)).toEqual(["non-official-rec"]);

    // Official-only filter
    const officialOnly = filterAndRankExploreVacancies(raw, {
      viewerSkillIds,
      officialOnly: true,
      requestedPage: 1,
    });
    expect(officialOnly.items.map((i) => i.id)).toEqual(["official-rec"]);
  });
});
