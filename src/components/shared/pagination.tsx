import Link from "next/link";
import {
  buildPageHref,
  type PaginationMeta,
} from "@/lib/domain/pagination";
import { cn } from "@/lib/utils";

interface PaginationProps {
  basePath: string;
  meta: PaginationMeta;
  className?: string;
}

function getVisiblePages(current: number, total: number): number[] {
  if (total <= 5) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }
  const start = Math.max(1, Math.min(current - 2, total - 4));
  return Array.from({ length: 5 }, (_, idx) => start + idx);
}

export function Pagination({ basePath, meta, className }: PaginationProps) {
  if (meta.totalItems === 0 || meta.totalPages <= 1) {
    return null;
  }

  const visiblePages = getVisiblePages(meta.page, meta.totalPages);

  return (
    <nav
      aria-label="Navigasi halaman"
      className={cn(
        "flex flex-col items-center justify-between gap-3 pt-2 text-sm sm:flex-row",
        className
      )}
    >
      <p className="text-muted-foreground">
        Halaman <span className="font-medium text-foreground">{meta.page}</span>{" "}
        dari{" "}
        <span className="font-medium text-foreground">{meta.totalPages}</span>{" "}
        ({meta.totalItems.toLocaleString("id-ID")} data)
      </p>

      <div className="flex items-center gap-1.5">
        {meta.hasPrevious ? (
          <Link
            href={buildPageHref(basePath, meta.page - 1, meta.preservedParams)}
            className="inline-flex h-8 items-center rounded-md border border-border bg-background px-3 font-medium text-foreground transition-colors hover:bg-muted"
          >
            Sebelumnya
          </Link>
        ) : (
          <span
            aria-disabled="true"
            className="inline-flex h-8 items-center rounded-md border border-border bg-muted/40 px-3 font-medium text-muted-foreground opacity-60"
          >
            Sebelumnya
          </span>
        )}

        <div className="hidden items-center gap-1 sm:flex">
          {visiblePages.map((pageNumber) => {
            const isCurrent = pageNumber === meta.page;
            return (
              <Link
                key={pageNumber}
                href={buildPageHref(basePath, pageNumber, meta.preservedParams)}
                aria-current={isCurrent ? "page" : undefined}
                className={cn(
                  "inline-flex h-8 min-w-8 items-center justify-center rounded-md border px-2.5 text-sm font-medium transition-colors",
                  isCurrent
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-foreground hover:bg-muted"
                )}
              >
                {pageNumber}
              </Link>
            );
          })}
        </div>

        {meta.hasNext ? (
          <Link
            href={buildPageHref(basePath, meta.page + 1, meta.preservedParams)}
            className="inline-flex h-8 items-center rounded-md border border-border bg-background px-3 font-medium text-foreground transition-colors hover:bg-muted"
          >
            Berikutnya
          </Link>
        ) : (
          <span
            aria-disabled="true"
            className="inline-flex h-8 items-center rounded-md border border-border bg-muted/40 px-3 font-medium text-muted-foreground opacity-60"
          >
            Berikutnya
          </span>
        )}
      </div>
    </nav>
  );
}
