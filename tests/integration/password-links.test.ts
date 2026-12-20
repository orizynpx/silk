import { describe, expect, it, vi } from "vitest";
import { Role, type PrismaClient } from "@prisma/client";
import {
  consumePasswordResetToken,
  hashResetToken,
  issuePasswordResetToken,
  validatePasswordResetToken,
} from "@/lib/domain/password-reset";

interface TokenRow {
  id: string;
  userId: string;
  tokenHash: string;
  issuedById: string | null;
  issuedByName: string;
  expiresAt: Date;
  usedAt: Date | null;
  invalidatedAt: Date | null;
}

function createPasswordResetHarness(userOverrides?: {
  role?: Role;
  blockedAt?: Date | null;
  blockReason?: string | null;
}) {
  const tokens: TokenRow[] = [];
  const audits: Array<Record<string, unknown>> = [];
  let seq = 1;

  const user = {
    id: "user-1",
    authUserId: "auth-1",
    authEmail: "nim-2410817110001@students.silk-ulm.invalid",
    role: userOverrides?.role ?? Role.student,
    blockedAt: userOverrides?.blockedAt ?? null,
    blockReason: userOverrides?.blockReason ?? null,
  };

  const tx = {
    passwordResetToken: {
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: {
            userId?: string;
            tokenHash?: string;
            usedAt?: null;
            invalidatedAt?: null;
            expiresAt?: { gt: Date };
          };
          data: { usedAt?: Date; invalidatedAt?: Date };
        }) => {
          let count = 0;
          for (const row of tokens) {
            if (where.userId !== undefined && row.userId !== where.userId) {
              continue;
            }
            if (
              where.tokenHash !== undefined &&
              row.tokenHash !== where.tokenHash
            ) {
              continue;
            }
            if (where.usedAt === null && row.usedAt !== null) continue;
            if (where.invalidatedAt === null && row.invalidatedAt !== null) {
              continue;
            }
            if (where.expiresAt?.gt && !(row.expiresAt > where.expiresAt.gt)) {
              continue;
            }
            if (data.usedAt !== undefined) row.usedAt = data.usedAt;
            if (data.invalidatedAt !== undefined) {
              row.invalidatedAt = data.invalidatedAt;
            }
            count += 1;
          }
          return { count };
        }
      ),
      create: vi.fn(
        async ({
          data,
        }: {
          data: Omit<TokenRow, "id" | "usedAt" | "invalidatedAt">;
        }) => {
          const row: TokenRow = {
            id: `tok-${seq++}`,
            usedAt: null,
            invalidatedAt: null,
            ...data,
          };
          tokens.push(row);
          return { id: row.id };
        }
      ),
      findUnique: vi.fn(
        async ({ where }: { where: { tokenHash: string } }) => {
          const row = tokens.find((t) => t.tokenHash === where.tokenHash);
          if (!row) return null;
          return { ...row, user };
        }
      ),
    },
    auditLogEntry: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        audits.push(data);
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

  return { tokens, audits, prismaClient };
}

describe("Admin-issued password reset links (US2)", () => {
  it("hashes tokens, enforces single-use consumption, and invalidates prior active links", async () => {
    const harness = createPasswordResetHarness();
    const t0 = new Date("2026-12-19T10:00:00.000Z");

    const first = await issuePasswordResetToken({
      userId: "user-1",
      issuedById: "admin-1",
      issuedByName: "Admin SILK",
      source: "web",
      prismaClient: harness.prismaClient,
      now: t0,
    });

    // Stored hash must not be raw token
    expect(harness.tokens[0]?.tokenHash).toBe(hashResetToken(first.rawToken));
    expect(harness.tokens[0]?.tokenHash).not.toBe(first.rawToken);

    // Issue a second link -> invalidates first
    const second = await issuePasswordResetToken({
      userId: "user-1",
      issuedById: "admin-1",
      issuedByName: "Admin SILK",
      source: "web",
      prismaClient: harness.prismaClient,
      now: new Date("2026-12-19T10:05:00.000Z"),
    });

    const firstCheck = await validatePasswordResetToken(first.rawToken, {
      prismaClient: harness.prismaClient,
      now: new Date("2026-12-19T10:10:00.000Z"),
    });
    expect(firstCheck.valid).toBe(false);

    // Second link consumes once, then fails on reuse
    const consumedOnce = await consumePasswordResetToken(second.rawToken, {
      prismaClient: harness.prismaClient,
      now: new Date("2026-12-19T10:10:00.000Z"),
    });
    expect(consumedOnce.consumed).toBe(true);

    const consumedTwice = await consumePasswordResetToken(second.rawToken, {
      prismaClient: harness.prismaClient,
      now: new Date("2026-12-19T10:11:00.000Z"),
    });
    expect(consumedTwice.consumed).toBe(false);
  });

  it("rejects expired tokens after 1 hour", async () => {
    const harness = createPasswordResetHarness();
    const t0 = new Date("2026-12-19T10:00:00.000Z");

    const issued = await issuePasswordResetToken({
      userId: "user-1",
      issuedById: null,
      issuedByName: "system-cli",
      source: "cli",
      prismaClient: harness.prismaClient,
      now: t0,
    });

    expect(harness.audits[0]?.action).toBe("password_link.issued");
    expect(harness.audits[0]?.actorName).toBe("system-cli");

    const afterExpiry = await consumePasswordResetToken(issued.rawToken, {
      prismaClient: harness.prismaClient,
      now: new Date("2026-12-19T11:00:01.000Z"),
    });
    expect(afterExpiry.consumed).toBe(false);
  });

  it("refuses token redemption for blocked accounts", async () => {
    const harness = createPasswordResetHarness({
      blockedAt: new Date("2026-12-19T09:00:00.000Z"),
      blockReason: "Pelanggaran tata tertib",
    });
    const t0 = new Date("2026-12-19T10:00:00.000Z");

    const issued = await issuePasswordResetToken({
      userId: "user-1",
      issuedById: "admin-1",
      issuedByName: "Admin SILK",
      source: "web",
      prismaClient: harness.prismaClient,
      now: t0,
    });

    const validation = await validatePasswordResetToken(issued.rawToken, {
      prismaClient: harness.prismaClient,
      now: new Date("2026-12-19T10:05:00.000Z"),
    });

    expect(validation.valid).toBe(false);
    if (!validation.valid) {
      expect(validation.reason).toBe("blocked");
      expect(validation.message).toContain("Pelanggaran tata tertib");
    }
  });
});
