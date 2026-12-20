import Link from "next/link";
import { Suspense } from "react";
import { AppShell } from "@/components/shared/app-shell";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { StatusBadge } from "@/components/shared/status-badge";
import { requireVerifiedOrganizerOrStudent } from "@/lib/auth/dal";
import { formatDateTimeId } from "@/lib/datetime";
import {
  buildPaginationMeta,
  parsePageParam,
} from "@/lib/domain/pagination";
import { prisma } from "@/lib/prisma";

interface OrganizerApplicationsPageProps {
  searchParams: Promise<{ page?: string }>;
}

async function OrganizerApplicationsContent({
  searchParams,
}: OrganizerApplicationsPageProps) {
  const user = await requireVerifiedOrganizerOrStudent();
  const params = await searchParams;
  const requestedPage = parsePageParam(params.page);

  const where = {
    vacancy: {
      event: {
        organizers: {
          some: { userId: user.id },
        },
      },
    },
  };

  const totalItems = await prisma.vacancyApplication.count({ where });
  const meta = buildPaginationMeta({
    requestedPage,
    totalItems,
    searchParams: params,
  });

  const applications = await prisma.vacancyApplication.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    skip: meta.skip,
    take: meta.take,
    select: {
      id: true,
      status: true,
      createdAt: true,
      applicant: {
        select: {
          name: true,
          studentProfile: {
            select: { nim: true },
          },
        },
      },
      vacancy: {
        select: {
          division: true,
          event: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
    },
  });

  return (
    <AppShell
      user={{
        name: user.name,
        role: user.role,
        organizesAnyEvent: user.organizesAnyEvent,
      }}
    >
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Daftar Lamaran Masuk
          </h1>
          <p className="text-sm text-muted-foreground">
            Tinjau seluruh lamaran dari semua kegiatan yang kamu kelola.
          </p>
        </div>

        {applications.length === 0 ? (
          <EmptyState
            title="Belum ada lamaran masuk"
            description="Lamaran dari mahasiswa akan tampil di sini setelah lowongan kegiatan kamu dibuka."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Pelamar</th>
                  <th className="px-4 py-3">Divisi / Kegiatan</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Waktu Masuk</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {applications.map((app) => (
                  <tr key={app.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground">
                        {app.applicant.name}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {app.applicant.studentProfile?.nim ?? "-"}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground">
                        {app.vacancy.division}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {app.vacancy.event.name}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={app.status} kind="application" />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">
                      {formatDateTimeId(app.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/organizer/applications/${app.id}`}
                        className="inline-flex h-8 items-center justify-center rounded-md border border-border bg-background px-3 text-xs font-medium hover:bg-muted"
                      >
                        Tinjau
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination basePath="/organizer/applications" meta={meta} />
      </div>
    </AppShell>
  );
}

export default function OrganizerApplicationsPage(
  props: OrganizerApplicationsPageProps
) {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memuat daftar lamaran masuk...
        </div>
      }
    >
      <OrganizerApplicationsContent {...props} />
    </Suspense>
  );
}
