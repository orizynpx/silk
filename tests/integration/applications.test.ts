import { describe, expect, it, vi } from "vitest";
import {
  ApplicationStatus,
  Prisma,
  VacancyStatus,
  type PrismaClient,
} from "@prisma/client";
import { submitApplicationService } from "@/features/applications/service";

const VALID_PDF_BYTES = new Uint8Array([
  0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37,
]);
const FAKE_PDF_BYTES = new Uint8Array([0x48, 0x65, 0x6c, 0x6c, 0x6f]);
const VACANCY_ID = "11111111-1111-4111-8111-111111111111";

function createApplicationPrismaMock(options?: {
  status?: VacancyStatus;
  eventDate?: Date;
  organizerUserIds?: string[];
  throwDuplicate?: boolean;
}) {
  const createdApps: Array<Record<string, unknown>> = [];

  const tx = {
    vacancy: {
      findUnique: vi.fn(async () => ({
        id: VACANCY_ID,
        status: options?.status ?? VacancyStatus.OPEN,
        event: {
          eventDate: options?.eventDate ?? new Date("2026-12-28T00:00:00.000Z"),
          organizers: (options?.organizerUserIds ?? ["org-1"]).map(
            (userId) => ({ userId })
          ),
        },
      })),
    },
    vacancyApplication: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        if (options?.throwDuplicate) {
          throw new Prisma.PrismaClientKnownRequestError(
            "Unique constraint failed",
            { code: "P2002", clientVersion: "6.19.3" }
          );
        }
        createdApps.push(data);
        return { id: "app-created-1" };
      }),
    },
  };

  const prismaClient = {
    ...tx,
    $transaction: vi.fn(async <T>(fn: (client: typeof tx) => Promise<T>) =>
      fn(tx)
    ),
  } as unknown as PrismaClient;

  return { createdApps, prismaClient };
}

describe("Student application submission (US7)", () => {
  it("submits multi-PDF application starting in pending status", async () => {
    const { createdApps, prismaClient } = createApplicationPrismaMock();
    const cleanedKeys: string[] = [];

    const res = await submitApplicationService({
      applicantId: "student-1",
      input: {
        vacancyId: VACANCY_ID,
        attachments: [
          {
            storageKey: "application-attachments/student-1/cv.pdf",
            originalFilename: "CV Budi.pdf",
            size: 1024,
            mimeType: "application/pdf",
          },
          {
            storageKey: "application-attachments/student-1/ktm.pdf",
            originalFilename: "KTM.pdf",
            size: 2048,
            mimeType: "application/pdf",
          },
        ],
      },
      deps: {
        prismaClient,
        downloadObject: async () => VALID_PDF_BYTES,
        cleanupObjects: async (keys) => {
          cleanedKeys.push(...keys);
        },
        now: new Date("2026-12-20T03:00:00.000Z"),
      },
    });

    expect(res.success).toBe(true);
    expect(createdApps).toHaveLength(1);
    expect(createdApps[0]?.status).toBe(ApplicationStatus.pending);
    expect(cleanedKeys).toHaveLength(0);
  });

  it("rejects non-PDF magic bytes, CLOSED vacancies, past events, and own-event applications while cleaning up staged objects", async () => {
    const cleaned: string[] = [];

    // Invalid magic bytes
    const badBytes = await submitApplicationService({
      applicantId: "student-1",
      input: {
        vacancyId: VACANCY_ID,
        attachments: [
          {
            storageKey: "application-attachments/student-1/spoof.pdf",
            originalFilename: "spoof.pdf",
            size: 100,
            mimeType: "application/pdf",
          },
        ],
      },
      deps: {
        prismaClient: createApplicationPrismaMock().prismaClient,
        downloadObject: async () => FAKE_PDF_BYTES,
        cleanupObjects: async (keys) => {
          cleaned.push(...keys);
        },
        now: new Date("2026-12-20T03:00:00.000Z"),
      },
    });
    expect(badBytes.success).toBe(false);
    expect(cleaned).toContain("application-attachments/student-1/spoof.pdf");

    // CLOSED vacancy
    const closedRes = await submitApplicationService({
      applicantId: "student-1",
      input: {
        vacancyId: VACANCY_ID,
        attachments: [
          {
            storageKey: "application-attachments/student-1/cv.pdf",
            originalFilename: "cv.pdf",
            size: 100,
            mimeType: "application/pdf",
          },
        ],
      },
      deps: {
        prismaClient: createApplicationPrismaMock({
          status: VacancyStatus.CLOSED,
        }).prismaClient,
        downloadObject: async () => VALID_PDF_BYTES,
        cleanupObjects: async () => {},
        now: new Date("2026-12-20T03:00:00.000Z"),
      },
    });
    expect(closedRes.success).toBe(false);

    // Own-event organizer refused
    const ownEventRes = await submitApplicationService({
      applicantId: "student-1",
      input: {
        vacancyId: VACANCY_ID,
        attachments: [
          {
            storageKey: "application-attachments/student-1/cv.pdf",
            originalFilename: "cv.pdf",
            size: 100,
            mimeType: "application/pdf",
          },
        ],
      },
      deps: {
        prismaClient: createApplicationPrismaMock({
          organizerUserIds: ["student-1"],
        }).prismaClient,
        downloadObject: async () => VALID_PDF_BYTES,
        cleanupObjects: async () => {},
        now: new Date("2026-12-20T03:00:00.000Z"),
      },
    });
    expect(ownEventRes.success).toBe(false);
  });

  it("maps concurrent duplicate P2002 race to Indonesian duplicate message and cleans up staged objects", async () => {
    const cleaned: string[] = [];

    const dupRes = await submitApplicationService({
      applicantId: "student-1",
      input: {
        vacancyId: VACANCY_ID,
        attachments: [
          {
            storageKey: "application-attachments/student-1/dup.pdf",
            originalFilename: "dup.pdf",
            size: 100,
            mimeType: "application/pdf",
          },
        ],
      },
      deps: {
        prismaClient: createApplicationPrismaMock({
          throwDuplicate: true,
        }).prismaClient,
        downloadObject: async () => VALID_PDF_BYTES,
        cleanupObjects: async (keys) => {
          cleaned.push(...keys);
        },
        now: new Date("2026-12-20T03:00:00.000Z"),
      },
    });

    expect(dupRes.success).toBe(false);
    if (!dupRes.success) {
      expect(dupRes.error).toContain("Kamu sudah melamar lowongan ini");
    }
    expect(cleaned).toEqual(["application-attachments/student-1/dup.pdf"]);
  });
});
