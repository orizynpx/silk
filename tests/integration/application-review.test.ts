import { describe, expect, it, vi } from "vitest";
import {
  ApplicationStatus,
  InterviewFormat,
  type PrismaClient,
} from "@prisma/client";
import { updateApplicationEvaluationService } from "@/features/applications/service";

const APP_ID = "22222222-2222-4222-8222-222222222222";

function createReviewHarness(options?: {
  initialStatus?: ApplicationStatus;
  isOrganizer?: boolean;
}) {
  const updates: Array<Record<string, unknown>> = [];
  const audits: Array<Record<string, unknown>> = [];

  const tx = {
    vacancyApplication: {
      findUnique: vi.fn(async () => ({
        id: APP_ID,
        status: options?.initialStatus ?? ApplicationStatus.pending,
        vacancy: {
          id: "vac-1",
          event: {
            organizers:
              options?.isOrganizer === false ? [] : [{ id: "org-row-1" }],
          },
        },
      })),
      update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        updates.push(data);
        return { id: APP_ID };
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
    ...tx,
    $transaction: vi.fn(async <T>(fn: (client: typeof tx) => Promise<T>) =>
      fn(tx)
    ),
  } as unknown as PrismaClient;

  return { updates, audits, prismaClient };
}

describe("Organizer application review & evaluation (US12)", () => {
  it("allows free status transitions, enforces interview fields, clears them on leave, and writes application.updated audit metadata", async () => {
    const h1 = createReviewHarness({
      initialStatus: ApplicationStatus.pending,
    });

    const toInterview = await updateApplicationEvaluationService({
      actor: { id: "org-1", name: "Ketua Panitia" },
      input: {
        applicationId: APP_ID,
        status: ApplicationStatus.interviewing,
        feedback: "Sampai jumpa di sesi wawancara.",
        interviewScheduledAt: "2026-12-26T10:00",
        interviewTimezone: "Asia/Jakarta",
        interviewFormat: InterviewFormat.online,
        interviewLocation: "https://meet.google.com/abc",
      },
      prismaClient: h1.prismaClient,
    });

    expect(toInterview.success).toBe(true);
    expect(h1.audits[0]?.action).toBe("application.updated");
    expect(h1.audits[0]?.metadata).toEqual({
      previousStatus: ApplicationStatus.pending,
      newStatus: ApplicationStatus.interviewing,
      feedbackPresence: true,
    });

    // Leaving interviewing clears interview fields
    const h2 = createReviewHarness({
      initialStatus: ApplicationStatus.interviewing,
    });

    const toAccepted = await updateApplicationEvaluationService({
      actor: { id: "org-1", name: "Ketua Panitia" },
      input: {
        applicationId: APP_ID,
        status: ApplicationStatus.accepted,
        feedback: "",
      },
      prismaClient: h2.prismaClient,
    });

    expect(toAccepted.success).toBe(true);
    expect(h2.updates[0]?.interviewScheduledAt).toBeNull();
    expect(h2.updates[0]?.interviewTimezone).toBeNull();
    expect(h2.updates[0]?.interviewFormat).toBeNull();
    expect(h2.updates[0]?.interviewLocation).toBeNull();
    expect(h2.audits[0]?.metadata).toEqual({
      previousStatus: ApplicationStatus.interviewing,
      newStatus: ApplicationStatus.accepted,
      feedbackPresence: false,
    });
  });

  it("refuses non-organizers from evaluating an application", async () => {
    const h = createReviewHarness({ isOrganizer: false });

    const res = await updateApplicationEvaluationService({
      actor: { id: "stranger-1", name: "Bukan Panitia" },
      input: {
        applicationId: APP_ID,
        status: ApplicationStatus.accepted,
      },
      prismaClient: h.prismaClient,
    });

    expect(res.success).toBe(false);
    expect(h.updates).toHaveLength(0);
    expect(h.audits).toHaveLength(0);
  });
});
