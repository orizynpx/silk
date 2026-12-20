import {
  ApplicationStatus,
  EventOrganizerRole,
  Role,
  VacancyStatus,
  VerificationStatus,
  type InterviewFormat,
  type PrismaClient,
} from "@prisma/client";
import { isDateOnOrAfterJakartaToday } from "@/lib/datetime";
import {
  UPCOMING_INTERVIEWS_LIMIT,
  filterAndSortUpcomingInterviews,
} from "@/lib/domain/interview";
import { isEventOfficial } from "@/lib/domain/official";
import { prisma as defaultPrisma } from "@/lib/prisma";

export const ORGANIZER_TOP_LIMIT = 5;

export interface OrganizerFunnel {
  pending: number;
  interviewing: number;
  accepted: number;
  rejected: number;
  needsReview: boolean;
}

export interface OrganizerOwnEventSummary {
  id: string;
  name: string;
  eventDate: Date;
  isPast: boolean;
  official: boolean;
  myRole: EventOrganizerRole;
  vacancyCount: number;
  applicantCount: number;
}

export interface OrganizerUpcomingInterviewItem {
  id: string;
  applicationId: string;
  vacancyId: string;
  division: string;
  eventName: string;
  applicantName: string;
  interviewScheduledAt: Date;
  interviewTimezone: string | null;
  interviewFormat: InterviewFormat | null;
  interviewLocation: string | null;
}

export interface OrganizerCollaboratorItem {
  userId: string;
  name: string;
  role: Role;
  hasAvatar: boolean;
  sharedEventCount: number;
}

export interface OrganizerDashboardData {
  totalEvents: number;
  openVacancies: number;
  totalApplications: number;
  funnel: OrganizerFunnel;
  ownEvents: OrganizerOwnEventSummary[];
  upcomingInterviews: OrganizerUpcomingInterviewItem[];
  collaborators: OrganizerCollaboratorItem[];
}

export function buildOrganizerDashboardData(params: {
  actorId: string;
  events: ReadonlyArray<{
    id: string;
    name: string;
    eventDate: Date;
    createdAt: Date;
    createdBy: {
      role: Role;
      organizationProfile: {
        verificationStatus: VerificationStatus;
        official: boolean;
      } | null;
    };
    organizers: ReadonlyArray<{
      userId: string;
      role: EventOrganizerRole;
      user: {
        id: string;
        name: string;
        role: Role;
        avatarStorageKey: string | null;
      };
    }>;
    vacancies: ReadonlyArray<{
      id: string;
      division: string;
      status: VacancyStatus;
      applications: ReadonlyArray<{
        id: string;
        status: ApplicationStatus;
        interviewScheduledAt: Date | null;
        interviewTimezone: string | null;
        interviewFormat: InterviewFormat | null;
        interviewLocation: string | null;
        applicant: {
          name: string;
        };
      }>;
    }>;
  }>;
  now?: Date;
}): OrganizerDashboardData {
  const now = params.now ?? new Date();

  let openVacancies = 0;
  let totalApplications = 0;
  const funnel: OrganizerFunnel = {
    pending: 0,
    interviewing: 0,
    accepted: 0,
    rejected: 0,
    needsReview: false,
  };

  const allInterviewCandidates: Array<{
    id: string;
    vacancyId: string;
    division: string;
    eventName: string;
    applicantName: string;
    status: ApplicationStatus;
    interviewScheduledAt: Date | null;
    interviewTimezone: string | null;
    interviewFormat: InterviewFormat | null;
    interviewLocation: string | null;
  }> = [];

  const collaboratorMap = new Map<string, OrganizerCollaboratorItem>();

  const sortedEvents = [...params.events].sort((a, b) => {
    const diff = b.createdAt.getTime() - a.createdAt.getTime();
    return diff !== 0 ? diff : a.id.localeCompare(b.id);
  });

  const ownEvents: OrganizerOwnEventSummary[] = [];

  for (const event of sortedEvents) {
    let eventApplicantCount = 0;
    const myOrgRow = event.organizers.find((o) => o.userId === params.actorId);
    const myRole = myOrgRow?.role ?? EventOrganizerRole.manager;

    for (const org of event.organizers) {
      if (org.userId === params.actorId) continue;
      const existing = collaboratorMap.get(org.userId);
      if (existing) {
        existing.sharedEventCount += 1;
      } else {
        collaboratorMap.set(org.userId, {
          userId: org.user.id,
          name: org.user.name,
          role: org.user.role,
          hasAvatar: Boolean(org.user.avatarStorageKey),
          sharedEventCount: 1,
        });
      }
    }

    for (const vacancy of event.vacancies) {
      if (vacancy.status === VacancyStatus.OPEN) {
        openVacancies += 1;
      }
      for (const app of vacancy.applications) {
        totalApplications += 1;
        eventApplicantCount += 1;
        funnel[app.status] += 1;

        allInterviewCandidates.push({
          id: app.id,
          vacancyId: vacancy.id,
          division: vacancy.division,
          eventName: event.name,
          applicantName: app.applicant.name,
          status: app.status,
          interviewScheduledAt: app.interviewScheduledAt,
          interviewTimezone: app.interviewTimezone,
          interviewFormat: app.interviewFormat,
          interviewLocation: app.interviewLocation,
        });
      }
    }

    ownEvents.push({
      id: event.id,
      name: event.name,
      eventDate: event.eventDate,
      isPast: !isDateOnOrAfterJakartaToday(event.eventDate, now),
      official: isEventOfficial(event.createdBy),
      myRole,
      vacancyCount: event.vacancies.length,
      applicantCount: eventApplicantCount,
    });
  }

  funnel.needsReview = funnel.pending > 0;

  const upcomingInterviews = filterAndSortUpcomingInterviews(
    allInterviewCandidates,
    now,
    UPCOMING_INTERVIEWS_LIMIT
  ).map((item) => ({
    id: item.id,
    applicationId: item.id,
    vacancyId: item.vacancyId,
    division: item.division,
    eventName: item.eventName,
    applicantName: item.applicantName,
    interviewScheduledAt: item.interviewScheduledAt,
    interviewTimezone: item.interviewTimezone,
    interviewFormat: item.interviewFormat,
    interviewLocation: item.interviewLocation,
  }));

  const collaborators = Array.from(collaboratorMap.values())
    .sort((a, b) => {
      const countDiff = b.sharedEventCount - a.sharedEventCount;
      if (countDiff !== 0) return countDiff;
      return a.name.localeCompare(b.name, "id-ID");
    })
    .slice(0, ORGANIZER_TOP_LIMIT);

  return {
    totalEvents: ownEvents.length,
    openVacancies,
    totalApplications,
    funnel,
    ownEvents,
    upcomingInterviews,
    collaborators,
  };
}

export async function getOrganizerDashboardData(
  actorId: string,
  prismaClient?: PrismaClient
): Promise<OrganizerDashboardData> {
  const db = prismaClient ?? defaultPrisma;

  const events = await db.event.findMany({
    where: {
      organizers: {
        some: { userId: actorId },
      },
    },
    select: {
      id: true,
      name: true,
      eventDate: true,
      createdAt: true,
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
      organizers: {
        select: {
          userId: true,
          role: true,
          user: {
            select: {
              id: true,
              name: true,
              role: true,
              avatarStorageKey: true,
            },
          },
        },
      },
      vacancies: {
        select: {
          id: true,
          division: true,
          status: true,
          applications: {
            select: {
              id: true,
              status: true,
              interviewScheduledAt: true,
              interviewTimezone: true,
              interviewFormat: true,
              interviewLocation: true,
              applicant: {
                select: { name: true },
              },
            },
          },
        },
      },
    },
  });

  return buildOrganizerDashboardData({
    actorId,
    events,
  });
}
