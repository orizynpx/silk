import { describe, expect, it, vi } from "vitest";
import { Role, VerificationStatus, type PrismaClient } from "@prisma/client";
import { isEventOfficial } from "@/lib/domain/official";
import { deleteEventWithCascade } from "@/features/events/delete";
import { buildEventDateSchema } from "@/features/events/schemas";

describe("Organizer events rules and cascade delete (US9)", () => {
  it("rejects past event dates in Asia/Jakarta and accepts today or later", () => {
    // 2026-12-20 10:00 WIB
    const fixedNow = new Date("2026-12-20T03:00:00.000Z");
    const dateSchema = buildEventDateSchema(fixedNow);

    expect(dateSchema.safeParse("2026-12-19").success).toBe(false);
    expect(dateSchema.safeParse("2026-12-20").success).toBe(true);
    expect(dateSchema.safeParse("2026-12-25").success).toBe(true);
  });

  it("derives official status from creator organization without storing a flag on Event", () => {
    expect(
      isEventOfficial({
        role: Role.organization,
        organizationProfile: {
          verificationStatus: VerificationStatus.verified,
          official: true,
        },
      })
    ).toBe(true);

    expect(
      isEventOfficial({
        role: Role.student,
        organizationProfile: null,
      })
    ).toBe(false);
  });

  it("cascades event deletion, writes event.deleted audit in same transaction, and removes attachments best-effort", async () => {
    const audits: Array<Record<string, unknown>> = [];
    const deletedEvents: string[] = [];
    const removedStorageKeys: string[] = [];

    const tx = {
      event: {
        findUnique: vi.fn(async () => ({
          id: "evt-1",
          name: "Tech Fest 2026",
          vacancies: [
            {
              id: "vac-1",
              applications: [
                {
                  attachments: [
                    { storageKey: "application-attachments/u1/cv.pdf" },
                    { storageKey: "application-attachments/u1/krs.pdf" },
                  ],
                },
              ],
            },
          ],
        })),
        delete: vi.fn(async ({ where }: { where: { id: string } }) => {
          deletedEvents.push(where.id);
          return { id: where.id };
        }),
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

    const result = await deleteEventWithCascade({
      eventId: "evt-1",
      actor: { id: "user-1", name: "Ketua Panitia" },
      prismaClient,
      removeAttachments: async (keys) => {
        removedStorageKeys.push(...keys);
      },
    });

    expect(result.eventId).toBe("evt-1");
    expect(deletedEvents).toEqual(["evt-1"]);
    expect(audits).toHaveLength(1);
    expect(audits[0]?.action).toBe("event.deleted");
    expect(removedStorageKeys).toEqual([
      "application-attachments/u1/cv.pdf",
      "application-attachments/u1/krs.pdf",
    ]);
  });
});
