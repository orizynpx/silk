import { Suspense } from "react";
import { Role, VerificationStatus } from "@prisma/client";
import { AppShell } from "@/components/shared/app-shell";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { requireRole } from "@/lib/auth/dal";
import { ORGANIZATION_LEVEL_LABELS } from "@/lib/copy";
import { formatDateId } from "@/lib/datetime";
import {
  buildPaginationMeta,
  parsePageParam,
} from "@/lib/domain/pagination";
import { prisma } from "@/lib/prisma";
import { OrgModerationControls } from "@/features/admin/org-moderation-controls";

interface AdminVerificationsPageProps {
  searchParams: Promise<{ page?: string }>;
}

function truncateDescription(text: string | null): string {
  if (!text) return "-";
  return text.length > 150 ? `${text.slice(0, 150)}...` : text;
}

async function AdminVerificationsContent({
  searchParams,
}: AdminVerificationsPageProps) {
  const user = await requireRole([Role.admin]);
  const params = await searchParams;
  const requestedPage = parsePageParam(params.page);

  const where = { verificationStatus: VerificationStatus.pending };
  const totalItems = await prisma.organizationProfile.count({ where });
  const meta = buildPaginationMeta({
    requestedPage,
    totalItems,
    searchParams: params,
  });

  const pendingOrgs = await prisma.organizationProfile.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    skip: meta.skip,
    take: meta.take,
    select: {
      id: true,
      level: true,
      description: true,
      verificationStatus: true,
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
          <h1 className="text-2xl font-semibold tracking-tight">
            Verifikasi Organisasi
          </h1>
          <p className="text-sm text-muted-foreground">
            Daftar seluruh pengajuan verifikasi organisasi berstatus menunggu
            (terbaru terlebih dahulu).
          </p>
        </div>

        {pendingOrgs.length === 0 ? (
          <EmptyState
            title="Tidak ada pengajuan menunggu"
            description="Semua pengajuan verifikasi organisasi telah diproses."
          />
        ) : (
          <div className="grid gap-3">
            {pendingOrgs.map((org) => (
              <article
                key={org.id}
                className="flex flex-col justify-between gap-4 rounded-lg border border-border bg-card p-5 sm:flex-row sm:items-start"
              >
                <div className="space-y-1.5">
                  <h2 className="text-base font-semibold text-card-foreground">
                    {org.user.name}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {ORGANIZATION_LEVEL_LABELS[org.level]} &middot; Daftar{" "}
                    {formatDateId(org.createdAt)} &middot; @{org.user.username}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {truncateDescription(org.description)}
                  </p>
                </div>

                <OrgModerationControls
                  organizationId={org.id}
                  verificationStatus={org.verificationStatus}
                  official={org.official}
                />
              </article>
            ))}
          </div>
        )}

        <Pagination basePath="/admin/verifications" meta={meta} />
      </div>
    </AppShell>
  );
}

export default function AdminVerificationsPage(
  props: AdminVerificationsPageProps
) {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memuat daftar verifikasi...
        </div>
      }
    >
      <AdminVerificationsContent {...props} />
    </Suspense>
  );
}
