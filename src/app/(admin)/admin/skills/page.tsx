import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { FilterSelect } from "@/components/ui/filter-select";
import { Button } from "@/components/ui/button";
import { PageLoading } from "@/components/shared/page-loading";
import Link from "next/link";
import { Suspense } from "react";
import { Role } from "@prisma/client";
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
  await requireRole([Role.admin]);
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
          <Input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Cari nama skill..." className="min-w-52 flex-1"
          />
          <FilterSelect
            name="filter"
            defaultValue={filter}
            ariaLabel="Filter status skill"
            options={[
              { value: "all", label: "Semua Status" },
              { value: "active", label: "Aktif" },
              { value: "blacklisted", label: "Diblokir" },
            ]}
          />
          <FilterSelect
            name="sort"
            defaultValue={sort}
            ariaLabel="Urutkan skill"
            options={[
              { value: "updated", label: "Terakhir Diperbarui" },
              { value: "name", label: "Nama (A-Z)" },
              { value: "students", label: "Pemakaian Mahasiswa" },
              { value: "vacancies", label: "Pemakaian Lowongan" },
            ]}
          />
          <Button type="submit">Terapkan</Button>
          {query || filter !== "all" || sort !== "updated" ? (
            <Button variant="outline" render={<Link href="/admin/skills" />}>
              Reset
            </Button>
          ) : null}
        </form>

        {items.length === 0 ? (
          <EmptyState
            title="Tidak ada tag skill"
            description="Tidak ada tag skill yang cocok dengan filter saat ini."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <Table className="w-full text-left text-sm">
              <TableHeader className="border-b border-border bg-muted/50 text-xs uppercase text-muted-foreground">
                <TableRow>
                  <TableHead className="px-4 py-3">Tag Skill</TableHead>
                  <TableHead className="px-4 py-3">Status</TableHead>
                  <TableHead className="px-4 py-3">Mahasiswa</TableHead>
                  <TableHead className="px-4 py-3">Lowongan</TableHead>
                  <TableHead className="px-4 py-3">Diperbarui</TableHead>
                  <TableHead className="px-4 py-3 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border">
                {items.map((skill) => (
                  <TableRow key={skill.id}>
                    <TableCell className="px-4 py-3">
                      <span className="font-medium text-foreground">
                        {skill.name}
                      </span>
                      {skill.seeded ? (
                        <span className="ml-2 rounded-md bg-secondary px-1.5 py-0.5 text-xs text-secondary-foreground">
                          Bawaan
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <span
                        className={
                          skill.blacklisted
                            ? "rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
                            : "rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
                        }
                      >
                        {skill.blacklisted ? "Diblokir" : "Aktif"}
                      </span>
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      {formatNumberId(skill.studentUsageCount)}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      {formatNumberId(skill.vacancyUsageCount)}
                    </TableCell>
                    <TableCell className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">
                      {formatDateTimeId(skill.updatedAt)}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      <SkillModerationButton
                        skillId={skill.id}
                        skillName={skill.name}
                        blacklisted={skill.blacklisted}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        <Pagination basePath="/admin/skills" meta={meta} />
      </div>
  );
}

export default function AdminSkillsPage(props: AdminSkillsPageProps) {
  return (
    <Suspense
      fallback={<PageLoading />}
    >
      <AdminSkillsContent {...props} />
    </Suspense>
  );
}
