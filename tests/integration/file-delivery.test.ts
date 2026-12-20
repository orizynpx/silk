import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { Role } from "@prisma/client";
import {
  PRIVATE_NO_STORE_CACHE_CONTROL,
  buildContentDispositionAttachment,
  canAccessApplicationFiles,
} from "@/features/files/authorization";
import { buildZipArchive } from "@/features/files/zip";
import { removeStorageObjectsBestEffort } from "@/lib/storage";

describe("Private file delivery authorization, RFC 5987 headers, ZIP builder, and storage safety (US19, T129)", () => {
  it("authorizes applicant, owning-event organizers, and admin while refusing unrelated users", () => {
    const base = {
      applicantId: "student-applicant",
      eventOrganizerUserIds: ["creator-1", "owner-1", "manager-1"],
    };

    expect(
      canAccessApplicationFiles({
        ...base,
        actorId: "student-applicant",
        actorRole: Role.student,
      })
    ).toBe(true);

    expect(
      canAccessApplicationFiles({
        ...base,
        actorId: "manager-1",
        actorRole: Role.student,
      })
    ).toBe(true);

    expect(
      canAccessApplicationFiles({
        ...base,
        actorId: "admin-1",
        actorRole: Role.admin,
      })
    ).toBe(true);

    expect(
      canAccessApplicationFiles({
        ...base,
        actorId: "unrelated-student",
        actorRole: Role.student,
      })
    ).toBe(false);
  });

  it("encodes unusual/Unicode filenames per RFC 5987 and sets private no-store caching", () => {
    const header = buildContentDispositionAttachment(
      "CV Lamaran — Budi (2026) final!.pdf"
    );
    expect(header).toContain("attachment;");
    expect(header).toContain("filename*=UTF-8''");
    expect(header).toContain(encodeURIComponent("CV Lamaran"));
    expect(PRIVATE_NO_STORE_CACHE_CONTROL).toBe("private, no-store");
  });

  it("builds a valid ZIP archive preserving filenames and deduplicating collisions", () => {
    const zip = buildZipArchive([
      { filename: "CV.pdf", data: new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]) },
      { filename: "CV.pdf", data: new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]) },
    ]);

    // ZIP local file header magic PK\x03\x04
    expect(zip[0]).toBe(0x50);
    expect(zip[1]).toBe(0x4b);
    expect(zip[2]).toBe(0x03);
    expect(zip[3]).toBe(0x04);

    const decoded = new TextDecoder().decode(zip);
    expect(decoded).toContain("CV.pdf");
    expect(decoded).toContain("CV (2).pdf");
  });

  it("never exposes public Storage URLs in file delivery routes and logs cleanup errors best-effort", async () => {
    const root = process.cwd();
    const routeFiles = [
      "src/app/api/files/attachments/[attachmentId]/route.ts",
      "src/app/api/applications/[applicationId]/download/route.ts",
      "src/app/api/files/avatars/[userId]/route.ts",
    ];

    for (const rel of routeFiles) {
      const src = readFileSync(path.join(root, rel), "utf8");
      expect(src).not.toContain("getPublicUrl");
      expect(src).not.toContain("createSignedUrl");
      expect(src).toContain("PRIVATE_NO_STORE_CACHE_CONTROL");
    }

    // Best-effort cleanup never throws even when Supabase env is absent
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(
      removeStorageObjectsBestEffort("application-attachments", [
        "application-attachments/u1/missing.pdf",
      ])
    ).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});
