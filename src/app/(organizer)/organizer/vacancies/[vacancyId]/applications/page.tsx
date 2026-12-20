import Link from "next/link";
import { Suspense } from "react";
import { forbidden, notFound } from "next/navigation";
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
import { uuidSchema } from "@/lib/validation";

interface VacancyApplicationsPageProps {
  params: Promise<{ vacancyId: string }>;
  searchParams: Promise<{ page?: string }>;
}

async function VacancyApplicationsContent({
  params,
  searchParams,
}: VacancyApplicationsPageProps) {
  const user = await requireVerifiedOrganizerOrStudent();
  const { vacancyId } = await params;
  const resolvedSearch = await searchParams;

  if (!uuidSchema.safeParse(vacancyId).success) {
    notFound();
  }

  const vacancy = await prisma.vacancy.findUnique({
    where: { id: vacancyId },
    select: {
      id: true,
      division: true,
      eventId: true,
      event: {
        select: {
          name: true,
          organizers: {
            where: { userId: user.id },
            select: { id: true },
            take: 1,
          },
        },
      },
    },
  });

  if (!vacancy) {
    notFound();
  }

  if (vacancy.event.organizers.length === 0) {
    forbidden();
  }

  const requestedPage = parsePageParam(resolvedSearch.page);
  const where = { vacancyId: vacancy.id };
  const totalItems = await prisma.vacancyApplication.count({ where });
  const meta = buildPaginationMeta({
    requestedPage,
    totalItems,
    searchParams: resolvedSearch,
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
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Pelamar Divisi {vacancy.division}
            </h1>
            <p className="text-sm text-muted-foreground">
              {vacancy.event.name}
            </p>
          </div>
          <Link
            href={`/organizer/events/${vacancy.eventId}`}
            className="text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            Kembali ke Kegiatan
          </Link>
        </div>

        {applications.length === 0 ? (
          <EmptyState
            title="Belum ada pelamar"
            description="Belum ada mahasiswa yang melamar pada lowongan divisi ini."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Pelamar</th>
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

        <Pagination
          basePath={`/organizer/vacancies/${vacancy.id}/applications`}
          meta={meta}
        />
      </div>
    </AppShell>
  );
}

export default function VacancyApplicationsPage(
  props: VacancyApplicationsPageProps
) {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memuat daftar pelamar...
        </div>
      }
    >
      <VacancyApplicationsContent {...props} />
    </Suspense>
  );
}
