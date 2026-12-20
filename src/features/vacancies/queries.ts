import {
  EventOrganizerRole,
  Role,
  VacancyStatus,
  VerificationStatus,
  type PrismaClient,
} from "@prisma/client";
import { isEventOfficial } from "@/lib/domain/official";
import {
  buildPaginationMeta,
  type PaginationMeta,
  type SearchParamRecord,
} from "@/lib/domain/pagination";
import {
  compareExploreVacancies,
  computeSkillMatch,
  pickDisplayOrganizer,
} from "@/lib/domain/recommendation";
import { prisma as defaultPrisma } from "@/lib/prisma";

export interface ExploreVacancyCardDto {
  id: string;
  eventId: string;
  eventName: string;
  eventDate: Date;
  division: string;
  description: string;
  status: VacancyStatus;
  createdAt: Date;
  official: boolean;
  organizerName: string;
  requiredSkills: Array<{
    id: string;
    name: string;
    owned: boolean;
  }>;
  matchedCount: number;
  requiredCount: number;
  recommended: boolean;
}

export interface RawExploreVacancy {
  id: string;
  eventId: string;
  division: string;
  description: string;
  status: VacancyStatus;
  createdAt: Date;
  event: {
    id: string;
    name: string;
    eventDate: Date;
    createdBy: {
      role: Role;
      name: string;
      organizationProfile: {
        verificationStatus: VerificationStatus;
        official: boolean;
      } | null;
    };
    organizers: Array<{
      id: string;
      role: EventOrganizerRole;
      createdAt: Date;
      user: { name: string };
    }>;
  };
  vacancySkills: Array<{
    skill: {
      id: string;
      name: string;
      blacklisted: boolean;
    };
  }>;
}

/**
 * Pure filtering, skill-matching, official derivation, deterministic sorting,
 * and pagination helper for Explore vacancies.
 */
export function filterAndRankExploreVacancies(
  rawVacancies: readonly RawExploreVacancy[],
  options: {
    viewerSkillIds: ReadonlySet<string>;
    query?: string;
    requiredFilterSkillIds?: readonly string[];
    officialOnly?: boolean;
    requestedPage: number;
    searchParams?: SearchParamRecord;
  }
): { items: ExploreVacancyCardDto[]; meta: PaginationMeta } {
  const normalizedQuery = options.query?.trim().toLowerCase() ?? "";
  const filterSkills = Array.from(
    new Set((options.requiredFilterSkillIds ?? []).filter((s) => s.length > 0))
  );

  const matchedCards: ExploreVacancyCardDto[] = [];

  for (const vacancy of rawVacancies) {
    if (vacancy.status !== VacancyStatus.OPEN) {
      continue;
    }

    if (normalizedQuery) {
      const divMatches = vacancy.division
        .toLowerCase()
        .includes(normalizedQuery);
      const eventMatches = vacancy.event.name
        .toLowerCase()
        .includes(normalizedQuery);
      if (!divMatches && !eventMatches) {
        continue;
      }
    }

    const activeSkills = vacancy.vacancySkills
      .map((vs) => vs.skill)
      .filter((skill) => !skill.blacklisted);

    if (filterSkills.length > 0) {
      const skillIdSet = new Set(activeSkills.map((s) => s.id));
      const hasAllSelectedSkills = filterSkills.every((reqId) =>
        skillIdSet.has(reqId)
      );
      if (!hasAllSelectedSkills) {
        continue;
      }
    }

    const official = isEventOfficial(vacancy.event.createdBy);
    if (options.officialOnly && !official) {
      continue;
    }

    const match = computeSkillMatch(
      options.viewerSkillIds,
      activeSkills.map((s) => s.id)
    );

    const displayOrganizer = pickDisplayOrganizer(
      vacancy.event.organizers.map((o) => ({
        id: o.id,
        role: o.role,
        createdAt: o.createdAt,
        name: o.user.name,
      }))
    );

    matchedCards.push({
      id: vacancy.id,
      eventId: vacancy.event.id,
      eventName: vacancy.event.name,
      eventDate: vacancy.event.eventDate,
      division: vacancy.division,
      description: vacancy.description,
      status: vacancy.status,
      createdAt: vacancy.createdAt,
      official,
      organizerName: displayOrganizer?.name ?? vacancy.event.createdBy.name,
      requiredSkills: activeSkills.map((skill) => ({
        id: skill.id,
        name: skill.name,
        owned: options.viewerSkillIds.has(skill.id),
      })),
      matchedCount: match.matchedCount,
      requiredCount: match.requiredCount,
      recommended: match.recommended,
    });
  }

  matchedCards.sort(compareExploreVacancies);

  const meta = buildPaginationMeta({
    requestedPage: options.requestedPage,
    totalItems: matchedCards.length,
    searchParams: options.searchParams,
  });

  return {
    items: matchedCards.slice(meta.skip, meta.skip + meta.take),
    meta,
  };
}

export async function getExploreVacancies(params: {
  viewerId: string;
  query?: string;
  skillIds?: string[];
  officialOnly?: boolean;
  requestedPage: number;
  searchParams?: SearchParamRecord;
  prismaClient?: PrismaClient;
}): Promise<{
  items: ExploreVacancyCardDto[];
  meta: PaginationMeta;
  availableSkills: Array<{ id: string; name: string }>;
}> {
  const db = params.prismaClient ?? defaultPrisma;

  const [viewerSkills, rawVacancies, availableSkills] = await Promise.all([
    db.userSkill.findMany({
      where: {
        userId: params.viewerId,
        skill: { blacklisted: false },
      },
      select: { skillId: true },
    }),
    db.vacancy.findMany({
      where: { status: VacancyStatus.OPEN },
      select: {
        id: true,
        eventId: true,
        division: true,
        description: true,
        status: true,
        createdAt: true,
        event: {
          select: {
            id: true,
            name: true,
            eventDate: true,
            createdBy: {
              select: {
                role: true,
                name: true,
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
                id: true,
                role: true,
                createdAt: true,
                user: { select: { name: true } },
              },
            },
          },
        },
        vacancySkills: {
          select: {
            skill: {
              select: {
                id: true,
                name: true,
                blacklisted: true,
              },
            },
          },
        },
      },
    }),
    db.skill.findMany({
      where: {
        blacklisted: false,
        vacancySkills: {
          some: {
            vacancy: { status: VacancyStatus.OPEN },
          },
        },
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const viewerSkillIds = new Set(viewerSkills.map((us) => us.skillId));

  const ranked = filterAndRankExploreVacancies(rawVacancies, {
    viewerSkillIds,
    query: params.query,
    requiredFilterSkillIds: params.skillIds,
    officialOnly: params.officialOnly,
    requestedPage: params.requestedPage,
    searchParams: params.searchParams,
  });

  return {
    ...ranked,
    availableSkills,
  };
}

export async function getStudentVacancyDetail(
  vacancyId: string,
  viewerId: string,
  prismaClient?: PrismaClient
) {
  const db = prismaClient ?? defaultPrisma;

  const [vacancy, viewerSkills, existingApplication] = await Promise.all([
    db.vacancy.findUnique({
      where: { id: vacancyId },
      select: {
        id: true,
        division: true,
        description: true,
        status: true,
        createdAt: true,
        event: {
          select: {
            id: true,
            name: true,
            description: true,
            eventDate: true,
            createdBy: {
              select: {
                role: true,
                name: true,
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
                id: true,
                userId: true,
                role: true,
                createdAt: true,
                user: { select: { name: true } },
              },
            },
          },
        },
        vacancySkills: {
          where: { skill: { blacklisted: false } },
          select: {
            skill: {
              select: { id: true, name: true },
            },
          },
        },
      },
    }),
    db.userSkill.findMany({
      where: {
        userId: viewerId,
        skill: { blacklisted: false },
      },
      select: { skillId: true },
    }),
    db.vacancyApplication.findUnique({
      where: {
        vacancyId_applicantId: {
          vacancyId,
          applicantId: viewerId,
        },
      },
      select: {
        id: true,
        status: true,
        interviewScheduledAt: true,
        interviewTimezone: true,
        interviewFormat: true,
        interviewLocation: true,
        feedback: true,
        createdAt: true,
        attachments: {
          select: {
            id: true,
            originalFilename: true,
            sizeBytes: true,
          },
        },
      },
    }),
  ]);

  if (!vacancy) return null;

  const viewerSkillIds = new Set(viewerSkills.map((s) => s.skillId));
  const official = isEventOfficial(vacancy.event.createdBy);
  const displayOrganizer = pickDisplayOrganizer(
    vacancy.event.organizers.map((o) => ({
      id: o.id,
      role: o.role,
      createdAt: o.createdAt,
      name: o.user.name,
    }))
  );
  const isViewerOrganizer = vacancy.event.organizers.some(
    (o) => o.userId === viewerId
  );

  const requiredSkills = vacancy.vacancySkills.map(({ skill }) => ({
    id: skill.id,
    name: skill.name,
    owned: viewerSkillIds.has(skill.id),
  }));

  const match = computeSkillMatch(
    viewerSkillIds,
    requiredSkills.map((s) => s.id)
  );

  return {
    id: vacancy.id,
    division: vacancy.division,
    description: vacancy.description,
    status: vacancy.status,
    event: {
      id: vacancy.event.id,
      name: vacancy.event.name,
      description: vacancy.event.description,
      eventDate: vacancy.event.eventDate,
      official,
      organizerName: displayOrganizer?.name ?? vacancy.event.createdBy.name,
    },
    requiredSkills,
    matchedCount: match.matchedCount,
    requiredCount: match.requiredCount,
    recommended: match.recommended,
    isViewerOrganizer,
    existingApplication,
  };
}
