import Link from "next/link";
import { Suspense } from "react";
import { forbidden, notFound } from "next/navigation";
import { AppShell } from "@/components/shared/app-shell";
import { Pagination } from "@/components/shared/pagination";
import { requireVerifiedOrganizerOrStudent } from "@/lib/auth/dal";
import {
  buildPaginationMeta,
  parsePageParam,
} from "@/lib/domain/pagination";
import { prisma } from "@/lib/prisma";
import { uuidSchema } from "@/lib/validation";
import { TeamManagerClient } from "@/features/events/team-manager-client";
import { canManageEventTeam } from "@/features/events/team-rules";

interface EventTeamPageProps {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ page?: string }>;
}

async function EventTeamContent({ params, searchParams }: EventTeamPageProps) {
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
      organizers: {
        where: { userId: user.id },
        select: { role: true },
        take: 1,
      },
    },
  });

  if (!event) {
    notFound();
  }

  const myRole = event.organizers[0]?.role;
  if (!myRole) {
    forbidden();
  }

  const canManage = canManageEventTeam(myRole);
  const requestedPage = parsePageParam(resolvedSearch.page);

  const totalMembers = await prisma.eventOrganizer.count({
    where: { eventId: event.id },
  });
  const meta = buildPaginationMeta({
    requestedPage,
    totalItems: totalMembers,
    searchParams: resolvedSearch,
  });

  const members = await prisma.eventOrganizer.findMany({
    where: { eventId: event.id },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    skip: meta.skip,
    take: meta.take,
    select: {
      id: true,
      userId: true,
      role: true,
      user: {
        select: {
          name: true,
          role: true,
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
              Tim Penyelenggara
            </h1>
            <p className="text-sm text-muted-foreground">{event.name}</p>
          </div>
          <Link
            href={`/organizer/events/${event.id}`}
            className="text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            Kembali ke Kegiatan
          </Link>
        </div>

        <TeamManagerClient
          eventId={event.id}
          currentUserId={user.id}
          canManage={canManage}
          members={members.map((m) => ({
            id: m.id,
            userId: m.userId,
            name: m.user.name,
            userRole: m.user.role,
            nim: m.user.studentProfile?.nim ?? null,
            organizerRole: m.role,
          }))}
        />

        <Pagination
          basePath={`/organizer/events/${event.id}/team`}
          meta={meta}
        />
      </div>
    </AppShell>
  );
}

export default function EventTeamPage(props: EventTeamPageProps) {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memuat tim penyelenggara...
        </div>
      }
    >
      <EventTeamContent {...props} />
    </Suspense>
  );
}
