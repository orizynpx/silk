export const PAGE_SIZE = 10;

export type SearchParamRecord = Record<
  string,
  string | string[] | undefined
>;

export interface PaginationMeta {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  skip: number;
  take: number;
  hasPrevious: boolean;
  hasNext: boolean;
  preservedParams: Record<string, string | string[]>;
}

/**
 * Parses a raw `page` search parameter into a positive integer >= 1.
 * Invalid, non-numeric, zero, or negative inputs resolve safely to 1.
 */
export function parsePageParam(raw: string | string[] | undefined): number {
  const first = Array.isArray(raw) ? raw[0] : raw;
  if (!first) return 1;
  const trimmed = first.trim();
  if (!/^\d+$/.test(trimmed)) return 1;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 1) return 1;
  return parsed;
}

/**
 * Extracts filter search params (excluding `page`) so pagination links preserve filters.
 */
export function extractPreservedParams(
  searchParams?: SearchParamRecord
): Record<string, string | string[]> {
  if (!searchParams) return {};
  const preserved: Record<string, string | string[]> = {};

  for (const [key, value] of Object.entries(searchParams)) {
    if (key === "page" || value === undefined) continue;
    if (Array.isArray(value)) {
      const cleaned = value.filter((v) => v.length > 0);
      if (cleaned.length > 0) {
        preserved[key] = cleaned;
      }
    } else if (value.length > 0) {
      preserved[key] = value;
    }
  }

  return preserved;
}

/**
 * Computes clamped pagination metadata for a collection of `totalItems`.
 * Out-of-range page numbers clamp to `totalPages` (or page 1 when totalItems is 0).
 */
export function buildPaginationMeta(params: {
  requestedPage: number;
  totalItems: number;
  pageSize?: number;
  searchParams?: SearchParamRecord;
}): PaginationMeta {
  const pageSize =
    params.pageSize && params.pageSize > 0 ? params.pageSize : PAGE_SIZE;
  const totalItems = Math.max(0, Math.floor(params.totalItems));
  const totalPages = totalItems === 0 ? 1 : Math.ceil(totalItems / pageSize);
  const safeRequested =
    Number.isFinite(params.requestedPage) && params.requestedPage >= 1
      ? Math.floor(params.requestedPage)
      : 1;
  const page = Math.min(safeRequested, totalPages);

  return {
    page,
    pageSize,
    totalItems,
    totalPages,
    skip: (page - 1) * pageSize,
    take: pageSize,
    hasPrevious: page > 1,
    hasNext: page < totalPages,
    preservedParams: extractPreservedParams(params.searchParams),
  };
}

/**
 * Builds a URL for a target page while preserving all non-page filter parameters.
 */
export function buildPageHref(
  basePath: string,
  targetPage: number,
  preservedParams: Record<string, string | string[]> = {}
): string {
  const qs = new URLSearchParams();

  for (const [key, value] of Object.entries(preservedParams)) {
    if (key === "page") continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item.length > 0) {
          qs.append(key, item);
        }
      }
    } else if (value.length > 0) {
      qs.set(key, value);
    }
  }

  const clampedPage = Math.max(1, Math.floor(targetPage));
  if (clampedPage > 1) {
    qs.set("page", String(clampedPage));
  }

  const query = qs.toString();
  return query ? `${basePath}?${query}` : basePath;
}
