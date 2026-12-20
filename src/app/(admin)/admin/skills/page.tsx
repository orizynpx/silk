import Link from "next/link";
import { Suspense } from "react";
import { Role } from "@prisma/client";
import { AppShell } from "@/components/shared/app-shell";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { requireRole } from "@/lib/auth/dal";
import { formatDateTimeId, formatNumberId } from "@/lib/datetime";
import { parsePageParam } from "@/lib/domain/pagination";
import { SkillModerationButton } from "@/features/admin/skill-moderation-button";
import {
  getAdminSkills,
  type AdminSkillFilter,
  type AdminSkillSort,
} from "@/features/skills/admin-queries";

interface AdminSkillsPageProps {
  searchParams: Promise<{
    page?: string;
    q?: string;
    filter?: string;
    sort?: string;
  }>;
}

const VALID_FILTERS = new Set<string>(["all", "active", "blacklisted"]);
const VALID_SORTS = new Set<string>(["name", "students", "vacancies", "updated"]);

async function AdminSkillsContent({ searchParams }: AdminSkillsPageProps) {
  const user = await requireRole([Role.admin]);
  const params = await searchParams;
  const query = params.q?.trim() ?? "";
  const filter: AdminSkillFilter =
    params.filter && VALID_FILTERS.has(params.filter)
      ? (params.filter as AdminSkillFilter)
      : "all";
  const sort: AdminSkillSort =
    params.sort && VALID_SORTS.has(params.sort)
      ? (params.sort as AdminSkillSort)
      : "updated";
  const requestedPage = parsePageParam(params.page);

  const { items, meta } = await getAdminSkills({
    query,
    filter,
    sort,
    requestedPage,
    searchParams: params,
  });

  return (
    <AppShell user={{ name: user.name, role: user.role }}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Moderasi Tag Skill
          </h1>
          <p className="text-sm text-muted-foreground">
            Blokir tag skill yang tidak pantas untuk menghapusnya dari seluruh
            profil mahasiswa dan lowongan, atau buka blokir jika diperlukan.
          </p>
        </div>

        <form
          method="GET"
          action="/admin/skills"
          className="flex flex-wrap gap-3 rounded-lg border border-border bg-card p-4"
        >
          <input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Cari nama skill..."
            className="flex h-9 min-w-52 flex-1 rounded-md border border-input bg-background px-3 py-1.5 text-sm"
          />
          <select
            name="filter"
            defaultValue={filter}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="all">Semua Status</option>
            <option value="active">Aktif</option>
            <option value="blacklisted">Diblokir</option>
          </select>
          <select
            name="sort"
            defaultValue={sort}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="updated">Terakhir Diperbarui</option>
            <option value="name">Nama (A-Z)</option>
            <option value="students">Pemakaian Mahasiswa</option>
            <option value="vacancies">Pemakaian Lowongan</option>
          </select>
          <button
            type="submit"
            className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Terapkan
          </button>
          {query || filter !== "all" || sort !== "updated" ? (
            <Link
              href="/admin/skills"
              className="inline-flex h-9 items-center justify-center rounded-md border border-border px-3 text-sm font-medium hover:bg-muted"
            >
              Reset
            </Link>
          ) : null}
        </form>

        {items.length === 0 ? (
          <EmptyState
            title="Tidak ada tag skill"
            description="Tidak ada tag skill yang cocok dengan filter saat ini."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Tag Skill</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Mahasiswa</th>
                  <th className="px-4 py-3">Lowongan</th>
                  <th className="px-4 py-3">Diperbarui</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((skill) => (
                  <tr key={skill.id}>
                    <td className="px-4 py-3">
                      <span className="font-medium text-foreground">
                        {skill.name}
                      </span>
                      {skill.seeded ? (
                        <span className="ml-2 rounded-md bg-secondary px-1.5 py-0.5 text-xs text-secondary-foreground">
                          Bawaan
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          skill.blacklisted
                            ? "rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
                            : "rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
                        }
                      >
                        {skill.blacklisted ? "Diblokir" : "Aktif"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {formatNumberId(skill.studentUsageCount)}
                    </td>
                    <td className="px-4 py-3">
                      {formatNumberId(skill.vacancyUsageCount)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">
                      {formatDateTimeId(skill.updatedAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <SkillModerationButton
                        skillId={skill.id}
                        skillName={skill.name}
                        blacklisted={skill.blacklisted}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination basePath="/admin/skills" meta={meta} />
      </div>
    </AppShell>
  );
}

export default function AdminSkillsPage(props: AdminSkillsPageProps) {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memuat daftar skill...
        </div>
      }
    >
      <AdminSkillsContent {...props} />
    </Suspense>
  );
}
