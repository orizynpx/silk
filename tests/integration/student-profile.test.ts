import { describe, expect, it, vi } from "vitest";
import {
  attachUserSkillIdempotent,
  countDistinctSkillUsers,
  filterSkillSuggestions,
  type SkillDbClient,
} from "@/lib/domain/skills";
import {
  createExperienceSchema,
  updateStudentProfileSchema,
} from "@/features/students/profile-schemas";

describe("Student profile, experience, and skill tag rules (US5)", () => {
  it("validates editable student profile fields and normalizes username/email", () => {
    const valid = updateStudentProfileSchema.safeParse({
      username: "  Budi_24  ",
      email: "  BUDI@STUDENT.ULM.AC.ID ",
      entryYear: "2024",
      bio: "  Aktif di kepanitiaan fakultas.  ",
    });

    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.username).toBe("budi_24");
      expect(valid.data.email).toBe("budi@student.ulm.ac.id");
      expect(valid.data.entryYear).toBe("2024");
      expect(valid.data.bio).toBe("Aktif di kepanitiaan fakultas.");
    }

    const badYear = updateStudentProfileSchema.safeParse({
      username: "budi_24",
      email: "",
      entryYear: "1800",
      bio: "",
    });
    expect(badYear.success).toBe(false);
  });

  it("validates experience title <=100 and required description", () => {
    expect(
      createExperienceSchema.safeParse({
        title: "Ketua Pelaksana",
        description: "Mengkoordinasi 40 panitia.",
      }).success
    ).toBe(true);

    expect(
      createExperienceSchema.safeParse({
        title: "x".repeat(101),
        description: "Desc",
      }).success
    ).toBe(false);
  });

  it("attaches skills idempotently, refuses blacklisted skills, and applies 3-distinct-user threshold", async () => {
    const upsertMock = vi.fn(async () => ({ id: "us-1" }));
    const db = {
      skill: {
        findUnique: vi.fn(async ({ where }: { where: { normalizedName?: string } }) => {
          if (where.normalizedName === "badtag") {
            return {
              id: "sk-bad",
              name: "BadTag",
              normalizedName: "badtag",
              blacklisted: true,
            };
          }
          return {
            id: "sk-1",
            name: "Public Speaking",
            normalizedName: "public speaking",
            blacklisted: false,
          };
        }),
      },
      userSkill: {
        upsert: upsertMock,
      },
    } as unknown as SkillDbClient;

    const attached = await attachUserSkillIdempotent(db, "student-1", {
      name: "  public speaking ",
    });
    expect(attached.id).toBe("sk-1");
    expect(upsertMock).toHaveBeenCalledTimes(1);

    await expect(
      attachUserSkillIdempotent(db, "student-1", { name: "BadTag" })
    ).rejects.toThrow(/diblokir/i);

    const distinct = countDistinctSkillUsers({
      studentUserIds: ["s1", "s2"],
      vacancyUserIds: ["org1"],
    });
    expect(distinct).toBe(3);

    const suggestions = filterSkillSuggestions(
      [
        {
          id: "sk-a",
          name: "Fotografi",
          normalizedName: "fotografi",
          blacklisted: false,
          seeded: false,
          distinctUserCount: distinct,
        },
        {
          id: "sk-b",
          name: "Fotografi Drone",
          normalizedName: "fotografi drone",
          blacklisted: false,
          seeded: false,
          distinctUserCount: 2,
        },
      ],
      "foto"
    );
    expect(suggestions.map((s) => s.id)).toEqual(["sk-a"]);
  });
});
