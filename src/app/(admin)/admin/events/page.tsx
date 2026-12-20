import Link from "next/link";
import { Suspense } from "react";
import { Prisma, Role } from "@prisma/client";
import { AppShell } from "@/components/shared/app-shell";
import { EmptyState } from "@/components/shared/empty-state";
import { OfficialBadge } from "@/components/shared/official-badge";
import { Pagination } from "@/components/shared/pagination";
import { requireRole } from "@/lib/auth/dal";
import { formatCalendarDateId, formatNumberId } from "@/lib/datetime";
import { isEventOfficial } from "@/lib/domain/official";
import {
  buildPaginationMeta,
  parsePageParam,
} from "@/lib/domain/pagination";
import { prisma } from "@/lib/prisma";
import { AdminDeleteButton } from "@/features/admin/admin-delete-button";

interface AdminEventsPageProps {
  searchParams: Promise<{ page?: string; q?: string }>;
}

async function AdminEventsContent({ searchParams }: AdminEventsPageProps) {
  const user = await requireRole([Role.admin]);
  const params = await searchParams;
  const query = params.q?.trim() ?? "";
  const requestedPage = parsePageParam(params.page);

  const where: Prisma.EventWhereInput = query
    ? {
        OR: [
          { name: { contains: query, mode: "insensitive" } },
          { createdBy: { name: { contains: query, mode: "insensitive" } } },
        ],
      }
    : {};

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
          name: true,
          role: true,
          organizationProfile: {
            select: {
              verificationStatus: true,
              official: true,
            },
          },
        },
      },
      _count: {
        select: { vacancies: true },
      },
    },
  });

  return (
    <AppShell user={{ name: user.name, role: user.role }}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Moderasi Kegiatan
          </h1>
          <p className="text-sm text-muted-foreground">
            Daftar seluruh kegiatan pada platform dengan opsi hapus permanen
            beserta seluruh lowongan dan lamaran terkait.
          </p>
        </div>

        <form
          method="GET"
          action="/admin/events"
          className="flex flex-wrap gap-3 rounded-lg border border-border bg-card p-4"
        >
          <input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Cari nama kegiatan atau pembuat..."
            className="flex h-9 min-w-60 flex-1 rounded-md border border-input bg-background px-3 py-1.5 text-sm"
          />
          <button
            type="submit"
            className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Cari
          </button>
          {query ? (
            <Link
              href="/admin/events"
              className="inline-flex h-9 items-center justify-center rounded-md border border-border px-3 text-sm font-medium hover:bg-muted"
            >
              Reset
            </Link>
          ) : null}
        </form>

        {events.length === 0 ? (
          <EmptyState
            title="Tidak ada kegiatan"
            description="Belum ada kegiatan yang cocok dengan pencarian."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Kegiatan</th>
                  <th className="px-4 py-3">Pembuat</th>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Lowongan</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {events.map((ev) => {
                  const official = isEventOfficial(ev.createdBy);
                  return (
                    <tr key={ev.id}>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-foreground">
                            {ev.name}
                          </span>
                          <OfficialBadge official={official} />
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {ev.createdBy.name}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">
                        {formatCalendarDateId(ev.eventDate)}
                      </td>
                      <td className="px-4 py-3">
                        {formatNumberId(ev._count.vacancies)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <AdminDeleteButton
                          kind="event"
                          id={ev.id}
                          label={ev.name}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <Pagination basePath="/admin/events" meta={meta} />
      </div>
    </AppShell>
  );
}

export default function AdminEventsPage(props: AdminEventsPageProps) {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memuat daftar kegiatan...
        </div>
      }
    >
      <AdminEventsContent {...props} />
    </Suspense>
  );
}
