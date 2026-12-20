import { describe, expect, it } from "vitest";
import { EventOrganizerRole } from "@prisma/client";
import {
  compareDashboardRecommendations,
  compareExploreVacancies,
  computeSkillMatch,
  pickDisplayOrganizer,
} from "@/lib/domain/recommendation";

describe("recommendation domain rules (US6)", () => {
  it("computes >=50% with >=1 required skill recommendation threshold", () => {
    const viewer = new Set(["s1", "s2"]);

    // 0 required skills -> never recommended
    expect(computeSkillMatch(viewer, []).recommended).toBe(false);

    // 1 of 2 matched (50%) -> recommended
    const half = computeSkillMatch(viewer, ["s1", "s3"]);
    expect(half.matchedCount).toBe(1);
    expect(half.requiredCount).toBe(2);
    expect(half.recommended).toBe(true);

    // 1 of 3 matched (33%) -> not recommended
    const third = computeSkillMatch(viewer, ["s1", "s3", "s4"]);
    expect(third.recommended).toBe(false);
  });

  it("orders explore vacancies: recommended -> official -> createdAt desc -> id asc", () => {
    const t1 = new Date("2026-12-10T00:00:00.000Z");
    const t2 = new Date("2026-12-15T00:00:00.000Z");

    const items = [
      { id: "d", createdAt: t2, official: false, recommended: false },
      { id: "c", createdAt: t1, official: true, recommended: false },
      { id: "b", createdAt: t2, official: false, recommended: true },
      { id: "a", createdAt: t1, official: true, recommended: true },
    ];

    const sorted = [...items].sort(compareExploreVacancies);
    expect(sorted.map((x) => x.id)).toEqual(["a", "b", "c", "d"]);
  });

  it("orders dashboard recommendations: matchedCount desc -> official desc -> createdAt desc -> id asc", () => {
    const t = new Date("2026-12-15T00:00:00.000Z");
    const items = [
      { id: "b", createdAt: t, official: false, matchedCount: 2 },
      { id: "a", createdAt: t, official: true, matchedCount: 2 },
      { id: "c", createdAt: t, official: false, matchedCount: 3 },
    ];

    const sorted = [...items].sort(compareDashboardRecommendations);
    expect(sorted.map((x) => x.id)).toEqual(["c", "a", "b"]);
  });

  it("picks display organizer preferring creator, then earliest owner, then earliest manager", () => {
    const chosen = pickDisplayOrganizer([
      {
        id: "m1",
        role: EventOrganizerRole.manager,
        createdAt: new Date("2026-12-01T00:00:00.000Z"),
        name: "Manager Awal",
      },
      {
        id: "o2",
        role: EventOrganizerRole.owner,
        createdAt: new Date("2026-12-05T00:00:00.000Z"),
        name: "Owner Kedua",
      },
      {
        id: "o1",
        role: EventOrganizerRole.owner,
        createdAt: new Date("2026-12-02T00:00:00.000Z"),
        name: "Owner Pertama",
      },
    ]);
    expect(chosen?.name).toBe("Owner Pertama");
  });
});
