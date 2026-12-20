import { describe, expect, it, vi } from "vitest";
import { VerificationStatus, type PrismaClient } from "@prisma/client";
import {
  approveOrganizationTransition,
  rejectOrganizationTransition,
  setOrganizationOfficialTransition,
} from "@/features/organizations/verification";

describe("Admin organization verification & official controls (US15)", () => {
  it("enforces verified-only official toggle and unified reject clearing official + verifiedAt", async () => {
    const state = {
      id: "org-1",
      userId: "user-org-1",
      verificationStatus: VerificationStatus.pending as VerificationStatus,
      verifiedAt: null as Date | null,
      official: false,
    };
    const audits: string[] = [];

    const tx = {
      organizationProfile: {
        findUnique: vi.fn(async () => ({ ...state })),
        update: vi.fn(
          async ({ data }: { data: Partial<typeof state> }) => {
            Object.assign(state, data);
            return { ...state };
          }
        ),
      },
      auditLogEntry: {
        create: vi.fn(async ({ data }: { data: { action: string } }) => {
          audits.push(data.action);
          return { id: "audit-1" };
        }),
      },
    };

    const db = {
      ...tx,
      $transaction: vi.fn(async <T>(fn: (c: typeof tx) => Promise<T>) => fn(tx)),
    } as unknown as PrismaClient;

    const actor = { id: "admin-1", name: "Admin SILK" };

    // Pending cannot become official
    await expect(
      setOrganizationOfficialTransition(db, {
        organizationId: "org-1",
        official: true,
        actor,
      })
    ).rejects.toThrow(/terverifikasi/i);

    await approveOrganizationTransition(db, { organizationId: "org-1", actor });
    expect(state.verificationStatus).toBe(VerificationStatus.verified);

    await setOrganizationOfficialTransition(db, {
      organizationId: "org-1",
      official: true,
      actor,
    });
    expect(state.official).toBe(true);

    await setOrganizationOfficialTransition(db, {
      organizationId: "org-1",
      official: false,
      actor,
    });
    expect(state.official).toBe(false);

    await setOrganizationOfficialTransition(db, {
      organizationId: "org-1",
      official: true,
      actor,
    });
    await rejectOrganizationTransition(db, { organizationId: "org-1", actor });
    expect(state.verificationStatus).toBe(VerificationStatus.rejected);
    expect(state.verifiedAt).toBeNull();
    expect(state.official).toBe(false);

    expect(audits).toEqual([
      "organization.approved",
      "organization.official_granted",
      "organization.official_revoked",
      "organization.official_granted",
      "organization.rejected",
    ]);
  });
});
