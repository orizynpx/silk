import { z } from "zod";
import { optionalEmailSchema } from "@/lib/validation";

export const REQUIRED_ROSTER_HEADERS = [
  "nim",
  "name",
  "faculty",
  "study_program",
] as const;

export const OPTIONAL_ROSTER_HEADERS = ["email", "entry_year"] as const;

export const ALL_ROSTER_HEADERS = [
  "nim",
  "name",
  "email",
  "faculty",
  "study_program",
  "entry_year",
] as const;

export interface ParsedCsvRow {
  rowNumber: number;
  values: Record<string, string>;
  rawColumnCount: number;
}

export interface ParsedCsvDocument {
  headers: string[];
  rows: ParsedCsvRow[];
}

/**
 * In-memory RFC 4180 CSV parser with UTF-8 BOM stripping and quoted-field support.
 * Never touches local disk.
 */
export function parseCsv(content: string): string[][] {
  const cleaned = content.charCodeAt(0) === 0xfeff ? content.slice(1) : content;
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      if (currentField.length === 0) {
        inQuotes = true;
      } else {
        currentField += ch;
      }
    } else if (ch === ",") {
      currentRow.push(currentField);
      currentField = "";
    } else if (ch === "\r" && next === "\n") {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = "";
      i += 1;
    } else if (ch === "\n" || ch === "\r") {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = "";
    } else {
      currentField += ch;
    }
  }

  if (inQuotes) {
    throw new Error("Format CSV tidak valid: tanda kutip tidak ditutup.");
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  while (
    rows.length > 0 &&
    rows[rows.length - 1].every((cell) => cell.trim() === "")
  ) {
    rows.pop();
  }

  return rows;
}

/**
 * Parses CSV into header-mapped rows (header-order tolerant, normalized header names).
 * `rowNumber` is 1-based physical data row index (excluding the header line).
 */
export function parseCsvWithHeaders(content: string): ParsedCsvDocument {
  const matrix = parseCsv(content);
  if (matrix.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = matrix[0].map((header) => header.trim().toLowerCase());
  const rows: ParsedCsvRow[] = [];

  for (let i = 1; i < matrix.length; i += 1) {
    const cells = matrix[i];
    if (cells.every((cell) => cell.trim() === "")) {
      continue;
    }

    const values: Record<string, string> = {};
    for (let col = 0; col < headers.length; col += 1) {
      const headerName = headers[col];
      if (headerName && !(headerName in values)) {
        values[headerName] = cells[col] ?? "";
      }
    }

    rows.push({
      rowNumber: i,
      values,
      rawColumnCount: cells.length,
    });
  }

  return { headers, rows };
}

export function getMissingRosterHeaders(headers: readonly string[]): string[] {
  const normalized = new Set(headers.map((h) => h.trim().toLowerCase()));
  return REQUIRED_ROSTER_HEADERS.filter((req) => !normalized.has(req));
}

const optionalEntryYearSchema = z
  .string()
  .optional()
  .default("")
  .transform((raw) => raw.trim())
  .refine(
    (value) => {
      if (value === "") return true;
      if (!/^\d{4}$/.test(value)) return false;
      const year = Number.parseInt(value, 10);
      return Number.isInteger(year) && year >= 1900 && year <= 2100;
    },
    "Tahun masuk harus berupa angka antara 1900 hingga 2100."
  )
  .transform((value) => (value === "" ? null : Number.parseInt(value, 10)));

export const rosterRowSchema = z.object({
  nim: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 1, "NIM wajib diisi.")
    .refine((v) => v.length <= 15, "NIM maksimal 15 karakter."),
  name: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 1, "Nama wajib diisi.")
    .refine((v) => v.length <= 255, "Nama maksimal 255 karakter."),
  email: optionalEmailSchema,
  faculty: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 1, "Fakultas wajib diisi.")
    .refine((v) => v.length <= 100, "Fakultas maksimal 100 karakter."),
  studyProgram: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 1, "Program studi wajib diisi.")
    .refine((v) => v.length <= 100, "Program studi maksimal 100 karakter."),
  entryYear: optionalEntryYearSchema,
});

export type RosterRow = z.infer<typeof rosterRowSchema>;

export function parseRosterRow(values: Record<string, string>) {
  return rosterRowSchema.safeParse({
    nim: values.nim ?? "",
    name: values.name ?? "",
    email: values.email ?? "",
    faculty: values.faculty ?? "",
    studyProgram: values.study_program ?? "",
    entryYear: values.entry_year ?? "",
  });
}
