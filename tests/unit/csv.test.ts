import { describe, expect, it } from "vitest";
import {
  getMissingRosterHeaders,
  parseCsv,
  parseCsvWithHeaders,
  parseRosterRow,
} from "@/lib/csv";

describe("in-memory CSV parser and roster helpers", () => {
  it("strips UTF-8 BOM, supports quoted commas/escaped quotes, and tolerates header order", () => {
    const csv =
      '\uFEFFstudy_program,name,nim,faculty,email,entry_year\r\n"Teknik Informatika","Budi, ""Santoso""",2410817110001,Fakultas Teknik,BUDI@ULM.AC.ID,2024\r\n';

    const doc = parseCsvWithHeaders(csv);
    expect(getMissingRosterHeaders(doc.headers)).toEqual([]);
    expect(doc.rows).toHaveLength(1);
    expect(doc.rows[0]?.rowNumber).toBe(1);

    const parsed = parseRosterRow(doc.rows[0]!.values);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data).toEqual({
        nim: "2410817110001",
        name: 'Budi, "Santoso"',
        email: "budi@ulm.ac.id",
        faculty: "Fakultas Teknik",
        studyProgram: "Teknik Informatika",
        entryYear: 2024,
      });
    }
  });

  it("detects missing required headers and rejects unclosed quotes", () => {
    expect(getMissingRosterHeaders(["nim", "name"])).toEqual([
      "faculty",
      "study_program",
    ]);

    expect(() => parseCsv('nim,name\n123,"unclosed')).toThrow();
  });

  it("rejects out-of-range entry_year and invalid email", () => {
    const badYear = parseRosterRow({
      nim: "2410817110002",
      name: "Ani",
      faculty: "FT",
      study_program: "TI",
      entry_year: "1899",
    });
    expect(badYear.success).toBe(false);

    const badEmail = parseRosterRow({
      nim: "2410817110002",
      name: "Ani",
      email: "not-an-email",
      faculty: "FT",
      study_program: "TI",
    });
    expect(badEmail.success).toBe(false);
  });
});
