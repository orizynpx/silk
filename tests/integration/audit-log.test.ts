import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { AUDIT_ACTIONS, AUDIT_ACTION_LABELS } from "@/lib/domain/audit";
import { getAdminAuditLog } from "@/features/admin/audit-queries";

describe("Append-only audit log coverage & pagination (US18, T125)", () => {
  it("maps every required audit action code to an Indonesian label and verifies migration append-only trigger", () => {
    const allCodes = Object.values(AUDIT_ACTIONS);
    expect(allCodes).toHaveLength(14);

    for (const code of allCodes) {
      expect(AUDIT_ACTION_LABELS[code]).toBeTruthy();
      expect(AUDIT_ACTION_LABELS[code]).not.toBe(code);
    }

    const migrationSql = readFileSync(
      path.join(
        process.cwd(),
        "prisma",
        "migrations",
        "20261219000000_init",
        "migration.sql"
      ),
      "utf8"
    );
    expect(migrationSql).toContain("audit_log_entries_append_only_trg");
    expect(migrationSql).toContain("BEFORE UPDATE OR DELETE ON \"audit_log_entries\"");
  });

  it("verifies every mutating flow emits its required audit action code", () => {
    const root = process.cwd();
    const sources: Record<string, string> = {
      verification: readFileSync(
        path.join(root, "src/features/organizations/verification.ts"),
        "utf8"
      ),
      skills: readFileSync(
        path.join(root, "src/features/skills/actions.ts"),
        "utf8"
      ),
      adminActions: readFileSync(
        path.join(root, "src/features/admin/actions.ts"),
        "utf8"
      ),
      deleteUser: readFileSync(
        path.join(root, "src/features/admin/delete-user.ts"),
        "utf8"
      ),
      deleteEvent: readFileSync(
        path.join(root, "src/features/events/delete.ts"),
        "utf8"
      ),
      deleteVacancy: readFileSync(
        path.join(root, "src/features/vacancies/delete.ts"),
        "utf8"
      ),
      passwordReset: readFileSync(
        path.join(root, "src/lib/domain/password-reset.ts"),
        "utf8"
      ),
      studentSync: readFileSync(
        path.join(root, "src/features/students/sync.ts"),
        "utf8"
      ),
      applicationService: readFileSync(
        path.join(root, "src/features/applications/service.ts"),
        "utf8"
      ),
    };

    expect(sources.verification).toContain("ORGANIZATION_APPROVED");
    expect(sources.verification).toContain("ORGANIZATION_REJECTED");
    expect(sources.verification).toContain("ORGANIZATION_OFFICIAL_GRANTED");
    expect(sources.verification).toContain("ORGANIZATION_OFFICIAL_REVOKED");
    expect(sources.skills).toContain("SKILL_BLACKLISTED");
    expect(sources.skills).toContain("SKILL_UNBLACKLISTED");
    expect(sources.adminActions).toContain("USER_BLOCKED");
    expect(sources.adminActions).toContain("USER_UNBLOCKED");
    expect(sources.deleteUser).toContain("USER_DELETED");
    expect(sources.deleteEvent).toContain("EVENT_DELETED");
    expect(sources.deleteVacancy).toContain("VACANCY_DELETED");
    expect(sources.passwordReset).toContain("password_link.issued");
    expect(sources.studentSync).toContain("student_sync.completed");
    expect(sources.applicationService).toContain("APPLICATION_UPDATED");
  });

  it("queries audit log newest-first paginated 10 per page", async () => {
    const findManyMock = vi.fn(async () => [
      {
        id: "log-2",
        actorId: "admin-1",
        actorName: "Admin SILK",
        action: AUDIT_ACTIONS.USER_BLOCKED,
        targetType: "user",
        targetId: "u-1",
        metadata: { reason: "Spam" },
        createdAt: new Date("2026-12-20T05:00:00.000Z"),
      },
    ]);

    const db = {
      auditLogEntry: {
        count: vi.fn(async () => 15),
        findMany: findManyMock,
      },
    } as unknown as PrismaClient;

    const result = await getAdminAuditLog({
      requestedPage: 1,
      prismaClient: db,
    });

    expect(findManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip: 0,
        take: 10,
      })
    );
    expect(result.meta.totalPages).toBe(2);
    expect(result.items[0]?.actionLabel).toBe("Pengguna dinonaktifkan");
  });
});
