import type { PrismaClient } from "@prisma/client";
import {
  buildPaginationMeta,
  type PaginationMeta,
  type SearchParamRecord,
} from "@/lib/domain/pagination";
import { prisma as defaultPrisma } from "@/lib/prisma";

export type AdminSkillFilter = "all" | "active" | "blacklisted";
export type AdminSkillSort = "name" | "students" | "vacancies" | "updated";

export interface AdminSkillListItem {
  id: string;
  name: string;
  normalizedName: string;
  blacklisted: boolean;
  seeded: boolean;
  studentUsageCount: number;
  vacancyUsageCount: number;
  updatedAt: Date;
}

export function filterAndSortAdminSkills(
  skills: readonly AdminSkillListItem[],
  options: {
    query?: string;
    filter?: AdminSkillFilter;
    sort?: AdminSkillSort;
    requestedPage: number;
    searchParams?: SearchParamRecord;
  }
): { items: AdminSkillListItem[]; meta: PaginationMeta } {
  const normalizedQuery = options.query?.trim().toLowerCase() ?? "";
  const filter = options.filter ?? "all";
  const sort = options.sort ?? "updated";

  const filtered = skills.filter((skill) => {
    if (filter === "active" && skill.blacklisted) return false;
    if (filter === "blacklisted" && !skill.blacklisted) return false;
    if (normalizedQuery && !skill.normalizedName.includes(normalizedQuery)) {
      return false;
    }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    switch (sort) {
      case "name":
        return a.name.localeCompare(b.name, "id-ID") || a.id.localeCompare(b.id);
      case "students":
        return (
          b.studentUsageCount - a.studentUsageCount ||
          a.name.localeCompare(b.name, "id-ID")
        );
      case "vacancies":
        return (
          b.vacancyUsageCount - a.vacancyUsageCount ||
          a.name.localeCompare(b.name, "id-ID")
        );
      case "updated":
      default:
        return (
          b.updatedAt.getTime() - a.updatedAt.getTime() ||
          a.id.localeCompare(b.id)
        );
    }
  });

  const meta = buildPaginationMeta({
    requestedPage: options.requestedPage,
    totalItems: sorted.length,
    searchParams: options.searchParams,
  });

  return {
    items: sorted.slice(meta.skip, meta.skip + meta.take),
    meta,
  };
}

export async function getAdminSkills(params: {
  query?: string;
  filter?: AdminSkillFilter;
  sort?: AdminSkillSort;
  requestedPage: number;
  searchParams?: SearchParamRecord;
  prismaClient?: PrismaClient;
}): Promise<{ items: AdminSkillListItem[]; meta: PaginationMeta }> {
  const db = params.prismaClient ?? defaultPrisma;

  const raw = await db.skill.findMany({
    select: {
      id: true,
      name: true,
      normalizedName: true,
      blacklisted: true,
      seeded: true,
      updatedAt: true,
      _count: {
        select: {
          userSkills: true,
          vacancySkills: true,
        },
      },
    },
  });

  const mapped: AdminSkillListItem[] = raw.map((s) => ({
    id: s.id,
    name: s.name,
    normalizedName: s.normalizedName,
    blacklisted: s.blacklisted,
    seeded: s.seeded,
    studentUsageCount: s._count.userSkills,
    vacancyUsageCount: s._count.vacancySkills,
    updatedAt: s.updatedAt,
  }));

  return filterAndSortAdminSkills(mapped, {
    query: params.query,
    filter: params.filter,
    sort: params.sort,
    requestedPage: params.requestedPage,
    searchParams: params.searchParams,
  });
}
