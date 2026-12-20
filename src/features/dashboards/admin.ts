import {
  OrganizationLevel,
  Role,
  VerificationStatus,
  type PrismaClient,
} from "@prisma/client";
import { isEventOfficial } from "@/lib/domain/official";
import { prisma as defaultPrisma } from "@/lib/prisma";

export const ADMIN_PENDING_QUEUE_LIMIT = 5;

export interface AdminDashboardCounts {
  students: number;
  organizations: number;
  officialEvents: number;
  nonOfficialEvents: number;
  applications: number;
  totalSkills: number;
  blacklistedSkills: number;
}

export interface PendingOrganizationQueueItem {
  id: string;
  userId: string;
  name: string;
  level: OrganizationLevel;
  description: string | null;
  createdAt: Date;
}

export interface AdminDashboardData {
  counts: AdminDashboardCounts;
  pendingOrganizations: PendingOrganizationQueueItem[];
}

export function partitionEventOfficialCounts(
  events: ReadonlyArray<{
    createdBy: {
      role: Role;
      organizationProfile: {
        verificationStatus: VerificationStatus;
        official: boolean;
      } | null;
    };
  }>
): { officialEvents: number; nonOfficialEvents: number } {
  let officialEvents = 0;
  let nonOfficialEvents = 0;

  for (const ev of events) {
    if (isEventOfficial(ev.createdBy)) {
      officialEvents += 1;
    } else {
      nonOfficialEvents += 1;
    }
  }

  return { officialEvents, nonOfficialEvents };
}

export async function getAdminDashboardData(
  prismaClient?: PrismaClient
): Promise<AdminDashboardData> {
  const db = prismaClient ?? defaultPrisma;

  const [
    students,
    organizations,
    events,
    applications,
    totalSkills,
    blacklistedSkills,
    pendingOrgs,
  ] = await Promise.all([
    db.user.count({ where: { role: Role.student } }),
    db.user.count({ where: { role: Role.organization } }),
    db.event.findMany({
      select: {
        createdBy: {
          select: {
            role: true,
            organizationProfile: {
              select: {
                verificationStatus: true,
                official: true,
              },
            },
          },
        },
      },
    }),
    db.vacancyApplication.count(),
    db.skill.count(),
    db.skill.count({ where: { blacklisted: true } }),
    db.organizationProfile.findMany({
      where: { verificationStatus: VerificationStatus.pending },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: ADMIN_PENDING_QUEUE_LIMIT,
      select: {
        id: true,
        userId: true,
        level: true,
        description: true,
        createdAt: true,
        user: {
          select: { name: true },
        },
      },
    }),
  ]);

  const { officialEvents, nonOfficialEvents } =
    partitionEventOfficialCounts(events);

  return {
    counts: {
      students,
      organizations,
      officialEvents,
      nonOfficialEvents,
      applications,
      totalSkills,
      blacklistedSkills,
    },
    pendingOrganizations: pendingOrgs.map((org) => ({
      id: org.id,
      userId: org.userId,
      name: org.user.name,
      level: org.level,
      description: org.description,
      createdAt: org.createdAt,
    })),
  };
}
