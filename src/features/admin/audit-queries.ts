import type { PrismaClient } from "@prisma/client";
import { getAuditActionLabel } from "@/lib/domain/audit";
import {
  buildPaginationMeta,
  type PaginationMeta,
  type SearchParamRecord,
} from "@/lib/domain/pagination";
import { prisma as defaultPrisma } from "@/lib/prisma";

export interface AdminAuditLogRow {
  id: string;
  actorId: string | null;
  actorName: string;
  action: string;
  actionLabel: string;
  targetType: string;
  targetId: string | null;
  metadataSummary: string;
  createdAt: Date;
}

export function formatAuditMetadataSummary(metadata: unknown): string {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return "-";
  }
  const entries = Object.entries(metadata as Record<string, unknown>)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${k}: ${String(v)}`);
  return entries.length > 0 ? entries.join(" · ") : "-";
}

export async function getAdminAuditLog(params: {
  requestedPage: number;
  searchParams?: SearchParamRecord;
  prismaClient?: PrismaClient;
}): Promise<{ items: AdminAuditLogRow[]; meta: PaginationMeta }> {
  const db = params.prismaClient ?? defaultPrisma;

  const totalItems = await db.auditLogEntry.count();
  const meta = buildPaginationMeta({
    requestedPage: params.requestedPage,
    totalItems,
    searchParams: params.searchParams,
  });

  const rows = await db.auditLogEntry.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    skip: meta.skip,
    take: meta.take,
    select: {
      id: true,
      actorId: true,
      actorName: true,
      action: true,
      targetType: true,
      targetId: true,
      metadata: true,
      createdAt: true,
    },
  });

  return {
    items: rows.map((row) => ({
      id: row.id,
      actorId: row.actorId,
      actorName: row.actorName,
      action: row.action,
      actionLabel: getAuditActionLabel(row.action),
      targetType: row.targetType,
      targetId: row.targetId,
      metadataSummary: formatAuditMetadataSummary(row.metadata),
      createdAt: row.createdAt,
    })),
    meta,
  };
}
