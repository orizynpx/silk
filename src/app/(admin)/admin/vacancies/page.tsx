import Link from "next/link";
import { Suspense } from "react";
import { Prisma, Role } from "@prisma/client";
import { AppShell } from "@/components/shared/app-shell";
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
  const user = await requireRole([Role.admin]);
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
    <AppShell user={{ name: user.name, role: user.role }}>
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
          <input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Cari nama divisi atau kegiatan..."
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
              href="/admin/vacancies"
              className="inline-flex h-9 items-center justify-center rounded-md border border-border px-3 text-sm font-medium hover:bg-muted"
            >
              Reset
            </Link>
          ) : null}
        </form>

        {vacancies.length === 0 ? (
          <EmptyState
            title="Tidak ada lowongan"
            description="Belum ada lowongan yang cocok dengan pencarian."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Divisi / Kegiatan</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Pelamar</th>
                  <th className="px-4 py-3">Dibuat</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {vacancies.map((vac) => (
                  <tr key={vac.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground">
                        {vac.division}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {vac.event.name}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={vac.status} kind="vacancy" />
                    </td>
                    <td className="px-4 py-3">
                      {formatNumberId(vac._count.applications)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">
                      {formatDateTimeId(vac.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <AdminDeleteButton
                        kind="vacancy"
                        id={vac.id}
                        label={`${vac.division} (${vac.event.name})`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination basePath="/admin/vacancies" meta={meta} />
      </div>
    </AppShell>
  );
}

export default function AdminVacanciesPage(props: AdminVacanciesPageProps) {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memuat daftar lowongan...
        </div>
      }
    >
      <AdminVacanciesContent {...props} />
    </Suspense>
  );
}
