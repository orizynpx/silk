import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageLoading } from "@/components/shared/page-loading";
import Link from "next/link";
import { Suspense } from "react";
import { Role } from "@prisma/client";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { requireRole } from "@/lib/auth/dal";
import { parsePageParam } from "@/lib/domain/pagination";
import { getExploreVacancies } from "@/features/vacancies/queries";
import { VacancyCard } from "@/features/vacancies/vacancy-card";

interface StudentExplorePageProps {
  searchParams: Promise<{
    page?: string;
    q?: string;
    skills?: string | string[];
    resmi?: string;
  }>;
}

async function StudentExploreContent({
  searchParams,
}: StudentExplorePageProps) {
  const user = await requireRole([Role.student]);
  const params = await searchParams;

  const query = params.q?.trim() ?? "";
  const selectedSkillIds = Array.isArray(params.skills)
    ? params.skills
    : params.skills
      ? [params.skills]
      : [];
  const officialOnly = params.resmi === "1";
  const requestedPage = parsePageParam(params.page);

  const { items, meta, availableSkills } = await getExploreVacancies({
    viewerId: user.id,
    query,
    skillIds: selectedSkillIds,
    officialOnly,
    requestedPage,
    searchParams: params,
  });

  const selectedSet = new Set(selectedSkillIds);
  const hasFilters = Boolean(query || selectedSkillIds.length > 0 || officialOnly);

  return (
          <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Eksplorasi Lowongan Kepanitiaan
          </h1>
          <p className="text-sm text-muted-foreground">
            Temukan lowongan kepanitiaan yang masih dibuka dan cocok dengan
            keahlian kamu.
          </p>
        </div>

        <form
          method="GET"
          action="/student/explore"
          className="space-y-4 rounded-lg border border-border bg-card p-5"
        >
          <div className="flex flex-col gap-3 sm:flex-row">
            <Input
              type="search"
              name="q"
              defaultValue={query}
              placeholder="Cari nama divisi atau kegiatan..." className="flex-1"
            />
            <Label className="inline-flex items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm">
              <input
                type="checkbox"
                name="resmi"
                value="1"
                defaultChecked={officialOnly}
                className="size-4 accent-primary"
              />
              <span>Hanya resmi</span>
            </Label>
            <Button type="submit">Terapkan Filter</Button>
            {hasFilters ? (
              <Button variant="outline" size="lg" render={<Link
                href="/student/explore" />}>
                Reset
              </Button>
            ) : null}
          </div>

          {availableSkills.length > 0 ? (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">
                Filter Skill (wajib cocok semua yang dipilih):
              </p>
              <div className="flex flex-wrap gap-2">
                {availableSkills.map((skill) => (
                  <Label
                    key={skill.id}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1 text-xs hover:bg-muted"
                  >
                    <input
                      type="checkbox"
                      name="skills"
                      value={skill.id}
                      defaultChecked={selectedSet.has(skill.id)}
                      className="size-3.5 accent-primary"
                    />
                    <span>{skill.name}</span>
                  </Label>
                ))}
              </div>
            </div>
          ) : null}
        </form>

        {items.length === 0 ? (
          <EmptyState
            title="Tidak ada lowongan yang cocok"
            description="Coba ubah kata kunci pencarian atau kurangi filter skill yang dipilih."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {items.map((vacancy) => (
              <VacancyCard key={vacancy.id} vacancy={vacancy} />
            ))}
          </div>
        )}

        <Pagination basePath="/student/explore" meta={meta} />
      </div>
  );
}

export default function StudentExplorePage(props: StudentExplorePageProps) {
  return (
    <Suspense
      fallback={<PageLoading />}
    >
      <StudentExploreContent {...props} />
    </Suspense>
  );
}
