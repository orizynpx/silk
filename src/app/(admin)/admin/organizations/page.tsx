import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { FilterSelect } from "@/components/ui/filter-select";
import { Button } from "@/components/ui/button";
import { PageLoading } from "@/components/shared/page-loading";
import Link from "next/link";
import { Suspense } from "react";
import {
  OrganizationLevel,
  Prisma,
  Role,
  VerificationStatus,
} from "@prisma/client";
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
  await requireRole([Role.admin]);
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
          <Input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Cari nama, username, atau email organisasi..." className="min-w-56 flex-1"
          />
          <FilterSelect
            name="status"
            defaultValue={statusFilter ?? ""}
            ariaLabel="Filter status verifikasi"
            options={[
              { value: "", label: "Semua Status" },
              ...Object.values(VerificationStatus).map((st) => ({
                value: st,
                label: VERIFICATION_STATUS_LABELS[st],
              })),
            ]}
          />
          <FilterSelect
            name="level"
            defaultValue={levelFilter ?? ""}
            ariaLabel="Filter tingkat organisasi"
            options={[
              { value: "", label: "Semua Tingkat" },
              ...Object.values(OrganizationLevel).map((lvl) => ({
                value: lvl,
                label: ORGANIZATION_LEVEL_LABELS[lvl],
              })),
            ]}
          />
          <Button type="submit">Filter</Button>
          {query || statusFilter || levelFilter ? (
            <Button variant="outline" render={<Link href="/admin/organizations" />}>
              Reset
            </Button>
          ) : null}
        </form>

        {organizations.length === 0 ? (
          <EmptyState
            title="Tidak ada organisasi ditemukan"
            description="Coba ubah filter pencarian kamu."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <Table className="w-full text-left text-sm">
              <TableHeader className="border-b border-border bg-muted/50 text-xs uppercase text-muted-foreground">
                <TableRow>
                  <TableHead className="px-4 py-3">Organisasi</TableHead>
                  <TableHead className="px-4 py-3">Tingkat</TableHead>
                  <TableHead className="px-4 py-3">Status</TableHead>
                  <TableHead className="px-4 py-3">Terdaftar</TableHead>
                  <TableHead className="px-4 py-3 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border">
                {organizations.map((org) => (
                  <TableRow key={org.id}>
                    <TableCell className="px-4 py-3">
                      <p className="font-medium text-foreground">
                        {org.user.name}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground">
                        @{org.user.username} &middot; {org.user.email ?? "-"}
                      </p>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-xs">
                      {ORGANIZATION_LEVEL_LABELS[org.level]}
                    </TableCell>
                    <TableCell className="px-4 py-3">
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
                    </TableCell>
                    <TableCell className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">
                      {formatDateId(org.createdAt)}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      <div className="inline-flex justify-end">
                        <OrgModerationControls
                          organizationId={org.id}
                          verificationStatus={org.verificationStatus}
                          official={org.official}
                          showOfficialToggle
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        <Pagination basePath="/admin/organizations" meta={meta} />
      </div>
  );
}

export default function AdminOrganizationsPage(
  props: AdminOrganizationsPageProps
) {
  return (
    <Suspense
      fallback={<PageLoading />}
    >
      <AdminOrganizationsContent {...props} />
    </Suspense>
  );
}
