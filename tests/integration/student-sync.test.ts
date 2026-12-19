import { describe, expect, it, vi } from "vitest";
import { Role, type PrismaClient } from "@prisma/client";
import {
  syncStudentRoster,
  type SyncSupabaseAuthAdmin,
} from "@/features/students/sync";

interface MockUserRecord {
  id: string;
  authUserId: string;
  name: string;
  username: string;
  email: string | null;
  authEmail: string;
  role: Role;
}

interface MockStudentRecord {
  id: string;
  userId: string;
  nim: string;
  faculty: string;
  studyProgram: string;
  entryYear: number | null;
  lastSyncedAt: Date | null;
}

function createInMemorySyncHarness(initial?: {
  users?: MockUserRecord[];
  students?: MockStudentRecord[];
  failUserCreateForNim?: string;
}) {
  const users: MockUserRecord[] = [...(initial?.users ?? [])];
  const students: MockStudentRecord[] = [...(initial?.students ?? [])];
  const syncRuns: Array<Record<string, unknown>> = [];
  const auditEntries: Array<Record<string, unknown>> = [];
  const deletedAuthUsers: string[] = [];
  let seq = 1;

  const tx = {
    user: {
      findUnique: vi.fn(
        async ({ where }: { where: { username?: string; authEmail?: string } }) => {
          if (where.username) {
            return users.find((u) => u.username === where.username) ?? null;
          }
          if (where.authEmail) {
            return users.find((u) => u.authEmail === where.authEmail) ?? null;
          }
          return null;
        }
      ),
      findFirst: vi.fn(
        async ({
          where,
        }: {
          where: { OR?: Array<{ email?: string; authEmail?: string }> };
        }) => {
          const clauses = where.OR ?? [];
          return (
            users.find((u) =>
              clauses.some(
                (c) =>
                  (c.email !== undefined && u.email === c.email) ||
                  (c.authEmail !== undefined && u.authEmail === c.authEmail)
              )
            ) ?? null
          );
        }
      ),
      create: vi.fn(async ({ data }: { data: Omit<MockUserRecord, "id"> }) => {
        if (
          initial?.failUserCreateForNim &&
          data.username === initial.failUserCreateForNim.toLowerCase()
        ) {
          throw new Error("Simulated DB failure");
        }
        const record: MockUserRecord = {
          id: `user-${seq++}`,
          ...data,
        };
        users.push(record);
        return record;
      }),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<MockUserRecord>;
        }) => {
          const target = users.find((u) => u.id === where.id);
          if (!target) throw new Error("User not found");
          Object.assign(target, data);
          return target;
        }
      ),
    },
    studentProfile: {
      findUnique: vi.fn(async ({ where }: { where: { nim: string } }) => {
        return students.find((s) => s.nim === where.nim) ?? null;
      }),
      create: vi.fn(
        async ({ data }: { data: Omit<MockStudentRecord, "id"> }) => {
          const record: MockStudentRecord = {
            id: `student-${seq++}`,
            ...data,
          };
          students.push(record);
          return record;
        }
      ),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<MockStudentRecord>;
        }) => {
          const target = students.find((s) => s.id === where.id);
          if (!target) throw new Error("StudentProfile not found");
          Object.assign(target, data);
          return target;
        }
      ),
    },
    studentSyncRun: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const id = `run-${seq++}`;
        syncRuns.push({ id, ...data });
        return { id };
      }),
    },
    auditLogEntry: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        auditEntries.push(data);
        return { id: `audit-${seq++}` };
      }),
    },
  };

  const prismaClient = {
    ...tx,
    $transaction: vi.fn(async <T>(fn: (client: typeof tx) => Promise<T>) =>
      fn(tx)
    ),
  } as unknown as PrismaClient;

  const authAdmin: SyncSupabaseAuthAdmin = {
    createUser: vi.fn(async () => ({
      data: { user: { id: `auth-${seq++}` } },
      error: null,
    })),
    deleteUser: vi.fn(async (id: string) => {
      deletedAuthUsers.push(id);
      return { error: null };
    }),
  };

  return {
    users,
    students,
    syncRuns,
    auditEntries,
    deletedAuthUsers,
    prismaClient,
    authAdmin,
  };
}

describe("Student roster CSV sync (US1)", () => {
  it("creates new students, updates existing students by NIM without overwriting username/email, skips conflicts, and never deletes absent students", async () => {
    const harness = createInMemorySyncHarness({
      users: [
        {
          id: "u-existing",
          authUserId: "auth-existing",
          name: "Old Name",
          username: "custom_student_user",
          email: "existing@ulm.ac.id",
          authEmail: "existing@ulm.ac.id",
          role: Role.student,
        },
        {
          id: "u-absent",
          authUserId: "auth-absent",
          name: "Absent Student",
          username: "2210817110099",
          email: null,
          authEmail: "nim-2210817110099@students.silk-ulm.invalid",
          role: Role.student,
        },
        {
          id: "u-org",
          authUserId: "auth-org",
          name: "BEM FT",
          username: "2410817110002",
          email: "org@ulm.ac.id",
          authEmail: "org@ulm.ac.id",
          role: Role.organization,
        },
      ],
      students: [
        {
          id: "s-existing",
          userId: "u-existing",
          nim: "2410817110001",
          faculty: "Old Faculty",
          studyProgram: "Old Program",
          entryYear: 2023,
          lastSyncedAt: null,
        },
        {
          id: "s-absent",
          userId: "u-absent",
          nim: "2210817110099",
          faculty: "FT",
          studyProgram: "TI",
          entryYear: 2022,
          lastSyncedAt: null,
        },
      ],
    });

    const csv = [
      "study_program,nim,name,faculty,email,entry_year",
      "Teknik Informatika,2410817110001,Updated Name,Fakultas Teknik,ignored-new@ulm.ac.id,2024",
      "Teknik Sipil,2410817110003,New Student,Fakultas Teknik,,2024",
      "Teknik Sipil,2410817110003,Dup In File,Fakultas Teknik,,2024",
      "Teknik Mesin,2410817110002,Collides With Org,Fakultas Teknik,,2024",
      "Teknik Mesin,2410817110004,Collides Email,Fakultas Teknik,org@ulm.ac.id,2024",
    ].join("\n");

    const result = await syncStudentRoster({
      csvContent: csv,
      fileName: "roster.csv",
      actor: { id: "admin-1", name: "Admin SILK" },
      deps: {
        prismaClient: harness.prismaClient,
        authAdmin: harness.authAdmin,
      },
    });

    expect(result.ok).toBe(true);
    expect(result.summary.created).toBe(1);
    expect(result.summary.updated).toBe(1);
    expect(result.summary.skipped).toBe(3);
    expect(result.summary.failed).toBe(0);
    expect(result.summary.conflicts).toHaveLength(3);

    // Existing student updated name/faculty/program/entryYear, kept username & email
    const updatedUser = harness.users.find((u) => u.id === "u-existing");
    expect(updatedUser?.name).toBe("Updated Name");
    expect(updatedUser?.username).toBe("custom_student_user");
    expect(updatedUser?.email).toBe("existing@ulm.ac.id");

    // New student received synthetic authEmail
    const createdUser = harness.users.find((u) => u.username === "2410817110003");
    expect(createdUser?.authEmail).toBe(
      "nim-2410817110003@students.silk-ulm.invalid"
    );

    // Absent student untouched
    expect(harness.users.some((u) => u.id === "u-absent")).toBe(true);

    // Sync run & audit recorded
    expect(harness.syncRuns).toHaveLength(1);
    expect(harness.auditEntries).toHaveLength(1);
    expect(harness.auditEntries[0]?.action).toBe("student_sync.completed");
  });

  it("compensates by deleting the Supabase Auth user if DB persistence fails", async () => {
    const harness = createInMemorySyncHarness({
      failUserCreateForNim: "2410817119999",
    });

    const csv = [
      "nim,name,email,faculty,study_program,entry_year",
      "2410817119999,Broken Student,,Fakultas Teknik,TI,2024",
    ].join("\n");

    const result = await syncStudentRoster({
      csvContent: csv,
      fileName: "broken.csv",
      actor: { id: "admin-1", name: "Admin SILK" },
      deps: {
        prismaClient: harness.prismaClient,
        authAdmin: harness.authAdmin,
      },
    });

    expect(result.ok).toBe(true);
    expect(result.summary.failed).toBe(1);
    expect(harness.deletedAuthUsers).toHaveLength(1);
  });

  it("rejects CSV missing required headers without mutating accounts", async () => {
    const harness = createInMemorySyncHarness();

    const result = await syncStudentRoster({
      csvContent: "nim,name\n2410817110001,Test",
      fileName: "bad-headers.csv",
      actor: { id: "admin-1", name: "Admin SILK" },
      deps: {
        prismaClient: harness.prismaClient,
        authAdmin: harness.authAdmin,
      },
    });

    expect(result.ok).toBe(false);
    expect(harness.users).toHaveLength(0);
    expect(harness.syncRuns).toHaveLength(1);
    expect(harness.auditEntries).toHaveLength(1);
  });
});
