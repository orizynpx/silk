import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageLoading } from "@/components/shared/page-loading";
import Link from "next/link";
import { Suspense } from "react";
import { Prisma, Role } from "@prisma/client";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { StatusBadge } from "@/components/shared/status-badge";
import { requireRole } from "@/lib/auth/dal";
import { formatDateTimeId, formatNumberId } from "@/lib/datetime";
import {
  buildPaginationMeta,
  parsePageParam,
} from "@/lib/domain/pagination";
import { prisma } from "@/lib/prisma";
import { AdminDeleteButton } from "@/features/admin/admin-delete-button";

interface AdminVacanciesPageProps {
  searchParams: Promise<{ page?: string; q?: string }>;
}

async function AdminVacanciesContent({ searchParams }: AdminVacanciesPageProps) {
  await requireRole([Role.admin]);
  const params = await searchParams;
  const query = params.q?.trim() ?? "";
  const requestedPage = parsePageParam(params.page);

  const where: Prisma.VacancyWhereInput = query
    ? {
        OR: [
          { division: { contains: query, mode: "insensitive" } },
          { event: { name: { contains: query, mode: "insensitive" } } },
        ],
      }
    : {};

  const totalItems = await prisma.vacancy.count({ where });
  const meta = buildPaginationMeta({
    requestedPage,
    totalItems,
    searchParams: params,
  });

  const vacancies = await prisma.vacancy.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    skip: meta.skip,
    take: meta.take,
    select: {
      id: true,
      division: true,
      status: true,
      createdAt: true,
      event: {
        select: { name: true },
      },
      _count: {
        select: { applications: true },
      },
    },
  });

  return (
          <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Moderasi Lowongan
          </h1>
          <p className="text-sm text-muted-foreground">
            Daftar seluruh lowongan kepanitiaan pada platform dengan opsi hapus
            permanen beserta lamaran terkait.
          </p>
        </div>

        <form
          method="GET"
          action="/admin/vacancies"
          className="flex flex-wrap gap-3 rounded-lg border border-border bg-card p-4"
        >
          <Input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Cari nama divisi atau kegiatan..." className="min-w-60 flex-1"
          />
          <Button type="submit">Cari</Button>
          {query ? (
            <Button variant="outline" render={<Link
              href="/admin/vacancies" />}>
              Reset
            </Button>
          ) : null}
        </form>

        {vacancies.length === 0 ? (
          <EmptyState
            title="Tidak ada lowongan"
            description="Belum ada lowongan yang cocok dengan pencarian."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <Table className="w-full text-left text-sm">
              <TableHeader className="border-b border-border bg-muted/50 text-xs uppercase text-muted-foreground">
                <TableRow>
                  <TableHead className="px-4 py-3">Divisi / Kegiatan</TableHead>
                  <TableHead className="px-4 py-3">Status</TableHead>
                  <TableHead className="px-4 py-3">Pelamar</TableHead>
                  <TableHead className="px-4 py-3">Dibuat</TableHead>
                  <TableHead className="px-4 py-3 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border">
                {vacancies.map((vac) => (
                  <TableRow key={vac.id}>
                    <TableCell className="px-4 py-3">
                      <p className="font-medium text-foreground">
                        {vac.division}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {vac.event.name}
                      </p>
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <StatusBadge status={vac.status} kind="vacancy" />
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      {formatNumberId(vac._count.applications)}
                    </TableCell>
                    <TableCell className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">
                      {formatDateTimeId(vac.createdAt)}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      <AdminDeleteButton
                        kind="vacancy"
                        id={vac.id}
                        label={`${vac.division} (${vac.event.name})`}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        <Pagination basePath="/admin/vacancies" meta={meta} />
      </div>
  );
}

export default function AdminVacanciesPage(props: AdminVacanciesPageProps) {
  return (
    <Suspense
      fallback={<PageLoading />}
    >
      <AdminVacanciesContent {...props} />
    </Suspense>
  );
}
