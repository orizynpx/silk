import { describe, expect, it, vi } from "vitest";
import {
  OrganizationLevel,
  Role,
  VerificationStatus,
  type PrismaClient,
} from "@prisma/client";
import {
  getOrganizerGateReason,
  isVerifiedOrganizerOrStudent,
  type CurrentUser,
} from "@/lib/auth/dal";
import { registerOrganizationService } from "@/features/organizations/register";
import {
  approveOrganizationTransition,
  computeProfileEditVerificationState,
  rejectOrganizationTransition,
  setOrganizationOfficialTransition,
} from "@/features/organizations/verification";

interface MockOrgProfile {
  id: string;
  userId: string;
  level: OrganizationLevel;
  description: string | null;
  verificationStatus: VerificationStatus;
  verifiedAt: Date | null;
  official: boolean;
}

function createOrgHarness(initialProfile?: MockOrgProfile) {
  const users: Array<{
    id: string;
    authUserId: string;
    username: string;
    email: string | null;
    authEmail: string;
    role: Role;
  }> = [];
  const profiles: MockOrgProfile[] = initialProfile ? [{ ...initialProfile }] : [];
  const audits: Array<Record<string, unknown>> = [];
  const deletedAuthIds: string[] = [];
  let seq = 1;

  const tx = {
    user: {
      findUnique: vi.fn(async ({ where }: { where: { username?: string } }) =>
        users.find((u) => u.username === where.username) ?? null
      ),
      findFirst: vi.fn(
        async ({
          where,
        }: {
          where: { OR?: Array<{ email?: string; authEmail?: string }> };
        }) =>
          users.find((u) =>
            (where.OR ?? []).some(
              (c) => u.email === c.email || u.authEmail === c.authEmail
            )
          ) ?? null
      ),
      create: vi.fn(
        async ({
          data,
        }: {
          data: {
            authUserId: string;
            username: string;
            email: string | null;
            authEmail: string;
            role: Role;
          };
        }) => {
          const row = { id: `user-${seq++}`, ...data };
          users.push(row);
          return row;
        }
      ),
    },
    organizationProfile: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
        profiles.find((p) => p.id === where.id) ?? null
      ),
      create: vi.fn(async ({ data }: { data: Omit<MockOrgProfile, "id"> }) => {
        const row: MockOrgProfile = { id: `org-${seq++}`, ...data };
        profiles.push(row);
        return row;
      }),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<MockOrgProfile>;
        }) => {
          const target = profiles.find((p) => p.id === where.id);
          if (!target) throw new Error("Org not found");
          Object.assign(target, data);
          return { ...target };
        }
      ),
    },
    auditLogEntry: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        audits.push(data);
        return { id: `audit-${seq++}` };
      }),
    },
  };

  const prismaClient = {
    ...tx,
    $transaction: vi.fn(async <T>(fn: (client: typeof tx) => Promise<T>) =>
      fn(tx)
    ),
  } as unknown as PrismaClient;

  return { users, profiles, audits, deletedAuthIds, prismaClient };
}

describe("Organization registration, verification, and official status (US3)", () => {
  it("normalizes username/email, creates pending org, and rejects duplicates", async () => {
    const harness = createOrgHarness();
    const authAdmin = {
      createUser: vi.fn(async () => ({
        data: { user: { id: "auth-org-1" } },
        error: null,
      })),
      deleteUser: vi.fn(async (id: string) => {
        harness.deletedAuthIds.push(id);
        return { error: null };
      }),
    };
    const sessionClient = {
      signInWithPassword: vi.fn(async () => ({ error: null })),
    };

    const res1 = await registerOrganizationService(
      {
        name: "  HMTI ULM  ",
        username: "  HMTI_ULM ",
        email: " HMTI@ULM.AC.ID ",
        password: "Password123",
        confirmPassword: "Password123",
        level: OrganizationLevel.study_program,
        description: "Himpunan Mahasiswa TI",
      },
      { prismaClient: harness.prismaClient, authAdmin, sessionClient }
    );

    expect(res1.success).toBe(true);
    if (res1.success) {
      expect(res1.data.redirectTo).toBe("/organizer");
    }
    expect(harness.users[0]?.username).toBe("hmti_ulm");
    expect(harness.users[0]?.email).toBe("hmti@ulm.ac.id");
    expect(harness.profiles[0]?.verificationStatus).toBe(
      VerificationStatus.pending
    );
    expect(harness.profiles[0]?.official).toBe(false);

    // Duplicate username variant rejected
    const dupUsername = await registerOrganizationService(
      {
        name: "Other Org",
        username: "hmti_ulm",
        email: "other@ulm.ac.id",
        password: "Password123",
        confirmPassword: "Password123",
        level: OrganizationLevel.faculty,
      },
      { prismaClient: harness.prismaClient, authAdmin, sessionClient }
    );
    expect(dupUsername.success).toBe(false);
  });

  it("handles approve, official grant/revoke guards, unified reject, and audit entries", async () => {
    const harness = createOrgHarness({
      id: "org-1",
      userId: "user-org-1",
      level: OrganizationLevel.faculty,
      description: "BEM FT",
      verificationStatus: VerificationStatus.pending,
      verifiedAt: null,
      official: false,
    });
    const actor = { id: "admin-1", name: "Admin SILK" };

    // Refuses granting official while pending
    await expect(
      setOrganizationOfficialTransition(harness.prismaClient, {
        organizationId: "org-1",
        official: true,
        actor,
      })
    ).rejects.toThrow(/terverifikasi/i);

    // Approve -> verified + verifiedAt set + audit
    const approved = await approveOrganizationTransition(harness.prismaClient, {
      organizationId: "org-1",
      actor,
    });
    expect(approved.verificationStatus).toBe(VerificationStatus.verified);
    expect(approved.verifiedAt).not.toBeNull();
    expect(approved.official).toBe(false);

    // Grant official -> true + audit
    const granted = await setOrganizationOfficialTransition(
      harness.prismaClient,
      {
        organizationId: "org-1",
        official: true,
        actor,
      }
    );
    expect(granted.official).toBe(true);

    // Unified reject -> clears verifiedAt & official, retains account
    const rejected = await rejectOrganizationTransition(harness.prismaClient, {
      organizationId: "org-1",
      actor,
    });
    expect(rejected.verificationStatus).toBe(VerificationStatus.rejected);
    expect(rejected.verifiedAt).toBeNull();
    expect(rejected.official).toBe(false);

    expect(harness.audits.map((a) => a.action)).toEqual([
      "organization.approved",
      "organization.official_granted",
      "organization.rejected",
    ]);
  });

  it("enforces profile-edit re-application rules and organizer verification gate", () => {
    const fromRejected = computeProfileEditVerificationState({
      verificationStatus: VerificationStatus.rejected,
      verifiedAt: null,
      official: false,
    });
    expect(fromRejected.verificationStatus).toBe(VerificationStatus.pending);
    expect(fromRejected.official).toBe(false);

    const verifiedAt = new Date("2026-12-01T00:00:00.000Z");
    const fromVerified = computeProfileEditVerificationState({
      verificationStatus: VerificationStatus.verified,
      verifiedAt,
      official: true,
    });
    expect(fromVerified).toEqual({
      verificationStatus: VerificationStatus.verified,
      verifiedAt,
      official: true,
    });

    const pendingOrgUser = {
      role: Role.organization,
      organizationProfile: {
        verificationStatus: VerificationStatus.pending,
      },
    } as unknown as CurrentUser;
    expect(isVerifiedOrganizerOrStudent(pendingOrgUser)).toBe(false);
    expect(getOrganizerGateReason(pendingOrgUser)).toContain("ditinjau admin");

    const studentUser = {
      role: Role.student,
      organizationProfile: null,
    } as unknown as CurrentUser;
    expect(isVerifiedOrganizerOrStudent(studentUser)).toBe(true);
    expect(getOrganizerGateReason(studentUser)).toBeNull();
  });
});
