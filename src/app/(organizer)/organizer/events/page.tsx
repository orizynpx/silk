import Link from "next/link";
import { Suspense } from "react";
import { AppShell } from "@/components/shared/app-shell";
import { EmptyState } from "@/components/shared/empty-state";
import { OfficialBadge } from "@/components/shared/official-badge";
import { Pagination } from "@/components/shared/pagination";
import { requireVerifiedOrganizerOrStudent } from "@/lib/auth/dal";
import { formatCalendarDateId, formatNumberId } from "@/lib/datetime";
import { isEventOfficial } from "@/lib/domain/official";
import {
  buildPaginationMeta,
  parsePageParam,
} from "@/lib/domain/pagination";
import { prisma } from "@/lib/prisma";
import { EVENT_ORGANIZER_ROLE_LABELS } from "@/features/events/schemas";

interface OrganizerEventsPageProps {
  searchParams: Promise<{ page?: string }>;
}

async function OrganizerEventsContent({
  searchParams,
}: OrganizerEventsPageProps) {
  const user = await requireVerifiedOrganizerOrStudent();
  const params = await searchParams;
  const requestedPage = parsePageParam(params.page);

  const where = {
    organizers: {
      some: { userId: user.id },
    },
  };

  const totalItems = await prisma.event.count({ where });
  const meta = buildPaginationMeta({
    requestedPage,
    totalItems,
    searchParams: params,
  });

  const events = await prisma.event.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    skip: meta.skip,
    take: meta.take,
    select: {
      id: true,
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
      organizers: {
        where: { userId: user.id },
        select: { role: true },
        take: 1,
      },
      _count: {
        select: { vacancies: true },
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
              Kegiatan Saya
            </h1>
            <p className="text-sm text-muted-foreground">
              Kelola kegiatan, tim penyelenggara, dan lowongan kepanitiaan.
            </p>
          </div>
          <Link
            href="/organizer/events/new"
            className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Buat Kegiatan
          </Link>
        </div>

        {events.length === 0 ? (
          <EmptyState
            title="Belum ada kegiatan"
            description="Buat kegiatan pertama kamu untuk mulai membuka lowongan kepanitiaan."
            action={
              <Link
                href="/organizer/events/new"
                className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                Buat Kegiatan
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4">
            {events.map((event) => {
              const official = isEventOfficial(event.createdBy);
              const myRole = event.organizers[0]?.role;

              return (
                <article
                  key={event.id}
                  className="flex flex-col justify-between gap-4 rounded-lg border border-border bg-card p-5 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/organizer/events/${event.id}`}
                        className="text-base font-semibold text-card-foreground hover:underline"
                      >
                        {event.name}
                      </Link>
                      <OfficialBadge official={official} />
                      {myRole ? (
                        <span className="rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                          {EVENT_ORGANIZER_ROLE_LABELS[myRole]}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      Tanggal: {formatCalendarDateId(event.eventDate)} &middot;{" "}
                      {formatNumberId(event._count.vacancies)} lowongan
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      href={`/organizer/events/${event.id}`}
                      className="inline-flex h-8 items-center justify-center rounded-md border border-border bg-background px-3 text-sm font-medium hover:bg-muted"
                    >
                      Kelola
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <Pagination basePath="/organizer/events" meta={meta} />
      </div>
    </AppShell>
  );
}

export default function OrganizerEventsPage(props: OrganizerEventsPageProps) {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memuat daftar kegiatan...
        </div>
      }
    >
      <OrganizerEventsContent {...props} />
    </Suspense>
  );
}
