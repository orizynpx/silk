import { describe, expect, it, vi } from "vitest";
import { Role, type PrismaClient } from "@prisma/client";
import {
  formatBlockedMessage,
  getRoleDashboardPath,
  isValidRole,
} from "@/lib/auth/dal";
import {
  checkLoginThrottle,
  clearLoginAttempts,
  extractClientIp,
  recordFailedLoginAttempt,
} from "@/lib/auth/throttle";

interface AttemptRow {
  identifier: string;
  ip: string;
  failedCount: number;
  windowStartedAt: Date;
  lockedUntil: Date | null;
}

function createThrottleHarness() {
  const attempts = new Map<string, AttemptRow>();

  const keyOf = (identifier: string, ip: string) => `${identifier}::${ip}`;

  const prismaClient = {
    loginAttempt: {
      findUnique: vi.fn(
        async ({
          where,
        }: {
          where: { identifier_ip: { identifier: string; ip: string } };
        }) => {
          return (
            attempts.get(
              keyOf(where.identifier_ip.identifier, where.identifier_ip.ip)
            ) ?? null
          );
        }
      ),
      upsert: vi.fn(
        async ({
          where,
          create,
          update,
        }: {
          where: { identifier_ip: { identifier: string; ip: string } };
          create: AttemptRow;
          update: Partial<AttemptRow>;
        }) => {
          const key = keyOf(
            where.identifier_ip.identifier,
            where.identifier_ip.ip
          );
          const existing = attempts.get(key);
          const next: AttemptRow = existing
            ? { ...existing, ...update }
            : { ...create };
          attempts.set(key, next);
          return next;
        }
      ),
      deleteMany: vi.fn(
        async ({ where }: { where: { identifier: string; ip: string } }) => {
          attempts.delete(keyOf(where.identifier, where.ip));
          return { count: 1 };
        }
      ),
    },
  } as unknown as PrismaClient;

  return { attempts, prismaClient };
}

describe("Authentication security and account lifecycle (US4)", () => {
  it("locks login for 15 minutes after 5 failed attempts and clears after success", async () => {
    const harness = createThrottleHarness();
    const baseTime = new Date("2026-12-19T12:00:00.000Z");

    for (let i = 1; i <= 4; i += 1) {
      const state = await recordFailedLoginAttempt("  USER@ULM.AC.ID ", "1.2.3.4", {
        prismaClient: harness.prismaClient,
        now: new Date(baseTime.getTime() + i * 1000),
      });
      expect(state.failedCount).toBe(i);
      expect(state.lockedUntil).toBeNull();
    }

    // 5th failure sets 15-minute lockout
    const fifth = await recordFailedLoginAttempt("user@ulm.ac.id", "1.2.3.4", {
      prismaClient: harness.prismaClient,
      now: new Date(baseTime.getTime() + 5000),
    });
    expect(fifth.failedCount).toBe(5);
    expect(fifth.lockedUntil).not.toBeNull();

    // 6th attempt is blocked
    const lockedCheck = await checkLoginThrottle("user@ulm.ac.id", "1.2.3.4", {
      prismaClient: harness.prismaClient,
      now: new Date(baseTime.getTime() + 60_000),
    });
    expect(lockedCheck.locked).toBe(true);
    if (lockedCheck.locked) {
      expect(lockedCheck.message).toContain("Terlalu banyak percobaan masuk");
    }

    // After 15 minutes, unlocked
    const expiredLockCheck = await checkLoginThrottle(
      "user@ulm.ac.id",
      "1.2.3.4",
      {
        prismaClient: harness.prismaClient,
        now: new Date(baseTime.getTime() + 16 * 60_000),
      }
    );
    expect(expiredLockCheck.locked).toBe(false);

    // Clear resets state
    await clearLoginAttempts("user@ulm.ac.id", "1.2.3.4", {
      prismaClient: harness.prismaClient,
    });
    expect(harness.attempts.size).toBe(0);
  });

  it("extracts client IP from x-forwarded-for or x-real-ip", () => {
    expect(
      extractClientIp({
        get: (name) =>
          name === "x-forwarded-for" ? "203.0.113.10, 10.0.0.1" : null,
      })
    ).toBe("203.0.113.10");

    expect(
      extractClientIp({
        get: (name) => (name === "x-real-ip" ? "198.51.100.7" : null),
      })
    ).toBe("198.51.100.7");
  });

  it("maps role landing paths and rejects unknown/tampered roles", () => {
    expect(getRoleDashboardPath(Role.student)).toBe("/student/dashboard");
    expect(getRoleDashboardPath(Role.organization)).toBe("/organizer");
    expect(getRoleDashboardPath(Role.admin)).toBe("/admin");

    expect(isValidRole("student")).toBe(true);
    expect(isValidRole("organization")).toBe(true);
    expect(isValidRole("admin")).toBe(true);
    expect(isValidRole("superadmin")).toBe(false);
    expect(isValidRole(null)).toBe(false);
  });

  it("formats blocked account message in Bahasa Indonesia", () => {
    expect(formatBlockedMessage("Pelanggaran")).toBe(
      "Akun dinonaktifkan oleh administrator. Alasan: Pelanggaran"
    );
  });
});
