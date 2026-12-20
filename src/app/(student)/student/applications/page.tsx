import Link from "next/link";
import { Suspense } from "react";
import { Role } from "@prisma/client";
import { AppShell } from "@/components/shared/app-shell";
import { EmptyState } from "@/components/shared/empty-state";
import { OfficialBadge } from "@/components/shared/official-badge";
import { Pagination } from "@/components/shared/pagination";
import { StatusBadge } from "@/components/shared/status-badge";
import { requireRole } from "@/lib/auth/dal";
import { formatCalendarDateId, formatDateTimeId } from "@/lib/datetime";
import { isEventOfficial } from "@/lib/domain/official";
import {
  buildPaginationMeta,
  parsePageParam,
} from "@/lib/domain/pagination";
import { prisma } from "@/lib/prisma";

interface StudentApplicationsPageProps {
  searchParams: Promise<{ page?: string }>;
}

async function StudentApplicationsContent({
  searchParams,
}: StudentApplicationsPageProps) {
  const user = await requireRole([Role.student]);
  const params = await searchParams;
  const requestedPage = parsePageParam(params.page);

  const where = { applicantId: user.id };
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
      vacancyId: true,
      status: true,
      createdAt: true,
      vacancy: {
        select: {
          division: true,
          event: {
            select: {
              name: true,
              eventDate: true,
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
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Lamaran Saya
            </h1>
            <p className="text-sm text-muted-foreground">
              Daftar seluruh lamaran kepanitiaan yang telah kamu kirimkan.
            </p>
          </div>
          <Link
            href="/student/explore"
            className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Eksplorasi Lowongan
          </Link>
        </div>

        {applications.length === 0 ? (
          <EmptyState
            title="Belum ada lamaran"
            description="Jelajahi lowongan kepanitiaan yang tersedia dan kirim lamaran pertama kamu."
            action={
              <Link
                href="/student/explore"
                className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                Eksplorasi Lowongan
              </Link>
            }
          />
        ) : (
          <div className="grid gap-3">
            {applications.map((app) => {
              const official = isEventOfficial(app.vacancy.event.createdBy);
              return (
                <article
                  key={app.id}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-card p-5 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/student/vacancies/${app.vacancyId}`}
                        className="text-base font-semibold text-card-foreground hover:underline"
                      >
                        {app.vacancy.division}
                      </Link>
                      <StatusBadge status={app.status} kind="application" />
                      <OfficialBadge official={official} />
                    </div>
                    <p className="text-sm text-foreground">
                      {app.vacancy.event.name} &middot;{" "}
                      {formatCalendarDateId(app.vacancy.event.eventDate)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Dikirim: {formatDateTimeId(app.createdAt)}
                    </p>
                  </div>

                  <Link
                    href={`/student/vacancies/${app.vacancyId}`}
                    className="inline-flex h-8 shrink-0 items-center justify-center rounded-md border border-border bg-background px-3 text-xs font-medium hover:bg-muted"
                  >
                    Lihat Detail
                  </Link>
                </article>
              );
            })}
          </div>
        )}

        <Pagination basePath="/student/applications" meta={meta} />
      </div>
    </AppShell>
  );
}

export default function StudentApplicationsPage(
  props: StudentApplicationsPageProps
) {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memuat daftar lamaran...
        </div>
      }
    >
      <StudentApplicationsContent {...props} />
    </Suspense>
  );
}
