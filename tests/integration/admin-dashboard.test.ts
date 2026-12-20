import { describe, expect, it, vi } from "vitest";
import {
  OrganizationLevel,
  Role,
  VerificationStatus,
  type PrismaClient,
} from "@prisma/client";
import {
  ADMIN_PENDING_QUEUE_LIMIT,
  getAdminDashboardData,
  partitionEventOfficialCounts,
} from "@/features/dashboards/admin";

describe("Admin dashboard counts and oldest-5 pending queue (US14)", () => {
  it("partitions official vs non-official events using derived creator status", () => {
    const counts = partitionEventOfficialCounts([
      {
        createdBy: {
          role: Role.organization,
          organizationProfile: {
            verificationStatus: VerificationStatus.verified,
            official: true,
          },
        },
      },
      {
        createdBy: {
          role: Role.organization,
          organizationProfile: {
            verificationStatus: VerificationStatus.verified,
            official: false,
          },
        },
      },
      {
        createdBy: {
          role: Role.student,
          organizationProfile: null,
        },
      },
    ]);

    expect(counts).toEqual({ officialEvents: 1, nonOfficialEvents: 2 });
  });

  it("queries oldest 5 pending organizations oldest-first and aggregates platform counts", async () => {
    const findManyMock = vi.fn(async () => [
      {
        id: "org-oldest",
        userId: "u-1",
        level: OrganizationLevel.faculty,
        description: "Desc 1",
        createdAt: new Date("2026-12-01T00:00:00.000Z"),
        user: { name: "BEM FT" },
      },
    ]);

    const prismaClient = {
      user: {
        count: vi.fn(async ({ where }: { where: { role: Role } }) =>
          where.role === Role.student ? 120 : 14
        ),
      },
      event: {
        findMany: vi.fn(async () => [
          {
            createdBy: {
              role: Role.organization,
              organizationProfile: {
                verificationStatus: VerificationStatus.verified,
                official: true,
              },
            },
          },
        ]),
      },
      vacancyApplication: {
        count: vi.fn(async () => 45),
      },
      skill: {
        count: vi.fn(async (arg?: { where?: { blacklisted?: boolean } }) =>
          arg?.where?.blacklisted ? 2 : 30
        ),
      },
      organizationProfile: {
        findMany: findManyMock,
      },
    } as unknown as PrismaClient;

    const data = await getAdminDashboardData(prismaClient);

    expect(data.counts).toEqual({
      students: 120,
      organizations: 14,
      officialEvents: 1,
      nonOfficialEvents: 0,
      applications: 45,
      totalSkills: 30,
      blacklistedSkills: 2,
    });
    expect(findManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: ADMIN_PENDING_QUEUE_LIMIT,
      })
    );
    expect(data.pendingOrganizations[0]?.name).toBe("BEM FT");
  });
});
