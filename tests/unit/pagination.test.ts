import { describe, expect, it } from "vitest";
import {
  PAGE_SIZE,
  buildPageHref,
  buildPaginationMeta,
  parsePageParam,
} from "@/lib/domain/pagination";

describe("pagination domain helper", () => {
  it("uses PAGE_SIZE = 10 and parses invalid page params safely to 1", () => {
    expect(PAGE_SIZE).toBe(10);
    expect(parsePageParam(undefined)).toBe(1);
    expect(parsePageParam("")).toBe(1);
    expect(parsePageParam("0")).toBe(1);
    expect(parsePageParam("-5")).toBe(1);
    expect(parsePageParam("abc")).toBe(1);
    expect(parsePageParam("3.5")).toBe(1);
    expect(parsePageParam("3")).toBe(3);
    expect(parsePageParam(["4", "9"])).toBe(4);
  });

  it("clamps out-of-range page numbers and handles empty totals safely", () => {
    const empty = buildPaginationMeta({ requestedPage: 5, totalItems: 0 });
    expect(empty.page).toBe(1);
    expect(empty.totalPages).toBe(1);
    expect(empty.skip).toBe(0);
    expect(empty.hasPrevious).toBe(false);
    expect(empty.hasNext).toBe(false);

    const clamped = buildPaginationMeta({ requestedPage: 99, totalItems: 25 });
    expect(clamped.page).toBe(3);
    expect(clamped.totalPages).toBe(3);
    expect(clamped.skip).toBe(20);
    expect(clamped.take).toBe(10);
    expect(clamped.hasPrevious).toBe(true);
    expect(clamped.hasNext).toBe(false);
  });

  it("builds filter-preserving URLs including repeatable array params", () => {
    const meta = buildPaginationMeta({
      requestedPage: 1,
      totalItems: 30,
      searchParams: {
        q: "desain",
        skills: ["s1", "s2"],
        resmi: "1",
        page: "1",
      },
    });

    const page2 = buildPageHref("/student/explore", 2, meta.preservedParams);
    expect(page2).toContain("q=desain");
    expect(page2).toContain("skills=s1");
    expect(page2).toContain("skills=s2");
    expect(page2).toContain("resmi=1");
    expect(page2).toContain("page=2");

    const page1 = buildPageHref("/student/explore", 1, meta.preservedParams);
    expect(page1).not.toContain("page=");
  });
});
