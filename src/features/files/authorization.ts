import { Role, type PrismaClient } from "@prisma/client";
import { prisma as defaultPrisma } from "@/lib/prisma";
import { uuidSchema } from "@/lib/validation";

export const PRIVATE_NO_STORE_CACHE_CONTROL = "private, no-store";

export interface FileAccessActor {
  id: string;
  role: Role;
}

/**
 * Pure authorization rule for application attachments and whole-application ZIP downloads:
 * allowed for the applicant, any organizer (creator/owner/manager) of the owning event, or admin.
 */
export function canAccessApplicationFiles(params: {
  actorId: string;
  actorRole: Role;
  applicantId: string;
  eventOrganizerUserIds: readonly string[];
}): boolean {
  if (params.actorRole === Role.admin) {
    return true;
  }
  if (params.actorId === params.applicantId) {
    return true;
  }
  return params.eventOrganizerUserIds.includes(params.actorId);
}

/**
 * Encodes an original filename into an RFC 5987 Content-Disposition header
 * preserving Unicode/unusual filenames without corrupting headers.
 */
export function buildContentDispositionAttachment(
  originalFilename: string
): string {
  const cleaned = originalFilename.replace(/[\r\n]/g, "").trim() || "dokumen.pdf";
  const asciiFallback =
    cleaned
      .replace(/[^\x20-\x7e]/g, "_")
      .replace(/["\\]/g, "_")
      .trim() || "dokumen.pdf";
  const rfc5987Encoded = encodeURIComponent(cleaned).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${rfc5987Encoded}`;
}

export type AttachmentAuthResult =
  | {
      status: "ok";
      attachment: {
        id: string;
        storageKey: string;
        originalFilename: string;
        mimeType: string;
      };
    }
  | { status: "not_found" }
  | { status: "forbidden" };

export async function authorizeAttachmentAccess(
  attachmentId: string,
  actor: FileAccessActor,
  prismaClient?: PrismaClient
): Promise<AttachmentAuthResult> {
  if (!uuidSchema.safeParse(attachmentId).success) {
    return { status: "not_found" };
  }

  const db = prismaClient ?? defaultPrisma;
  const attachment = await db.documentAttachment.findUnique({
    where: { id: attachmentId },
    select: {
      id: true,
      storageKey: true,
      originalFilename: true,
      mimeType: true,
      application: {
        select: {
          applicantId: true,
          vacancy: {
            select: {
              event: {
                select: {
                  organizers: {
                    select: { userId: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!attachment) {
    return { status: "not_found" };
  }

  const allowed = canAccessApplicationFiles({
    actorId: actor.id,
    actorRole: actor.role,
    applicantId: attachment.application.applicantId,
    eventOrganizerUserIds: attachment.application.vacancy.event.organizers.map(
      (o) => o.userId
    ),
  });

  if (!allowed) {
    return { status: "forbidden" };
  }

  return {
    status: "ok",
    attachment: {
      id: attachment.id,
      storageKey: attachment.storageKey,
      originalFilename: attachment.originalFilename,
      mimeType: attachment.mimeType,
    },
  };
}

export type ApplicationZipAuthResult =
  | {
      status: "ok";
      applicationId: string;
      attachments: Array<{
        id: string;
        storageKey: string;
        originalFilename: string;
      }>;
    }
  | { status: "not_found" }
  | { status: "forbidden" };

export async function authorizeApplicationZipAccess(
  applicationId: string,
  actor: FileAccessActor,
  prismaClient?: PrismaClient
): Promise<ApplicationZipAuthResult> {
  if (!uuidSchema.safeParse(applicationId).success) {
    return { status: "not_found" };
  }

  const db = prismaClient ?? defaultPrisma;
  const application = await db.vacancyApplication.findUnique({
    where: { id: applicationId },
    select: {
      id: true,
      applicantId: true,
      vacancy: {
        select: {
          event: {
            select: {
              organizers: {
                select: { userId: true },
              },
            },
          },
        },
      },
      attachments: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: {
          id: true,
          storageKey: true,
          originalFilename: true,
        },
      },
    },
  });

  if (!application) {
    return { status: "not_found" };
  }

  const allowed = canAccessApplicationFiles({
    actorId: actor.id,
    actorRole: actor.role,
    applicantId: application.applicantId,
    eventOrganizerUserIds: application.vacancy.event.organizers.map(
      (o) => o.userId
    ),
  });

  if (!allowed) {
    return { status: "forbidden" };
  }

  if (application.attachments.length === 0) {
    return { status: "not_found" };
  }

  return {
    status: "ok",
    applicationId: application.id,
    attachments: application.attachments,
  };
}
