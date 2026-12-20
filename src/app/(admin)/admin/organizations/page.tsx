import Link from "next/link";
import { Suspense } from "react";
import {
  OrganizationLevel,
  Prisma,
  Role,
  VerificationStatus,
} from "@prisma/client";
import { AppShell } from "@/components/shared/app-shell";
import { EmptyState } from "@/components/shared/empty-state";
import { OfficialBadge } from "@/components/shared/official-badge";
import { Pagination } from "@/components/shared/pagination";
import { StatusBadge } from "@/components/shared/status-badge";
import { requireRole } from "@/lib/auth/dal";
import {
  ORGANIZATION_LEVEL_LABELS,
  VERIFICATION_STATUS_LABELS,
} from "@/lib/copy";
import { formatDateId } from "@/lib/datetime";
import {
  buildPaginationMeta,
  parsePageParam,
} from "@/lib/domain/pagination";
import { prisma } from "@/lib/prisma";
import { OrgModerationControls } from "@/features/admin/org-moderation-controls";

interface AdminOrganizationsPageProps {
  searchParams: Promise<{
    page?: string;
    q?: string;
    status?: string;
    level?: string;
  }>;
}

const VALID_STATUSES = new Set<string>(Object.values(VerificationStatus));
const VALID_LEVELS = new Set<string>(Object.values(OrganizationLevel));

async function AdminOrganizationsContent({
  searchParams,
}: AdminOrganizationsPageProps) {
  const user = await requireRole([Role.admin]);
  const params = await searchParams;
  const query = params.q?.trim() ?? "";
  const statusFilter =
    params.status && VALID_STATUSES.has(params.status)
      ? (params.status as VerificationStatus)
      : undefined;
  const levelFilter =
    params.level && VALID_LEVELS.has(params.level)
      ? (params.level as OrganizationLevel)
      : undefined;
  const requestedPage = parsePageParam(params.page);

  const where: Prisma.OrganizationProfileWhereInput = {
    ...(statusFilter ? { verificationStatus: statusFilter } : {}),
    ...(levelFilter ? { level: levelFilter } : {}),
    ...(query
      ? {
          user: {
            OR: [
              { name: { contains: query, mode: "insensitive" } },
              { username: { contains: query, mode: "insensitive" } },
              { email: { contains: query, mode: "insensitive" } },
            ],
          },
        }
      : {}),
  };

  const totalItems = await prisma.organizationProfile.count({ where });
  const meta = buildPaginationMeta({
    requestedPage,
    totalItems,
    searchParams: params,
  });

  const organizations = await prisma.organizationProfile.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    skip: meta.skip,
    take: meta.take,
    select: {
      id: true,
      level: true,
      verificationStatus: true,
      verifiedAt: true,
      official: true,
      createdAt: true,
      user: {
        select: {
          name: true,
          username: true,
          email: true,
        },
      },
    },
  });

  return (
    <AppShell user={{ name: user.name, role: user.role }}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Organisasi</h1>
          <p className="text-sm text-muted-foreground">
            Kelola seluruh organisasi, keputusan verifikasi, dan status resmi
            untuk organisasi terverifikasi.
          </p>
        </div>

        <form
          method="GET"
          action="/admin/organizations"
          className="flex flex-wrap gap-3 rounded-lg border border-border bg-card p-4"
        >
          <input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Cari nama, username, atau email organisasi..."
            className="flex h-9 min-w-56 flex-1 rounded-md border border-input bg-background px-3 py-1.5 text-sm"
          />
          <select
            name="status"
            defaultValue={statusFilter ?? ""}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">Semua Status</option>
            {Object.values(VerificationStatus).map((st) => (
              <option key={st} value={st}>
                {VERIFICATION_STATUS_LABELS[st]}
              </option>
            ))}
          </select>
          <select
            name="level"
            defaultValue={levelFilter ?? ""}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">Semua Tingkat</option>
            {Object.values(OrganizationLevel).map((lvl) => (
              <option key={lvl} value={lvl}>
                {ORGANIZATION_LEVEL_LABELS[lvl]}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Filter
          </button>
          {query || statusFilter || levelFilter ? (
            <Link
              href="/admin/organizations"
              className="inline-flex h-9 items-center justify-center rounded-md border border-border px-3 text-sm font-medium hover:bg-muted"
            >
              Reset
            </Link>
          ) : null}
        </form>

        {organizations.length === 0 ? (
          <EmptyState
            title="Tidak ada organisasi ditemukan"
            description="Coba ubah filter pencarian kamu."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Organisasi</th>
                  <th className="px-4 py-3">Tingkat</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Terdaftar</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {organizations.map((org) => (
                  <tr key={org.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground">
                        {org.user.name}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground">
                        @{org.user.username} &middot; {org.user.email ?? "-"}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {ORGANIZATION_LEVEL_LABELS[org.level]}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge
                          status={org.verificationStatus}
                          kind="verification"
                        />
                        <OfficialBadge
                          official={
                            org.verificationStatus ===
                              VerificationStatus.verified && org.official
                          }
                        />
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">
                      {formatDateId(org.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex justify-end">
                        <OrgModerationControls
                          organizationId={org.id}
                          verificationStatus={org.verificationStatus}
                          official={org.official}
                          showOfficialToggle
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination basePath="/admin/organizations" meta={meta} />
      </div>
    </AppShell>
  );
}

export default function AdminOrganizationsPage(
  props: AdminOrganizationsPageProps
) {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memuat daftar organisasi...
        </div>
      }
    >
      <AdminOrganizationsContent {...props} />
    </Suspense>
  );
}
