import Link from "next/link";
import { OfficialBadge } from "@/components/shared/official-badge";
import { COMMON_COPY } from "@/lib/copy";
import { formatCalendarDateId } from "@/lib/datetime";
import { cn } from "@/lib/utils";
import type { ExploreVacancyCardDto } from "@/features/vacancies/queries";

interface VacancyCardProps {
  vacancy: ExploreVacancyCardDto;
}

export function VacancyCard({ vacancy }: VacancyCardProps) {
  return (
    <article className="flex flex-col justify-between gap-4 rounded-lg border border-border bg-card p-5 transition-colors hover:border-foreground/20">
      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/student/vacancies/${vacancy.id}`}
                className="text-base font-semibold text-card-foreground hover:underline"
              >
                {vacancy.division}
              </Link>
              {vacancy.recommended ? (
                <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
                  {COMMON_COPY.recommendedBadge}
                </span>
              ) : null}
              <OfficialBadge official={vacancy.official} />
            </div>
            <p className="text-sm font-medium text-foreground">
              {vacancy.eventName}
            </p>
            <p className="text-xs text-muted-foreground">
              Penyelenggara: {vacancy.organizerName} &middot;{" "}
              {formatCalendarDateId(vacancy.eventDate)}
            </p>
          </div>

          {vacancy.requiredCount > 0 ? (
            <span className="shrink-0 rounded-md bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground">
              Cocok {vacancy.matchedCount}/{vacancy.requiredCount} skill
            </span>
          ) : null}
        </div>

        <p className="line-clamp-2 text-sm text-muted-foreground">
          {vacancy.description}
        </p>

        {vacancy.requiredSkills.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {vacancy.requiredSkills.map((skill) => (
              <span
                key={skill.id}
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-xs font-medium",
                  skill.owned
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                    : "border-border bg-muted text-muted-foreground"
                )}
              >
                {skill.name}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-xs italic text-muted-foreground">
            {COMMON_COPY.noRequiredSkills}
          </p>
        )}
      </div>

      <div className="flex items-center justify-end border-t border-border pt-3">
        <Link
          href={`/student/vacancies/${vacancy.id}`}
          className="inline-flex h-8 items-center justify-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
        >
          Lihat Detail
        </Link>
      </div>
    </article>
  );
}
