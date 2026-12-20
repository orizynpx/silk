export const DEFAULT_TIMEZONE = "Asia/Jakarta";

const INDONESIAN_TIMEZONE_LABELS: Record<string, string> = {
  "Asia/Jakarta": "WIB",
  "Asia/Pontianak": "WIB",
  "Asia/Makassar": "WITA",
  "Asia/Jayapura": "WIT",
};

export function getTimezoneLabel(timeZone?: string | null): string {
  const tz = timeZone?.trim() || DEFAULT_TIMEZONE;
  return INDONESIAN_TIMEZONE_LABELS[tz] ?? tz;
}

export function isValidIanaTimeZone(timeZone: string): boolean {
  const trimmed = timeZone.trim();
  if (!trimmed) return false;
  try {
    new Intl.DateTimeFormat("id-ID", { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

function getDatePartsInTimeZone(
  date: Date,
  timeZone: string
): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes): number => {
    const raw = parts.find((p) => p.type === type)?.value ?? "0";
    return Number.parseInt(raw, 10);
  };

  return {
    year: pick("year"),
    month: pick("month"),
    day: pick("day"),
    hour: pick("hour"),
    minute: pick("minute"),
    second: pick("second"),
  };
}

/**
 * Returns today's calendar date string ("YYYY-MM-DD") in Asia/Jakarta (WIB).
 */
export function getJakartaTodayDateString(now: Date = new Date()): string {
  const { year, month, day } = getDatePartsInTimeZone(now, DEFAULT_TIMEZONE);
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

/**
 * Returns today's calendar date in Asia/Jakarta normalized to UTC midnight
 * for comparing against Postgres `@db.Date` values.
 */
export function getJakartaTodayDate(now: Date = new Date()): Date {
  const { year, month, day } = getDatePartsInTimeZone(now, DEFAULT_TIMEZONE);
  return new Date(Date.UTC(year, month - 1, day));
}

/**
 * Checks whether a calendar date (`Date` from `@db.Date` or `"YYYY-MM-DD"`)
 * is on or after today's date in `Asia/Jakarta`.
 */
export function isDateOnOrAfterJakartaToday(
  dateInput: Date | string,
  now: Date = new Date()
): boolean {
  const todayStr = getJakartaTodayDateString(now);

  if (typeof dateInput === "string") {
    const trimmed = dateInput.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return false;
    }
    return trimmed >= todayStr;
  }

  if (Number.isNaN(dateInput.getTime())) {
    return false;
  }

  const y = dateInput.getUTCFullYear();
  const m = String(dateInput.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dateInput.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}` >= todayStr;
}

/**
 * Converts a wall-clock datetime string ("YYYY-MM-DDTHH:mm" or "YYYY-MM-DD HH:mm[:ss]")
 * in a valid IANA timezone (default Asia/Jakarta) into an exact UTC Date.
 */
export function wallTimeToUtc(
  wallTime: string,
  timeZone: string = DEFAULT_TIMEZONE
): Date {
  if (!isValidIanaTimeZone(timeZone)) {
    throw new Error(`Zona waktu tidak valid: ${timeZone}`);
  }

  const match = wallTime
    .trim()
    .match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/);

  if (!match) {
    throw new Error("Format tanggal dan waktu tidak valid.");
  }

  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  const hour = Number.parseInt(match[4], 10);
  const minute = Number.parseInt(match[5], 10);
  const second = match[6] ? Number.parseInt(match[6], 10) : 0;

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    throw new Error("Nilai tanggal atau waktu tidak valid.");
  }

  const targetUtcGuess = Date.UTC(year, month - 1, day, hour, minute, second);
  // Two-pass offset refinement handles DST transitions accurately.
  let utcMs = targetUtcGuess;
  for (let pass = 0; pass < 2; pass += 1) {
    const rendered = getDatePartsInTimeZone(new Date(utcMs), timeZone);
    const renderedAsUtc = Date.UTC(
      rendered.year,
      rendered.month - 1,
      rendered.day,
      rendered.hour,
      rendered.minute,
      rendered.second
    );
    const offsetMs = renderedAsUtc - utcMs;
    utcMs = targetUtcGuess - offsetMs;
  }

  return new Date(utcMs);
}

/**
 * Formats a date in Indonesian (`id-ID`) using the specified timezone (default Asia/Jakarta).
 */
export function formatDateId(
  input: Date | string,
  timeZone: string = DEFAULT_TIMEZONE
): string {
  const date = typeof input === "string" ? new Date(input) : input;
  const tz = isValidIanaTimeZone(timeZone) ? timeZone : DEFAULT_TIMEZONE;
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: tz,
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

/**
 * Formats a date-only (`@db.Date`) value in Indonesian (`id-ID`) without timezone shift.
 */
export function formatCalendarDateId(input: Date | string): string {
  const date =
    typeof input === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())
      ? new Date(`${input.trim()}T00:00:00.000Z`)
      : typeof input === "string"
        ? new Date(input)
        : input;

  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

/**
 * Formats a timestamp in Indonesian (`id-ID`) with explicit timezone label (default WIB).
 */
export function formatDateTimeId(
  input: Date | string,
  timeZone: string = DEFAULT_TIMEZONE
): string {
  const date = typeof input === "string" ? new Date(input) : input;
  const tz = isValidIanaTimeZone(timeZone) ? timeZone : DEFAULT_TIMEZONE;
  const formatted = new Intl.DateTimeFormat("id-ID", {
    timeZone: tz,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);

  return `${formatted} ${getTimezoneLabel(tz)}`;
}

/**
 * Formats a number using Indonesian locale separators (`id-ID`).
 */
export function formatNumberId(value: number): string {
  return new Intl.NumberFormat("id-ID").format(value);
}
