import { describe, expect, it, vi } from "vitest";
import {
  blacklistSkillWithLinkRemoval,
  findOrCreateAttachableSkill,
  isEligibleSkillSuggestion,
  unblacklistSkill,
  type SkillDbClient,
} from "@/lib/domain/skills";
import { filterAndSortAdminSkills } from "@/features/skills/admin-queries";

describe("Admin skill tag moderation (US16)", () => {
  it("blacklists a skill removing links, blocks reuse, and restores seeded suggestion on unblacklist", async () => {
    const skillState = {
      id: "sk-1",
      name: "Desain Grafis",
      normalizedName: "desain grafis",
      blacklisted: false,
      seeded: true,
    };

    const db = {
      skill: {
        findUnique: vi.fn(async () => ({ ...skillState })),
        update: vi.fn(async ({ data }: { data: { blacklisted: boolean } }) => {
          skillState.blacklisted = data.blacklisted;
          return { ...skillState };
        }),
      },
      userSkill: {
        deleteMany: vi.fn(async () => ({ count: 5 })),
      },
      vacancySkill: {
        deleteMany: vi.fn(async () => ({ count: 3 })),
      },
    } as unknown as SkillDbClient;

    const bl = await blacklistSkillWithLinkRemoval(db, "sk-1");
    expect(bl.skill.blacklisted).toBe(true);
    expect(bl.removedUserSkills).toBe(5);
    expect(bl.removedVacancySkills).toBe(3);

    // Future attachment refused
    await expect(
      findOrCreateAttachableSkill(db, "Desain Grafis")
    ).rejects.toThrow(/diblokir/i);

    // Unblacklist restores seeded suggestion eligibility without restoring links
    const unbl = await unblacklistSkill(db, "sk-1");
    expect(unbl.blacklisted).toBe(false);
    expect(
      isEligibleSkillSuggestion({
        blacklisted: unbl.blacklisted,
        seeded: unbl.seeded,
        distinctUserCount: 0,
      })
    ).toBe(true);
  });

  it("filters and sorts admin skill list by name, student usage, vacancy usage, and active/blacklisted", () => {
    const list = [
      {
        id: "1",
        name: "Public Speaking",
        normalizedName: "public speaking",
        blacklisted: false,
        seeded: true,
        studentUsageCount: 2,
        vacancyUsageCount: 5,
        updatedAt: new Date("2026-12-10T00:00:00.000Z"),
      },
      {
        id: "2",
        name: "Desain Grafis",
        normalizedName: "desain grafis",
        blacklisted: false,
        seeded: true,
        studentUsageCount: 10,
        vacancyUsageCount: 1,
        updatedAt: new Date("2026-12-12T00:00:00.000Z"),
      },
      {
        id: "3",
        name: "NSFW Tag",
        normalizedName: "nsfw tag",
        blacklisted: true,
        seeded: false,
        studentUsageCount: 0,
        vacancyUsageCount: 0,
        updatedAt: new Date("2026-12-15T00:00:00.000Z"),
      },
    ];

    const byStudents = filterAndSortAdminSkills(list, {
      filter: "active",
      sort: "students",
      requestedPage: 1,
    });
    expect(byStudents.items.map((s) => s.id)).toEqual(["2", "1"]);

    const byVacancies = filterAndSortAdminSkills(list, {
      filter: "active",
      sort: "vacancies",
      requestedPage: 1,
    });
    expect(byVacancies.items.map((s) => s.id)).toEqual(["1", "2"]);

    const blacklistedOnly = filterAndSortAdminSkills(list, {
      filter: "blacklisted",
      requestedPage: 1,
    });
    expect(blacklistedOnly.items.map((s) => s.id)).toEqual(["3"]);
  });
});
