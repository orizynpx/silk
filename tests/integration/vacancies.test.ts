import { describe, expect, it, vi } from "vitest";
import { VacancyStatus, type PrismaClient } from "@prisma/client";
import {
  dedupeSkillNames,
  findOrCreateAttachableSkill,
  type SkillDbClient,
} from "@/lib/domain/skills";
import { deleteVacancyWithCascade } from "@/features/vacancies/delete";
import {
  createVacancySchema,
  updateVacancySchema,
} from "@/features/vacancies/schemas";

describe("Organizer vacancies validation, skill rules, and cascade delete (US10)", () => {
  it("validates division length, status enum, and skill tag deduplication", () => {
    const valid = createVacancySchema.safeParse({
      eventId: "11111111-1111-4111-8111-111111111111",
      division: "Acara",
      description: "Mengelola rundown kegiatan.",
      status: VacancyStatus.OPEN,
      skillTags: ["Public Speaking", "public speaking", "MC"],
    });
    expect(valid.success).toBe(true);

    const tooLong = updateVacancySchema.safeParse({
      vacancyId: "11111111-1111-4111-8111-111111111111",
      division: "x".repeat(51),
      description: "Desc",
      status: VacancyStatus.CLOSED,
      skillTags: [],
    });
    expect(tooLong.success).toBe(false);

    const deduped = dedupeSkillNames(["Desain", " desain ", "DESAIN", "Foto"]);
    expect(deduped).toHaveLength(2);
  });

  it("refuses blacklisted skill tags when attaching to a vacancy", async () => {
    const db = {
      skill: {
        findUnique: vi.fn(async () => ({
          id: "sk-bad",
          name: "BadTag",
          normalizedName: "badtag",
          blacklisted: true,
        })),
      },
    } as unknown as SkillDbClient;

    await expect(
      findOrCreateAttachableSkill(db, "BadTag")
    ).rejects.toThrow(/diblokir/i);
  });

  it("deletes vacancy with cascade, writes vacancy.deleted audit, and cleans up attachment objects", async () => {
    const audits: Array<Record<string, unknown>> = [];
    const removedKeys: string[] = [];

    const tx = {
      vacancy: {
        findUnique: vi.fn(async () => ({
          id: "vac-1",
          eventId: "evt-1",
          division: "Humas",
          applications: [
            {
              attachments: [
                { storageKey: "application-attachments/u2/portfolio.pdf" },
              ],
            },
          ],
        })),
        delete: vi.fn(async () => ({ id: "vac-1" })),
      },
      auditLogEntry: {
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          audits.push(data);
          return { id: "audit-1" };
        }),
      },
    };

    const prismaClient = {
      $transaction: vi.fn(async <T>(fn: (client: typeof tx) => Promise<T>) =>
        fn(tx)
      ),
    } as unknown as PrismaClient;

    const result = await deleteVacancyWithCascade({
      vacancyId: "vac-1",
      actor: { id: "user-1", name: "Manager Event" },
      prismaClient,
      removeAttachments: async (keys) => {
        removedKeys.push(...keys);
      },
    });

    expect(result.vacancyId).toBe("vac-1");
    expect(result.eventId).toBe("evt-1");
    expect(audits[0]?.action).toBe("vacancy.deleted");
    expect(removedKeys).toEqual(["application-attachments/u2/portfolio.pdf"]);
  });
});
