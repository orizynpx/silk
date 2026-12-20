import { describe, expect, it, vi } from "vitest";
import {
  blacklistSkillWithLinkRemoval,
  countDistinctSkillUsers,
  dedupeSkillNames,
  filterSkillSuggestions,
  isEligibleSkillSuggestion,
  validateSkillName,
  type SkillDbClient,
} from "@/lib/domain/skills";

describe("skills domain rules", () => {
  it("normalizes, validates <=50 char tags, and deduplicates case-insensitively", () => {
    expect(validateSkillName("  Desain Grafis  ")).toEqual({
      ok: true,
      name: "Desain Grafis",
      normalizedName: "desain grafis",
    });

    expect(validateSkillName("   ").ok).toBe(false);
    expect(validateSkillName("a".repeat(51)).ok).toBe(false);

    const deduped = dedupeSkillNames([
      "Public Speaking",
      "  public speaking ",
      "PUBLIC SPEAKING",
      "Desain Grafis",
      "",
    ]);
    expect(deduped).toEqual([
      { name: "Public Speaking", normalizedName: "public speaking" },
      { name: "Desain Grafis", normalizedName: "desain grafis" },
    ]);
  });

  it("enforces seeded-or-3-distinct-user suggestion rule across student and vacancy usage", () => {
    const distinctCount = countDistinctSkillUsers({
      studentUserIds: ["u1", "u2"],
      vacancyUserIds: ["u2", "u3"], // u2 overlaps, u3 is 3rd distinct user
    });
    expect(distinctCount).toBe(3);

    expect(
      isEligibleSkillSuggestion({
        blacklisted: false,
        seeded: true,
        distinctUserCount: 0,
      })
    ).toBe(true);

    expect(
      isEligibleSkillSuggestion({
        blacklisted: false,
        seeded: false,
        distinctUserCount: 2,
      })
    ).toBe(false);

    expect(
      isEligibleSkillSuggestion({
        blacklisted: false,
        seeded: false,
        distinctUserCount: 3,
      })
    ).toBe(true);

    expect(
      isEligibleSkillSuggestion({
        blacklisted: true,
        seeded: true,
        distinctUserCount: 100,
      })
    ).toBe(false);

    const suggestions = filterSkillSuggestions(
      [
        {
          id: "1",
          name: "Desain Grafis",
          normalizedName: "desain grafis",
          blacklisted: false,
          seeded: true,
          distinctUserCount: 0,
        },
        {
          id: "2",
          name: "Desain 3D",
          normalizedName: "desain 3d",
          blacklisted: false,
          seeded: false,
          distinctUserCount: 2,
        },
        {
          id: "3",
          name: "Desain Poster",
          normalizedName: "desain poster",
          blacklisted: false,
          seeded: false,
          distinctUserCount: 3,
        },
        {
          id: "4",
          name: "Desain Terlarang",
          normalizedName: "desain terlarang",
          blacklisted: true,
          seeded: true,
          distinctUserCount: 10,
        },
      ],
      "desain"
    );

    expect(suggestions.map((s) => s.id)).toEqual(["1", "3"]);
  });

  it("removes all UserSkill and VacancySkill links when blacklisting a skill", async () => {
    const db = {
      skill: {
        findUnique: vi.fn(async () => ({ id: "sk-1", name: "Spam Tag" })),
        update: vi.fn(async () => ({
          id: "sk-1",
          name: "Spam Tag",
          blacklisted: true,
        })),
      },
      userSkill: {
        deleteMany: vi.fn(async () => ({ count: 4 })),
      },
      vacancySkill: {
        deleteMany: vi.fn(async () => ({ count: 2 })),
      },
    } as unknown as SkillDbClient;

    const result = await blacklistSkillWithLinkRemoval(db, "sk-1");
    expect(result.skill.blacklisted).toBe(true);
    expect(result.removedUserSkills).toBe(4);
    expect(result.removedVacancySkills).toBe(2);
  });
});
