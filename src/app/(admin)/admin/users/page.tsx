import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { FilterSelect } from "@/components/ui/filter-select";
import { Button } from "@/components/ui/button";
import { PageLoading } from "@/components/shared/page-loading";
import Link from "next/link";
import { Suspense } from "react";
import { OrganizationLevel, Prisma, Role } from "@prisma/client";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { requireRole } from "@/lib/auth/dal";
import { ORGANIZATION_LEVEL_LABELS, ROLE_LABELS } from "@/lib/copy";
import {
  buildPaginationMeta,
  parsePageParam,
} from "@/lib/domain/pagination";
import { prisma } from "@/lib/prisma";
import { UserModerationControls } from "@/features/admin/user-moderation-controls";

interface AdminUsersPageProps {
  searchParams: Promise<{
    tab?: string;
    page?: string;
    q?: string;
    role?: string;
  }>;
}

const VALID_ROLES = new Set<string>(Object.values(Role));

function matchOrgLevelsByQuery(query: string): OrganizationLevel[] {
  const lower = query.toLowerCase();
  return (Object.values(OrganizationLevel) as OrganizationLevel[]).filter(
    (lvl) =>
      lvl.includes(lower) ||
      ORGANIZATION_LEVEL_LABELS[lvl].toLowerCase().includes(lower)
  );
}

async function AdminUsersContent({ searchParams }: AdminUsersPageProps) {
  await requireRole([Role.admin]);
  const params = await searchParams;
  const tab = params.tab === "blocked" ? "blocked" : "active";
  const query = params.q?.trim() ?? "";
  const roleFilter =
    params.role && VALID_ROLES.has(params.role)
      ? (params.role as Role)
      : undefined;
  const requestedPage = parsePageParam(params.page);

  const matchedLevels = query ? matchOrgLevelsByQuery(query) : [];

  const where: Prisma.UserWhereInput = {
    blockedAt: tab === "blocked" ? { not: null } : null,
    ...(roleFilter ? { role: roleFilter } : {}),
    ...(query
      ? {
          OR: [
            { name: { contains: query, mode: "insensitive" } },
            { username: { contains: query, mode: "insensitive" } },
            { email: { contains: query, mode: "insensitive" } },
            {
              studentProfile: {
                nim: { contains: query, mode: "insensitive" },
              },
            },
            ...(matchedLevels.length > 0
              ? [
                  {
                    organizationProfile: {
                      level: { in: matchedLevels },
                    },
                  },
                ]
              : []),
          ],
        }
      : {}),
  };

  const totalItems = await prisma.user.count({ where });
  const meta = buildPaginationMeta({
    requestedPage,
    totalItems,
    searchParams: params,
  });

  const users = await prisma.user.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    skip: meta.skip,
    take: meta.take,
    select: {
      id: true,
      name: true,
      username: true,
      email: true,
      role: true,
      blockedAt: true,
      blockReason: true,
      studentProfile: {
        select: { nim: true },
      },
      organizationProfile: {
        select: { level: true },
      },
    },
  });

  return (
          <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Manajemen Pengguna
          </h1>
          <p className="text-sm text-muted-foreground">
            Kelola akun mahasiswa dan organisasi, buat tautan kata sandi sekali
            pakai, nonaktifkan akun, atau hapus permanen. Akun admin utama
            dilindungi.
          </p>
        </div>

        <div className="flex gap-2 border-b border-border pb-2">
          <Link
            href="/admin/users?tab=active"
            className={
              tab === "active"
                ? "rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
                : "rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted"
            }
          >
            Pengguna Aktif
          </Link>
          <Link
            href="/admin/users?tab=blocked"
            className={
              tab === "blocked"
                ? "rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
                : "rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted"
            }
          >
            Pengguna Dinonaktifkan
          </Link>
        </div>

        <form
          method="GET"
          action="/admin/users"
          className="flex flex-wrap gap-3 rounded-lg border border-border bg-card p-4"
        >
          <input type="hidden" name="tab" value={tab} />
          <Input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Cari nama, username, email, NIM, atau tingkat organisasi..." className="min-w-60 flex-1"
          />
          <FilterSelect
            name="role"
            defaultValue={roleFilter ?? ""}
            ariaLabel="Filter peran pengguna"
            options={[
              { value: "", label: "Semua Peran" },
              ...Object.values(Role).map((r) => ({
                value: r,
                label: ROLE_LABELS[r],
              })),
            ]}
          />
          <Button type="submit">Cari</Button>
          {query || roleFilter ? (
            <Button
              variant="outline"
              render={<Link href={`/admin/users?tab=${tab}`} />}
            >
              Reset
            </Button>
          ) : null}
        </form>

        {users.length === 0 ? (
          <EmptyState
            title="Tidak ada pengguna ditemukan"
            description="Tidak ada pengguna yang cocok pada daftar ini."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <Table className="w-full text-left text-sm">
              <TableHeader className="border-b border-border bg-muted/50 text-xs uppercase text-muted-foreground">
                <TableRow>
                  <TableHead className="px-4 py-3">Pengguna</TableHead>
                  <TableHead className="px-4 py-3">Peran / Info</TableHead>
                  {tab === "blocked" ? (
                    <TableHead className="px-4 py-3">Alasan Nonaktif</TableHead>
                  ) : null}
                  <TableHead className="px-4 py-3 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border">
                {users.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell className="px-4 py-3 align-top">
                      <p className="font-medium text-foreground">{u.name}</p>
                      <p className="font-mono text-xs text-muted-foreground">
                        @{u.username} &middot; {u.email ?? "-"}
                      </p>
                    </TableCell>
                    <TableCell className="px-4 py-3 align-top text-xs">
                      <span className="rounded-md bg-secondary px-2 py-0.5 font-medium text-secondary-foreground">
                        {ROLE_LABELS[u.role]}
                      </span>
                      {u.studentProfile?.nim ? (
                        <p className="mt-1 font-mono text-muted-foreground">
                          NIM {u.studentProfile.nim}
                        </p>
                      ) : null}
                      {u.organizationProfile?.level ? (
                        <p className="mt-1 text-muted-foreground">
                          {ORGANIZATION_LEVEL_LABELS[u.organizationProfile.level]}
                        </p>
                      ) : null}
                    </TableCell>
                    {tab === "blocked" ? (
                      <TableCell className="px-4 py-3 align-top text-xs text-destructive">
                        {u.blockReason ?? "-"}
                      </TableCell>
                    ) : null}
                    <TableCell className="px-4 py-3 align-top">
                      <UserModerationControls
                        userId={u.id}
                        userName={u.name}
                        role={u.role}
                        isBlocked={u.blockedAt !== null}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        <Pagination basePath="/admin/users" meta={meta} />
      </div>
  );
}

export default function AdminUsersPage(props: AdminUsersPageProps) {
  return (
    <Suspense
      fallback={<PageLoading />}
    >
      <AdminUsersContent {...props} />
    </Suspense>
  );
}
