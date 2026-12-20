import Link from "next/link";
import { Suspense } from "react";
import { EventOrganizerRole } from "@prisma/client";
import { forbidden, notFound } from "next/navigation";
import { AppShell } from "@/components/shared/app-shell";
import { EmptyState } from "@/components/shared/empty-state";
import { OfficialBadge } from "@/components/shared/official-badge";
import { Pagination } from "@/components/shared/pagination";
import { StatusBadge } from "@/components/shared/status-badge";
import { requireVerifiedOrganizerOrStudent } from "@/lib/auth/dal";
import { formatCalendarDateId, formatNumberId } from "@/lib/datetime";
import { isEventOfficial } from "@/lib/domain/official";
import {
  buildPaginationMeta,
  parsePageParam,
} from "@/lib/domain/pagination";
import { prisma } from "@/lib/prisma";
import { uuidSchema } from "@/lib/validation";
import { DeleteEventButton } from "@/features/events/delete-event-button";
import { EVENT_ORGANIZER_ROLE_LABELS } from "@/features/events/schemas";

interface EventHubPageProps {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ page?: string }>;
}

async function EventHubContent({ params, searchParams }: EventHubPageProps) {
  const user = await requireVerifiedOrganizerOrStudent();
  const { eventId } = await params;
  const resolvedSearch = await searchParams;

  if (!uuidSchema.safeParse(eventId).success) {
    notFound();
  }

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: {
      id: true,
      name: true,
      description: true,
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
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: {
          id: true,
          userId: true,
          role: true,
          user: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
    },
  });

  if (!event) {
    notFound();
  }

  const myMembership = event.organizers.find((org) => org.userId === user.id);
  if (!myMembership) {
    forbidden();
  }

  const canManageEvent =
    myMembership.role === EventOrganizerRole.creator ||
    myMembership.role === EventOrganizerRole.owner;

  const official = isEventOfficial(event.createdBy);
  const requestedPage = parsePageParam(resolvedSearch.page);

  const totalVacancies = await prisma.vacancy.count({
    where: { eventId: event.id },
  });
  const meta = buildPaginationMeta({
    requestedPage,
    totalItems: totalVacancies,
    searchParams: resolvedSearch,
  });

  const vacancies = await prisma.vacancy.findMany({
    where: { eventId: event.id },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    skip: meta.skip,
    take: meta.take,
    select: {
      id: true,
      division: true,
      description: true,
      status: true,
      vacancySkills: {
        where: {
          skill: { blacklisted: false },
        },
        select: {
          skill: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
      _count: {
        select: {
          applications: true,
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
        <div className="flex flex-col gap-4 border-b border-border pb-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight">
                {event.name}
              </h1>
              <OfficialBadge official={official} />
              <span className="rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                Peran kamu: {EVENT_ORGANIZER_ROLE_LABELS[myMembership.role]}
              </span>
            </div>
            <p className="text-sm text-muted-foreground">
              Tanggal kegiatan: {formatCalendarDateId(event.eventDate)}
            </p>
            <p className="max-w-3xl whitespace-pre-line text-sm text-foreground">
              {event.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/organizer/events/${event.id}/vacancies/new`}
              className="inline-flex h-8 items-center justify-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Tambah Lowongan
            </Link>
            {canManageEvent ? (
              <>
                <Link
                  href={`/organizer/events/${event.id}/edit`}
                  className="inline-flex h-8 items-center justify-center rounded-md border border-border bg-background px-3 text-sm font-medium hover:bg-muted"
                >
                  Ubah Kegiatan
                </Link>
                <Link
                  href={`/organizer/events/${event.id}/team`}
                  className="inline-flex h-8 items-center justify-center rounded-md border border-border bg-background px-3 text-sm font-medium hover:bg-muted"
                >
                  Kelola Tim ({event.organizers.length})
                </Link>
                <Link
                  href="/organizer/applications"
                  className="inline-flex h-8 items-center justify-center rounded-md border border-border bg-background px-3 text-sm font-medium hover:bg-muted"
                >
                  Lamaran
                </Link>
              </>
            ) : (
              <Link
                href={`/organizer/events/${event.id}/team`}
                className="inline-flex h-8 items-center justify-center rounded-md border border-border bg-background px-3 text-sm font-medium hover:bg-muted"
              >
                Lihat Tim ({event.organizers.length})
              </Link>
            )}
            <DeleteEventButton eventId={event.id} eventName={event.name} />
          </div>
        </div>

        <section className="space-y-3">
          <h2 className="text-base font-semibold">Tim Penyelenggara</h2>
          <div className="flex flex-wrap gap-2">
            {event.organizers.map((org) => (
              <span
                key={org.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium"
              >
                <span>{org.user.name}</span>
                <span className="text-muted-foreground">
                  ({EVENT_ORGANIZER_ROLE_LABELS[org.role]})
                </span>
              </span>
            ))}
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold">
              Daftar Lowongan ({formatNumberId(totalVacancies)})
            </h2>
          </div>

          {vacancies.length === 0 ? (
            <EmptyState
              title="Belum ada lowongan"
              description="Tambahkan lowongan divisi kepanitiaan agar mahasiswa dapat melamar."
              action={
                <Link
                  href={`/organizer/events/${event.id}/vacancies/new`}
                  className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                >
                  Tambah Lowongan
                </Link>
              }
            />
          ) : (
            <div className="grid gap-4">
              {vacancies.map((vacancy) => (
                <article
                  key={vacancy.id}
                  className="flex flex-col justify-between gap-4 rounded-lg border border-border bg-card p-5 sm:flex-row sm:items-start"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-card-foreground">
                        {vacancy.division}
                      </h3>
                      <StatusBadge status={vacancy.status} kind="vacancy" />
                      <span className="text-xs text-muted-foreground">
                        {formatNumberId(vacancy._count.applications)} pelamar
                      </span>
                    </div>

                    <p className="line-clamp-2 text-sm text-muted-foreground">
                      {vacancy.description}
                    </p>

                    {vacancy.vacancySkills.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {vacancy.vacancySkills.map(({ skill }) => (
                          <span
                            key={skill.id}
                            className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-xs text-secondary-foreground"
                          >
                            {skill.name}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs italic text-muted-foreground">
                        tidak ada skill khusus yang dibutuhkan
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Link
                      href={`/organizer/vacancies/${vacancy.id}/applications`}
                      className="inline-flex h-8 items-center justify-center rounded-md border border-border bg-background px-3 text-xs font-medium hover:bg-muted"
                    >
                      Pelamar ({formatNumberId(vacancy._count.applications)})
                    </Link>
                    <Link
                      href={`/organizer/vacancies/${vacancy.id}/edit`}
                      className="inline-flex h-8 items-center justify-center rounded-md border border-border bg-background px-3 text-xs font-medium hover:bg-muted"
                    >
                      Ubah / Hapus
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}

          <Pagination basePath={`/organizer/events/${event.id}`} meta={meta} />
        </section>
      </div>
    </AppShell>
  );
}

export default function EventHubPage(props: EventHubPageProps) {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memuat detail kegiatan...
        </div>
      }
    >
      <EventHubContent {...props} />
    </Suspense>
  );
}
