import {
  ApplicationStatus,
  Prisma,
  VacancyStatus,
  type PrismaClient,
} from "@prisma/client";
import {
  fail,
  mapActionError,
  ok,
  type ActionResult,
} from "@/lib/action-result";
import { isDateOnOrAfterJakartaToday } from "@/lib/datetime";
import {
  AUDIT_ACTIONS,
  AUDIT_TARGET_TYPES,
  writeAuditEntry,
} from "@/lib/domain/audit";
import { validateAndNormalizeInterviewFields } from "@/lib/domain/interview";
import { prisma as defaultPrisma } from "@/lib/prisma";
import {
  STORAGE_BUCKETS,
  downloadStorageObject,
  removeStorageObjectsBestEffort,
  validatePdfBytes,
} from "@/lib/storage";
import {
  submitApplicationSchema,
  updateApplicationEvaluationSchema,
  type SubmitApplicationInput,
  type UpdateApplicationEvaluationFormValues,
} from "@/features/applications/schemas";

export interface SubmitApplicationDeps {
  prismaClient?: PrismaClient;
  downloadObject?: (storageKey: string) => Promise<Uint8Array | null>;
  cleanupObjects?: (storageKeys: readonly string[]) => Promise<void>;
  now?: Date;
}

export async function submitApplicationService(params: {
  applicantId: string;
  input: SubmitApplicationInput;
  deps?: SubmitApplicationDeps;
}): Promise<ActionResult<{ applicationId: string }>> {
  const db = params.deps?.prismaClient ?? defaultPrisma;
  const download =
    params.deps?.downloadObject ??
    ((key: string) =>
      downloadStorageObject(STORAGE_BUCKETS.APPLICATION_ATTACHMENTS, key));
  const cleanup =
    params.deps?.cleanupObjects ??
    ((keys: readonly string[]) =>
      removeStorageObjectsBestEffort(
        STORAGE_BUCKETS.APPLICATION_ATTACHMENTS,
        keys
      ));

  const parsed = submitApplicationSchema.safeParse(params.input);
  if (!parsed.success) {
    return fail(
      parsed.error.issues[0]?.message ?? "Data lamaran tidak valid."
    );
  }

  const { vacancyId, attachments } = parsed.data;
  const allStagedKeys = attachments.map((a) => a.storageKey);
  const expectedPrefix = `${STORAGE_BUCKETS.APPLICATION_ATTACHMENTS}/${params.applicantId}/`;

  const failAndCleanup = async (message: string) => {
    await cleanup(allStagedKeys);
    return fail(message);
  };

  for (const att of attachments) {
    if (!att.storageKey.startsWith(expectedPrefix)) {
      return failAndCleanup("Kunci file lampiran tidak valid.");
    }
  }

  try {
    const vacancy = await db.vacancy.findUnique({
      where: { id: vacancyId },
      select: {
        id: true,
        status: true,
        event: {
          select: {
            eventDate: true,
            organizers: {
              select: { userId: true },
            },
          },
        },
      },
    });

    if (!vacancy) {
      return failAndCleanup("Lowongan tidak ditemukan.");
    }

    if (vacancy.status !== VacancyStatus.OPEN) {
      return failAndCleanup("Pendaftaran untuk lowongan ini sudah ditutup.");
    }

    if (!isDateOnOrAfterJakartaToday(vacancy.event.eventDate, params.deps?.now)) {
      return failAndCleanup(
        "Tanggal kegiatan telah berlalu; pendaftaran tidak lagi tersedia."
      );
    }

    const isOrganizer = vacancy.event.organizers.some(
      (o) => o.userId === params.applicantId
    );
    if (isOrganizer) {
      return failAndCleanup(
        "Kamu adalah penyelenggara kegiatan ini dan tidak dapat melamar lowongan ini."
      );
    }

    // Server-side verification of every staged object (existence, size <=10 MB, %PDF- magic bytes)
    const verifiedAttachments: Array<{
      storageKey: string;
      originalFilename: string;
      mimeType: string;
      sizeBytes: number;
    }> = [];

    for (const att of attachments) {
      const bytes = await download(att.storageKey);
      if (!bytes) {
        return failAndCleanup(
          `File "${att.originalFilename}" tidak ditemukan di penyimpanan. Silakan unggah ulang.`
        );
      }

      const byteCheck = validatePdfBytes(bytes);
      if (!byteCheck.valid) {
        return failAndCleanup(
          `${att.originalFilename}: ${byteCheck.error}`
        );
      }

      verifiedAttachments.push({
        storageKey: att.storageKey,
        originalFilename: att.originalFilename,
        mimeType: byteCheck.mimeType,
        sizeBytes: byteCheck.sizeBytes,
      });
    }

    const created = await db.$transaction(async (tx) => {
      const app = await tx.vacancyApplication.create({
        data: {
          vacancyId,
          applicantId: params.applicantId,
          status: ApplicationStatus.pending,
          attachments: {
            create: verifiedAttachments,
          },
        },
        select: { id: true },
      });

      return app;
    });

    return ok({ applicationId: created.id });
  } catch (error) {
    await cleanup(allStagedKeys);
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return fail("Kamu sudah melamar lowongan ini.");
    }
    return fail(mapActionError(error, "Gagal mengirim lamaran."));
  }
}

export interface UpdateEvaluationActor {
  id: string;
  name: string;
}

export async function updateApplicationEvaluationService(params: {
  actor: UpdateEvaluationActor;
  input: UpdateApplicationEvaluationFormValues;
  prismaClient?: PrismaClient;
}): Promise<ActionResult<null>> {
  const db = params.prismaClient ?? defaultPrisma;

  const parsed = updateApplicationEvaluationSchema.safeParse(params.input);
  if (!parsed.success) {
    return fail(
      parsed.error.issues[0]?.message ?? "Data evaluasi lamaran tidak valid."
    );
  }

  const interviewResult = validateAndNormalizeInterviewFields({
    status: parsed.data.status,
    interviewScheduledAt: parsed.data.interviewScheduledAt,
    interviewTimezone: parsed.data.interviewTimezone,
    interviewFormat: parsed.data.interviewFormat || null,
    interviewLocation: parsed.data.interviewLocation,
  });

  if (!interviewResult.ok) {
    return fail(interviewResult.error);
  }

  const normalizedFeedback = parsed.data.feedback?.trim() || null;

  try {
    const existing = await db.vacancyApplication.findUnique({
      where: { id: parsed.data.applicationId },
      select: {
        id: true,
        status: true,
        vacancy: {
          select: {
            id: true,
            event: {
              select: {
                organizers: {
                  where: { userId: params.actor.id },
                  select: { id: true },
                  take: 1,
                },
              },
            },
          },
        },
      },
    });

    if (!existing) {
      return fail("Lamaran tidak ditemukan.");
    }

    if (existing.vacancy.event.organizers.length === 0) {
      return fail(
        "Akses ditolak. Hanya penyelenggara kegiatan terkait yang dapat mengevaluasi lamaran."
      );
    }

    await db.$transaction(async (tx) => {
      await tx.vacancyApplication.update({
        where: { id: existing.id },
        data: {
          status: parsed.data.status,
          feedback: normalizedFeedback,
          interviewScheduledAt: interviewResult.data.interviewScheduledAt,
          interviewTimezone: interviewResult.data.interviewTimezone,
          interviewFormat: interviewResult.data.interviewFormat,
          interviewLocation: interviewResult.data.interviewLocation,
        },
      });

      await writeAuditEntry(tx, {
        actorId: params.actor.id,
        actorName: params.actor.name,
        action: AUDIT_ACTIONS.APPLICATION_UPDATED,
        targetType: AUDIT_TARGET_TYPES.APPLICATION,
        targetId: existing.id,
        metadata: {
          previousStatus: existing.status,
          newStatus: parsed.data.status,
          feedbackPresence: normalizedFeedback !== null,
        },
      });
    });

    return ok(null);
  } catch (error) {
    return fail(mapActionError(error, "Gagal menyimpan evaluasi lamaran."));
  }
}
