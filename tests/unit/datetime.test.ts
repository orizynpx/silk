import { describe, expect, it } from "vitest";
import {
  DEFAULT_TIMEZONE,
  formatDateTimeId,
  formatNumberId,
  getJakartaTodayDateString,
  getTimezoneLabel,
  isDateOnOrAfterJakartaToday,
  isValidIanaTimeZone,
  wallTimeToUtc,
} from "@/lib/datetime";

describe("datetime helper", () => {
  it("resolves Indonesian timezone labels and validates IANA names", () => {
    expect(DEFAULT_TIMEZONE).toBe("Asia/Jakarta");
    expect(getTimezoneLabel("Asia/Jakarta")).toBe("WIB");
    expect(getTimezoneLabel("Asia/Makassar")).toBe("WITA");
    expect(getTimezoneLabel("Asia/Jayapura")).toBe("WIT");
    expect(getTimezoneLabel(undefined)).toBe("WIB");

    expect(isValidIanaTimeZone("Asia/Jakarta")).toBe(true);
    expect(isValidIanaTimeZone("Invalid/Zone")).toBe(false);
  });

  it("computes Asia/Jakarta today accurately across UTC midnight boundaries", () => {
    // 2026-12-19 18:30 UTC is already 2026-12-20 01:30 WIB
    const utcEvening = new Date("2026-12-19T18:30:00.000Z");
    expect(getJakartaTodayDateString(utcEvening)).toBe("2026-12-20");
    expect(isDateOnOrAfterJakartaToday("2026-12-20", utcEvening)).toBe(true);
    expect(isDateOnOrAfterJakartaToday("2026-12-19", utcEvening)).toBe(false);
  });

  it("converts IANA wall-clock time to exact UTC Date", () => {
    // 2026-12-20 14:30 WIB (UTC+7) == 2026-12-20T07:30:00.000Z
    const wibUtc = wallTimeToUtc("2026-12-20T14:30", "Asia/Jakarta");
    expect(wibUtc.toISOString()).toBe("2026-12-20T07:30:00.000Z");

    // 2026-12-20 14:30 WITA (UTC+8) == 2026-12-20T06:30:00.000Z
    const witaUtc = wallTimeToUtc("2026-12-20T14:30", "Asia/Makassar");
    expect(witaUtc.toISOString()).toBe("2026-12-20T06:30:00.000Z");
  });

  it("formats Indonesian timestamps with WIB label and id-ID numbers", () => {
    const dt = new Date("2026-12-20T07:30:00.000Z");
    const formatted = formatDateTimeId(dt, "Asia/Jakarta");
    expect(formatted).toContain("WIB");
    expect(formatted).toContain("2026");

    expect(formatNumberId(12500)).toBe("12.500");
  });
});
