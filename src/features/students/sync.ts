import { Prisma, Role, type PrismaClient } from "@prisma/client";
import { prisma as defaultPrisma } from "@/lib/prisma";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  REQUIRED_ROSTER_HEADERS,
  buildSyntheticStudentAuthEmail,
  normalizeRosterIdentifier,
  studentRosterRowSchema,
  type StudentSyncConflict,
  type StudentSyncSummary,
} from "@/features/students/schemas";

export interface SyncActor {
  id: string;
  name: string;
}

export interface SyncSupabaseAuthAdmin {
  createUser(params: {
    email: string;
    email_confirm: boolean;
    user_metadata?: Record<string, unknown>;
  }): Promise<{
    data: { user: { id: string } | null };
    error: { message: string } | null;
  }>;
  deleteUser(
    id: string
  ): Promise<{ error: { message: string } | null }>;
}

export interface SyncDependencies {
  prismaClient?: PrismaClient;
  authAdmin?: SyncSupabaseAuthAdmin;
}

export type SyncExecutionResult =
  | { ok: true; summary: StudentSyncSummary }
  | { ok: false; error: string; summary: StudentSyncSummary };

/**
 * In-memory RFC 4180 CSV parser with UTF-8 BOM tolerance.
 */
export function parseCsvMatrix(content: string): string[][] {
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

  // Drop trailing completely empty lines
  while (
    rows.length > 0 &&
    rows[rows.length - 1].every((cell) => cell.trim() === "")
  ) {
    rows.pop();
  }

  return rows;
}

async function persistSyncRunAndAudit(
  db: PrismaClient,
  params: {
    actor: SyncActor;
    fileName: string | null;
    startedAt: Date;
    completedAt: Date;
    createdCount: number;
    updatedCount: number;
    skippedCount: number;
    failedCount: number;
    conflicts: StudentSyncConflict[];
  }
): Promise<string> {
  const conflictsJson = params.conflicts as unknown as Prisma.InputJsonValue;

  const run = await db.$transaction(async (tx) => {
    const createdRun = await tx.studentSyncRun.create({
      data: {
        actorId: params.actor.id,
        actorName: params.actor.name,
        fileName: params.fileName,
        startedAt: params.startedAt,
        completedAt: params.completedAt,
        createdCount: params.createdCount,
        updatedCount: params.updatedCount,
        skippedCount: params.skippedCount,
        failedCount: params.failedCount,
        conflicts: conflictsJson,
      },
      select: { id: true },
    });

    await tx.auditLogEntry.create({
      data: {
        actorId: params.actor.id,
        actorName: params.actor.name,
        action: "student_sync.completed",
        targetType: "student_sync",
        targetId: createdRun.id,
        metadata: {
          fileName: params.fileName,
          createdCount: params.createdCount,
          updatedCount: params.updatedCount,
          skippedCount: params.skippedCount,
          failedCount: params.failedCount,
          conflictCount: params.conflicts.length,
        },
      },
    });

    return createdRun;
  });

  return run.id;
}

export async function syncStudentRoster(params: {
  csvContent: string;
  fileName: string | null;
  actor: SyncActor;
  deps?: SyncDependencies;
}): Promise<SyncExecutionResult> {
  const db = params.deps?.prismaClient ?? defaultPrisma;
  const authAdmin: SyncSupabaseAuthAdmin =
    params.deps?.authAdmin ?? createSupabaseAdminClient().auth.admin;

  const startedAt = new Date();
  const conflicts: StudentSyncConflict[] = [];

  let matrix: string[][];
  try {
    matrix = parseCsvMatrix(params.csvContent);
  } catch (err) {
    const reason =
      err instanceof Error
        ? err.message
        : "File CSV tidak dapat dibaca atau rusak.";
    conflicts.push({ rowNumber: 0, reason });
    const runId = await persistSyncRunAndAudit(db, {
      actor: params.actor,
      fileName: params.fileName,
      startedAt,
      completedAt: new Date(),
      createdCount: 0,
      updatedCount: 0,
      skippedCount: 0,
      failedCount: 1,
      conflicts,
    });
    return {
      ok: false,
      error: reason,
      summary: {
        runId,
        created: 0,
        updated: 0,
        skipped: 0,
        failed: 1,
        conflicts,
      },
    };
  }

  if (matrix.length === 0) {
    const reason = "File CSV kosong. Pastikan header dan data mahasiswa tersedia.";
    conflicts.push({ rowNumber: 0, reason });
    const runId = await persistSyncRunAndAudit(db, {
      actor: params.actor,
      fileName: params.fileName,
      startedAt,
      completedAt: new Date(),
      createdCount: 0,
      updatedCount: 0,
      skippedCount: 0,
      failedCount: 1,
      conflicts,
    });
    return {
      ok: false,
      error: reason,
      summary: {
        runId,
        created: 0,
        updated: 0,
        skipped: 0,
        failed: 1,
        conflicts,
      },
    };
  }

  const rawHeaders = matrix[0].map((h) => h.trim().toLowerCase());
  const headerIndex = new Map<string, number>();
  for (let i = 0; i < rawHeaders.length; i += 1) {
    const name = rawHeaders[i];
    if (name && !headerIndex.has(name)) {
      headerIndex.set(name, i);
    }
  }

  const missingHeaders = REQUIRED_ROSTER_HEADERS.filter(
    (req) => !headerIndex.has(req)
  );
  if (missingHeaders.length > 0) {
    const reason = `Header CSV wajib tidak lengkap: ${missingHeaders.join(", ")}.`;
    conflicts.push({ rowNumber: 0, reason });
    const runId = await persistSyncRunAndAudit(db, {
      actor: params.actor,
      fileName: params.fileName,
      startedAt,
      completedAt: new Date(),
      createdCount: 0,
      updatedCount: 0,
      skippedCount: 0,
      failedCount: 1,
      conflicts,
    });
    return {
      ok: false,
      error: reason,
      summary: {
        runId,
        created: 0,
        updated: 0,
        skipped: 0,
        failed: 1,
        conflicts,
      },
    };
  }

  const dataRows = matrix.slice(1);
  let createdCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  const seenNims = new Set<string>();
  const seenEmails = new Set<string>();
  const expectedColumnCount = rawHeaders.length;

  for (let i = 0; i < dataRows.length; i += 1) {
    const rowNumber = i + 1;
    const cells = dataRows[i];

    // Skip blank lines in the middle of the file
    if (cells.every((cell) => cell.trim() === "")) {
      continue;
    }

    if (cells.length > expectedColumnCount) {
      skippedCount += 1;
      conflicts.push({
        rowNumber,
        reason: "Jumlah kolom pada baris melebihi jumlah header CSV.",
      });
      continue;
    }

    const getCell = (col: string): string => {
      const idx = headerIndex.get(col);
      if (idx === undefined) return "";
      return cells[idx] ?? "";
    };

    const parsed = studentRosterRowSchema.safeParse({
      nim: getCell("nim"),
      name: getCell("name"),
      email: getCell("email"),
      faculty: getCell("faculty"),
      studyProgram: getCell("study_program"),
      entryYear: getCell("entry_year"),
    });

    if (!parsed.success) {
      skippedCount += 1;
      const firstIssue =
        parsed.error.issues[0]?.message ?? "Data baris tidak valid.";
      conflicts.push({ rowNumber, reason: firstIssue });
      continue;
    }

    const row = parsed.data;
    const normalizedNim = normalizeRosterIdentifier(row.nim);

    if (seenNims.has(normalizedNim)) {
      skippedCount += 1;
      conflicts.push({
        rowNumber,
        reason: `NIM "${row.nim}" duplikat dengan baris sebelumnya dalam file CSV.`,
      });
      continue;
    }

    if (row.email && seenEmails.has(row.email)) {
      skippedCount += 1;
      conflicts.push({
        rowNumber,
        reason: `Email "${row.email}" duplikat dengan baris sebelumnya dalam file CSV.`,
      });
      continue;
    }

    try {
      const existingStudent = await db.studentProfile.findUnique({
        where: { nim: row.nim },
        select: {
          id: true,
          userId: true,
          nim: true,
          entryYear: true,
        },
      });

      if (existingStudent) {
        // Check if row email belongs to a DIFFERENT account
        if (row.email) {
          const emailOwner = await db.user.findFirst({
            where: {
              OR: [{ email: row.email }, { authEmail: row.email }],
            },
            select: { id: true },
          });
          if (emailOwner && emailOwner.id !== existingStudent.userId) {
            skippedCount += 1;
            conflicts.push({
              rowNumber,
              reason: `Email "${row.email}" sudah digunakan oleh akun lain.`,
            });
            continue;
          }
        }

        const syncedAt = new Date();
        await db.$transaction(async (tx) => {
          await tx.user.update({
            where: { id: existingStudent.userId },
            data: { name: row.name },
          });

          await tx.studentProfile.update({
            where: { id: existingStudent.id },
            data: {
              faculty: row.faculty,
              studyProgram: row.studyProgram,
              ...(row.entryYear !== null ? { entryYear: row.entryYear } : {}),
              lastSyncedAt: syncedAt,
            },
          });
        });

        seenNims.add(normalizedNim);
        if (row.email) seenEmails.add(row.email);
        updatedCount += 1;
        continue;
      }

      // New student: check collisions with ANY existing account (username or email)
      const usernameCollision = await db.user.findUnique({
        where: { username: normalizedNim },
        select: { id: true, role: true },
      });
      if (usernameCollision) {
        skippedCount += 1;
        conflicts.push({
          rowNumber,
          reason: `NIM "${row.nim}" bertabrakan dengan username akun yang sudah ada.`,
        });
        continue;
      }

      if (row.email) {
        const emailCollision = await db.user.findFirst({
          where: {
            OR: [{ email: row.email }, { authEmail: row.email }],
          },
          select: { id: true },
        });
        if (emailCollision) {
          skippedCount += 1;
          conflicts.push({
            rowNumber,
            reason: `Email "${row.email}" sudah digunakan oleh akun lain.`,
          });
          continue;
        }
      }

      const authEmail = buildSyntheticStudentAuthEmail(row.nim);
      const authEmailCollision = await db.user.findUnique({
        where: { authEmail },
        select: { id: true },
      });
      if (authEmailCollision) {
        skippedCount += 1;
        conflicts.push({
          rowNumber,
          reason: `NIM "${row.nim}" bertabrakan dengan identitas autentikasi akun yang sudah ada.`,
        });
        continue;
      }

      const { data: createdAuth, error: authError } =
        await authAdmin.createUser({
          email: authEmail,
          email_confirm: true,
          user_metadata: {
            role: Role.student,
            username: normalizedNim,
          },
        });

      if (authError || !createdAuth.user) {
        failedCount += 1;
        conflicts.push({
          rowNumber,
          reason: `Gagal membuat akun autentikasi untuk NIM "${row.nim}".`,
        });
        continue;
      }

      const authUserId = createdAuth.user.id;
      const syncedAt = new Date();

      try {
        await db.$transaction(async (tx) => {
          const createdUser = await tx.user.create({
            data: {
              authUserId,
              name: row.name,
              username: normalizedNim,
              email: row.email,
              authEmail,
              role: Role.student,
            },
            select: { id: true },
          });

          await tx.studentProfile.create({
            data: {
              userId: createdUser.id,
              nim: row.nim,
              faculty: row.faculty,
              studyProgram: row.studyProgram,
              entryYear: row.entryYear,
              lastSyncedAt: syncedAt,
            },
          });
        });

        seenNims.add(normalizedNim);
        if (row.email) seenEmails.add(row.email);
        createdCount += 1;
      } catch {
        // Compensate Supabase Auth user if DB insert fails
        await authAdmin.deleteUser(authUserId).catch(() => {});
        failedCount += 1;
        conflicts.push({
          rowNumber,
          reason: `Gagal menyimpan data mahasiswa untuk NIM "${row.nim}".`,
        });
      }
    } catch {
      failedCount += 1;
      conflicts.push({
        rowNumber,
        reason: `Terjadi kesalahan saat memproses baris untuk NIM "${row.nim}".`,
      });
    }
  }

  const runId = await persistSyncRunAndAudit(db, {
    actor: params.actor,
    fileName: params.fileName,
    startedAt,
    completedAt: new Date(),
    createdCount,
    updatedCount,
    skippedCount,
    failedCount,
    conflicts,
  });

  return {
    ok: true,
    summary: {
      runId,
      created: createdCount,
      updated: updatedCount,
      skipped: skippedCount,
      failed: failedCount,
      conflicts,
    },
  };
}
