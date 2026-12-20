import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageLoading } from "@/components/shared/page-loading";
import Link from "next/link";
import { Suspense } from "react";
import { Prisma, Role } from "@prisma/client";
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
  await requireRole([Role.admin]);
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
          <Input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Cari nama kegiatan atau pembuat..." className="min-w-60 flex-1"
          />
          <Button type="submit">Cari</Button>
          {query ? (
            <Button variant="outline" render={<Link
              href="/admin/events" />}>
              Reset
            </Button>
          ) : null}
        </form>

        {events.length === 0 ? (
          <EmptyState
            title="Tidak ada kegiatan"
            description="Belum ada kegiatan yang cocok dengan pencarian."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <Table className="w-full text-left text-sm">
              <TableHeader className="border-b border-border bg-muted/50 text-xs uppercase text-muted-foreground">
                <TableRow>
                  <TableHead className="px-4 py-3">Kegiatan</TableHead>
                  <TableHead className="px-4 py-3">Pembuat</TableHead>
                  <TableHead className="px-4 py-3">Tanggal</TableHead>
                  <TableHead className="px-4 py-3">Lowongan</TableHead>
                  <TableHead className="px-4 py-3 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border">
                {events.map((ev) => {
                  const official = isEventOfficial(ev.createdBy);
                  return (
                    <TableRow key={ev.id}>
                      <TableCell className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-foreground">
                            {ev.name}
                          </span>
                          <OfficialBadge official={official} />
                        </div>
                      </TableCell>
                      <TableCell className="px-4 py-3 text-xs text-muted-foreground">
                        {ev.createdBy.name}
                      </TableCell>
                      <TableCell className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">
                        {formatCalendarDateId(ev.eventDate)}
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        {formatNumberId(ev._count.vacancies)}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right">
                        <AdminDeleteButton
                          kind="event"
                          id={ev.id}
                          label={ev.name}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}

        <Pagination basePath="/admin/events" meta={meta} />
      </div>
  );
}

export default function AdminEventsPage(props: AdminEventsPageProps) {
  return (
    <Suspense
      fallback={<PageLoading />}
    >
      <AdminEventsContent {...props} />
    </Suspense>
  );
}
