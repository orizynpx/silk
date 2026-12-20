import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { PageLoading } from "@/components/shared/page-loading";
import Link from "next/link";
import { Suspense } from "react";
import { forbidden, notFound } from "next/navigation";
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
            <Table className="w-full text-left text-sm">
              <TableHeader className="border-b border-border bg-muted/50 text-xs uppercase text-muted-foreground">
                <TableRow>
                  <TableHead className="px-4 py-3">Pelamar</TableHead>
                  <TableHead className="px-4 py-3">Status</TableHead>
                  <TableHead className="px-4 py-3">Waktu Masuk</TableHead>
                  <TableHead className="px-4 py-3 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border">
                {applications.map((app) => (
                  <TableRow key={app.id}>
                    <TableCell className="px-4 py-3">
                      <p className="font-medium text-foreground">
                        {app.applicant.name}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {app.applicant.studentProfile?.nim ?? "-"}
                      </p>
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <StatusBadge status={app.status} kind="application" />
                    </TableCell>
                    <TableCell className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">
                      {formatDateTimeId(app.createdAt)}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      <Button variant="outline" size="sm" className="text-xs" render={<Link
                        href={`/organizer/applications/${app.id}`} />}>
                        Tinjau
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        <Pagination
          basePath={`/organizer/vacancies/${vacancy.id}/applications`}
          meta={meta}
        />
      </div>
  );
}

export default function VacancyApplicationsPage(
  props: VacancyApplicationsPageProps
) {
  return (
    <Suspense
      fallback={<PageLoading />}
    >
      <VacancyApplicationsContent {...props} />
    </Suspense>
  );
}
