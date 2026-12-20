import {
  VerificationStatus,
  type Prisma,
  type PrismaClient,
} from "@prisma/client";
import { AppActionError } from "@/lib/action-result";
import {
  AUDIT_ACTIONS,
  AUDIT_TARGET_TYPES,
  writeAuditEntry,
} from "@/lib/domain/audit";

export type VerificationDbClient = PrismaClient | Prisma.TransactionClient;

export interface VerificationActor {
  id: string;
  name: string;
}

export interface OrganizationTransitionResult {
  id: string;
  userId: string;
  verificationStatus: VerificationStatus;
  verifiedAt: Date | null;
  official: boolean;
}

/**
 * Pure state-transition rule for organization profile edits:
 * - rejected -> resets to pending (clears verifiedAt and official) for re-application
 * - verified -> stays verified and preserves official & verifiedAt
 * - pending  -> stays pending
 */
export function computeProfileEditVerificationState(current: {
  verificationStatus: VerificationStatus;
  verifiedAt: Date | null;
  official: boolean;
}): {
  verificationStatus: VerificationStatus;
  verifiedAt: Date | null;
  official: boolean;
} {
  if (current.verificationStatus === VerificationStatus.rejected) {
    return {
      verificationStatus: VerificationStatus.pending,
      verifiedAt: null,
      official: false,
    };
  }
  if (current.verificationStatus === VerificationStatus.verified) {
    return {
      verificationStatus: VerificationStatus.verified,
      verifiedAt: current.verifiedAt,
      official: current.official,
    };
  }
  return {
    verificationStatus: VerificationStatus.pending,
    verifiedAt: null,
    official: false,
  };
}

async function runInTransaction<T>(
  db: VerificationDbClient,
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  if ("$transaction" in db && typeof db.$transaction === "function") {
    return db.$transaction((tx) => fn(tx));
  }
  return fn(db as Prisma.TransactionClient);
}

/**
 * Approves an organization profile (sets verified + verifiedAt) and emits
 * `organization.approved` audit entry in the same transaction.
 * Shared service reused by admin dashboard queue, verifications page, and organizations page.
 */
export async function approveOrganizationTransition(
  db: VerificationDbClient,
  params: {
    organizationId: string;
    actor: VerificationActor;
    now?: Date;
  }
): Promise<OrganizationTransitionResult> {
  const now = params.now ?? new Date();

  return runInTransaction(db, async (tx) => {
    const existing = await tx.organizationProfile.findUnique({
      where: { id: params.organizationId },
      select: {
        id: true,
        userId: true,
        verificationStatus: true,
        verifiedAt: true,
        official: true,
      },
    });

    if (!existing) {
      throw new AppActionError("Organisasi tidak ditemukan.", "NOT_FOUND");
    }

    const preserveOfficial =
      existing.verificationStatus === VerificationStatus.verified
        ? existing.official
        : false;

    const updated = await tx.organizationProfile.update({
      where: { id: existing.id },
      data: {
        verificationStatus: VerificationStatus.verified,
        verifiedAt:
          existing.verificationStatus === VerificationStatus.verified &&
          existing.verifiedAt
            ? existing.verifiedAt
            : now,
        official: preserveOfficial,
      },
      select: {
        id: true,
        userId: true,
        verificationStatus: true,
        verifiedAt: true,
        official: true,
      },
    });

    await writeAuditEntry(tx, {
      actorId: params.actor.id,
      actorName: params.actor.name,
      action: AUDIT_ACTIONS.ORGANIZATION_APPROVED,
      targetType: AUDIT_TARGET_TYPES.ORGANIZATION,
      targetId: updated.id,
      metadata: {
        previousStatus: existing.verificationStatus,
        newStatus: updated.verificationStatus,
        userId: updated.userId,
      },
    });

    return updated;
  });
}

/**
 * Unified reject transition: sets verificationStatus = rejected, clears verifiedAt
 * and official, retains the account (never deletes), and writes `organization.rejected`
 * audit entry in the same transaction.
 */
export async function rejectOrganizationTransition(
  db: VerificationDbClient,
  params: {
    organizationId: string;
    actor: VerificationActor;
  }
): Promise<OrganizationTransitionResult> {
  return runInTransaction(db, async (tx) => {
    const existing = await tx.organizationProfile.findUnique({
      where: { id: params.organizationId },
      select: {
        id: true,
        userId: true,
        verificationStatus: true,
        official: true,
      },
    });

    if (!existing) {
      throw new AppActionError("Organisasi tidak ditemukan.", "NOT_FOUND");
    }

    const updated = await tx.organizationProfile.update({
      where: { id: existing.id },
      data: {
        verificationStatus: VerificationStatus.rejected,
        verifiedAt: null,
        official: false,
      },
      select: {
        id: true,
        userId: true,
        verificationStatus: true,
        verifiedAt: true,
        official: true,
      },
    });

    await writeAuditEntry(tx, {
      actorId: params.actor.id,
      actorName: params.actor.name,
      action: AUDIT_ACTIONS.ORGANIZATION_REJECTED,
      targetType: AUDIT_TARGET_TYPES.ORGANIZATION,
      targetId: updated.id,
      metadata: {
        previousStatus: existing.verificationStatus,
        newStatus: updated.verificationStatus,
        previousOfficial: existing.official,
        userId: updated.userId,
      },
    });

    return updated;
  });
}

/**
 * Grants or revokes official status for a verified organization only, and writes
 * `organization.official_granted` / `organization.official_revoked` in the same transaction.
 */
export async function setOrganizationOfficialTransition(
  db: VerificationDbClient,
  params: {
    organizationId: string;
    official: boolean;
    actor: VerificationActor;
  }
): Promise<OrganizationTransitionResult> {
  return runInTransaction(db, async (tx) => {
    const existing = await tx.organizationProfile.findUnique({
      where: { id: params.organizationId },
      select: {
        id: true,
        userId: true,
        verificationStatus: true,
        official: true,
      },
    });

    if (!existing) {
      throw new AppActionError("Organisasi tidak ditemukan.", "NOT_FOUND");
    }

    if (existing.verificationStatus !== VerificationStatus.verified) {
      throw new AppActionError(
        "Status resmi hanya dapat diubah untuk organisasi yang sudah terverifikasi.",
        "ORG_NOT_VERIFIED"
      );
    }

    const updated = await tx.organizationProfile.update({
      where: { id: existing.id },
      data: {
        official: params.official,
      },
      select: {
        id: true,
        userId: true,
        verificationStatus: true,
        verifiedAt: true,
        official: true,
      },
    });

    await writeAuditEntry(tx, {
      actorId: params.actor.id,
      actorName: params.actor.name,
      action: params.official
        ? AUDIT_ACTIONS.ORGANIZATION_OFFICIAL_GRANTED
        : AUDIT_ACTIONS.ORGANIZATION_OFFICIAL_REVOKED,
      targetType: AUDIT_TARGET_TYPES.ORGANIZATION,
      targetId: updated.id,
      metadata: {
        previousOfficial: existing.official,
        newOfficial: updated.official,
        userId: updated.userId,
      },
    });

    return updated;
  });
}
