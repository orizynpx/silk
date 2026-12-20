import Link from "next/link";
import { Suspense } from "react";
import { OrganizationLevel, Prisma, Role } from "@prisma/client";
import { AppShell } from "@/components/shared/app-shell";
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
  const user = await requireRole([Role.admin]);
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
    <AppShell user={{ name: user.name, role: user.role }}>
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
          <input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Cari nama, username, email, NIM, atau tingkat organisasi..."
            className="flex h-9 min-w-60 flex-1 rounded-md border border-input bg-background px-3 py-1.5 text-sm"
          />
          <select
            name="role"
            defaultValue={roleFilter ?? ""}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">Semua Peran</option>
            {Object.values(Role).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Cari
          </button>
          {query || roleFilter ? (
            <Link
              href={`/admin/users?tab=${tab}`}
              className="inline-flex h-9 items-center justify-center rounded-md border border-border px-3 text-sm font-medium hover:bg-muted"
            >
              Reset
            </Link>
          ) : null}
        </form>

        {users.length === 0 ? (
          <EmptyState
            title="Tidak ada pengguna ditemukan"
            description="Tidak ada pengguna yang cocok pada daftar ini."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Pengguna</th>
                  <th className="px-4 py-3">Peran / Info</th>
                  {tab === "blocked" ? (
                    <th className="px-4 py-3">Alasan Nonaktif</th>
                  ) : null}
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3 align-top">
                      <p className="font-medium text-foreground">{u.name}</p>
                      <p className="font-mono text-xs text-muted-foreground">
                        @{u.username} &middot; {u.email ?? "-"}
                      </p>
                    </td>
                    <td className="px-4 py-3 align-top text-xs">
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
                    </td>
                    {tab === "blocked" ? (
                      <td className="px-4 py-3 align-top text-xs text-destructive">
                        {u.blockReason ?? "-"}
                      </td>
                    ) : null}
                    <td className="px-4 py-3 align-top">
                      <UserModerationControls
                        userId={u.id}
                        userName={u.name}
                        role={u.role}
                        isBlocked={u.blockedAt !== null}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination basePath="/admin/users" meta={meta} />
      </div>
    </AppShell>
  );
}

export default function AdminUsersPage(props: AdminUsersPageProps) {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memuat daftar pengguna...
        </div>
      }
    >
      <AdminUsersContent {...props} />
    </Suspense>
  );
}
