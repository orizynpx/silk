import {
  ApplicationStatus,
  Role,
  VacancyStatus,
  VerificationStatus,
  type InterviewFormat,
  type PrismaClient,
} from "@prisma/client";
import {
  UPCOMING_INTERVIEWS_LIMIT,
  filterAndSortUpcomingInterviews,
} from "@/lib/domain/interview";
import { isEventOfficial } from "@/lib/domain/official";
import {
  compareDashboardRecommendations,
  computeSkillMatch,
} from "@/lib/domain/recommendation";
import { prisma as defaultPrisma } from "@/lib/prisma";

export const DASHBOARD_LIST_LIMIT = 5;

export interface StudentDashboardCounts {
  total: number;
  pending: number;
  interviewing: number;
  accepted: number;
  rejected: number;
}

export interface StudentDashboardApplicationItem {
  id: string;
  vacancyId: string;
  division: string;
  eventName: string;
  status: ApplicationStatus;
  createdAt: Date;
}

export interface StudentDashboardRecommendationItem {
  id: string;
  division: string;
  eventName: string;
  eventDate: Date;
  official: boolean;
  matchedCount: number;
  requiredCount: number;
  createdAt: Date;
}

export interface StudentDashboardInterviewItem {
  id: string;
  vacancyId: string;
  division: string;
  eventName: string;
  interviewScheduledAt: Date;
  interviewTimezone: string | null;
  interviewFormat: InterviewFormat | null;
  interviewLocation: string | null;
}

export interface StudentDashboardRejectionNote {
  id: string;
  vacancyId: string;
  division: string;
  eventName: string;
  feedback: string;
  updatedAt: Date;
}

export interface StudentDashboardData {
  counts: StudentDashboardCounts;
  hasSkills: boolean;
  latestApplications: StudentDashboardApplicationItem[];
  recommendations: StudentDashboardRecommendationItem[];
  upcomingInterviews: StudentDashboardInterviewItem[];
  rejectionNotes: StudentDashboardRejectionNote[];
}

export function buildStudentDashboardData(params: {
  viewerSkillIds: ReadonlySet<string>;
  applications: ReadonlyArray<{
    id: string;
    vacancyId: string;
    status: ApplicationStatus;
    interviewScheduledAt: Date | null;
    interviewTimezone: string | null;
    interviewFormat: InterviewFormat | null;
    interviewLocation: string | null;
    feedback: string | null;
    createdAt: Date;
    updatedAt: Date;
    vacancy: {
      division: string;
      event: { name: string };
    };
  }>;
  openVacancies: ReadonlyArray<{
    id: string;
    division: string;
    status: VacancyStatus;
    createdAt: Date;
    event: {
      name: string;
      eventDate: Date;
      createdBy: {
        role: Role;
        organizationProfile: {
          verificationStatus: VerificationStatus;
          official: boolean;
        } | null;
      };
    };
    vacancySkills: Array<{
      skill: { id: string; blacklisted: boolean };
    }>;
  }>;
  now?: Date;
}): StudentDashboardData {
  const now = params.now ?? new Date();
  const counts: StudentDashboardCounts = {
    total: params.applications.length,
    pending: 0,
    interviewing: 0,
    accepted: 0,
    rejected: 0,
  };

  const appliedVacancyIds = new Set<string>();
  for (const app of params.applications) {
    appliedVacancyIds.add(app.vacancyId);
    counts[app.status] += 1;
  }

  const latestApplications = [...params.applications]
    .sort((a, b) => {
      const diff = b.createdAt.getTime() - a.createdAt.getTime();
      return diff !== 0 ? diff : a.id.localeCompare(b.id);
    })
    .slice(0, DASHBOARD_LIST_LIMIT)
    .map((app) => ({
      id: app.id,
      vacancyId: app.vacancyId,
      division: app.vacancy.division,
      eventName: app.vacancy.event.name,
      status: app.status,
      createdAt: app.createdAt,
    }));

  const hasSkills = params.viewerSkillIds.size > 0;
  const recommendationCandidates: StudentDashboardRecommendationItem[] = [];

  if (hasSkills) {
    for (const vacancy of params.openVacancies) {
      if (vacancy.status !== VacancyStatus.OPEN) continue;
      if (appliedVacancyIds.has(vacancy.id)) continue;

      const requiredSkillIds = vacancy.vacancySkills
        .filter((vs) => !vs.skill.blacklisted)
        .map((vs) => vs.skill.id);

      const match = computeSkillMatch(params.viewerSkillIds, requiredSkillIds);
      if (match.matchedCount < 1) continue;

      recommendationCandidates.push({
        id: vacancy.id,
        division: vacancy.division,
        eventName: vacancy.event.name,
        eventDate: vacancy.event.eventDate,
        official: isEventOfficial(vacancy.event.createdBy),
        matchedCount: match.matchedCount,
        requiredCount: match.requiredCount,
        createdAt: vacancy.createdAt,
      });
    }
  }

  const recommendations = recommendationCandidates
    .sort(compareDashboardRecommendations)
    .slice(0, DASHBOARD_LIST_LIMIT);

  const upcomingInterviews = filterAndSortUpcomingInterviews(
    params.applications,
    now,
    UPCOMING_INTERVIEWS_LIMIT
  ).map((app) => ({
    id: app.id,
    vacancyId: app.vacancyId,
    division: app.vacancy.division,
    eventName: app.vacancy.event.name,
    interviewScheduledAt: app.interviewScheduledAt,
    interviewTimezone: app.interviewTimezone,
    interviewFormat: app.interviewFormat,
    interviewLocation: app.interviewLocation,
  }));

  const rejectionNotes = [...params.applications]
    .filter(
      (app): app is typeof app & { feedback: string } =>
        app.status === ApplicationStatus.rejected &&
        typeof app.feedback === "string" &&
        app.feedback.trim().length > 0
    )
    .sort((a, b) => {
      const diff = b.updatedAt.getTime() - a.updatedAt.getTime();
      return diff !== 0 ? diff : a.id.localeCompare(b.id);
    })
    .slice(0, DASHBOARD_LIST_LIMIT)
    .map((app) => ({
      id: app.id,
      vacancyId: app.vacancyId,
      division: app.vacancy.division,
      eventName: app.vacancy.event.name,
      feedback: app.feedback.trim(),
      updatedAt: app.updatedAt,
    }));

  return {
    counts,
    hasSkills,
    latestApplications,
    recommendations,
    upcomingInterviews,
    rejectionNotes,
  };
}

export async function getStudentDashboardData(
  studentId: string,
  prismaClient?: PrismaClient
): Promise<StudentDashboardData> {
  const db = prismaClient ?? defaultPrisma;

  const [viewerSkills, applications, openVacancies] = await Promise.all([
    db.userSkill.findMany({
      where: {
        userId: studentId,
        skill: { blacklisted: false },
      },
      select: { skillId: true },
    }),
    db.vacancyApplication.findMany({
      where: { applicantId: studentId },
      select: {
        id: true,
        vacancyId: true,
        status: true,
        interviewScheduledAt: true,
        interviewTimezone: true,
        interviewFormat: true,
        interviewLocation: true,
        feedback: true,
        createdAt: true,
        updatedAt: true,
        vacancy: {
          select: {
            division: true,
            event: {
              select: { name: true },
            },
          },
        },
      },
    }),
    db.vacancy.findMany({
      where: { status: VacancyStatus.OPEN },
      select: {
        id: true,
        division: true,
        status: true,
        createdAt: true,
        event: {
          select: {
            name: true,
            eventDate: true,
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
        },
        vacancySkills: {
          select: {
            skill: {
              select: { id: true, blacklisted: true },
            },
          },
        },
      },
    }),
  ]);

  return buildStudentDashboardData({
    viewerSkillIds: new Set(viewerSkills.map((s) => s.skillId)),
    applications,
    openVacancies,
  });
}
