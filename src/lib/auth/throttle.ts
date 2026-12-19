import type { PrismaClient } from "@prisma/client";
import { prisma as defaultPrisma } from "@/lib/prisma";

export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const THROTTLE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

export function normalizeThrottleIdentifier(identifier: string): string {
  return identifier.trim().toLowerCase().slice(0, 255);
}

export function extractClientIp(headerGetter: {
  get(name: string): string | null;
}): string {
  const forwarded = headerGetter.get("x-forwarded-for");
  if (forwarded) {
    const firstIp = forwarded.split(",")[0]?.trim();
    if (firstIp) {
      return firstIp.slice(0, 64);
    }
  }
  const realIp = headerGetter.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp.slice(0, 64);
  }
  return "unknown";
}

export function formatWaitDurationId(remainingMs: number): string {
  const minutes = Math.max(1, Math.ceil(remainingMs / 60_000));
  return `${minutes} menit`;
}

export function formatThrottleMessage(remainingMs: number): string {
  return `Terlalu banyak percobaan masuk. Coba lagi dalam ${formatWaitDurationId(remainingMs)}.`;
}

export type ThrottleCheckResult =
  | { locked: false }
  | {
      locked: true;
      lockedUntil: Date;
      remainingMs: number;
      message: string;
    };

export async function checkLoginThrottle(
  identifier: string,
  ip: string,
  options?: { prismaClient?: PrismaClient; now?: Date }
): Promise<ThrottleCheckResult> {
  const db = options?.prismaClient ?? defaultPrisma;
  const now = options?.now ?? new Date();
  const normalizedId = normalizeThrottleIdentifier(identifier);

  const attempt = await db.loginAttempt.findUnique({
    where: {
      identifier_ip: {
        identifier: normalizedId,
        ip,
      },
    },
    select: {
      lockedUntil: true,
    },
  });

  if (attempt?.lockedUntil && attempt.lockedUntil > now) {
    const remainingMs = attempt.lockedUntil.getTime() - now.getTime();
    return {
      locked: true,
      lockedUntil: attempt.lockedUntil,
      remainingMs,
      message: formatThrottleMessage(remainingMs),
    };
  }

  return { locked: false };
}

export async function recordFailedLoginAttempt(
  identifier: string,
  ip: string,
  options?: { prismaClient?: PrismaClient; now?: Date }
): Promise<{ failedCount: number; lockedUntil: Date | null }> {
  const db = options?.prismaClient ?? defaultPrisma;
  const now = options?.now ?? new Date();
  const normalizedId = normalizeThrottleIdentifier(identifier);

  const existing = await db.loginAttempt.findUnique({
    where: {
      identifier_ip: {
        identifier: normalizedId,
        ip,
      },
    },
    select: {
      failedCount: true,
      windowStartedAt: true,
      lockedUntil: true,
    },
  });

  const windowExpired =
    !existing ||
    now.getTime() - existing.windowStartedAt.getTime() >= THROTTLE_WINDOW_MS ||
    (existing.lockedUntil !== null && existing.lockedUntil <= now);

  const nextFailedCount = windowExpired ? 1 : existing.failedCount + 1;
  const nextWindowStartedAt = windowExpired ? now : existing.windowStartedAt;
  const nextLockedUntil =
    nextFailedCount >= MAX_FAILED_LOGIN_ATTEMPTS
      ? new Date(now.getTime() + THROTTLE_WINDOW_MS)
      : null;

  await db.loginAttempt.upsert({
    where: {
      identifier_ip: {
        identifier: normalizedId,
        ip,
      },
    },
    create: {
      identifier: normalizedId,
      ip,
      failedCount: nextFailedCount,
      windowStartedAt: nextWindowStartedAt,
      lockedUntil: nextLockedUntil,
    },
    update: {
      failedCount: nextFailedCount,
      windowStartedAt: nextWindowStartedAt,
      lockedUntil: nextLockedUntil,
    },
  });

  return {
    failedCount: nextFailedCount,
    lockedUntil: nextLockedUntil,
  };
}

export async function clearLoginAttempts(
  identifier: string,
  ip: string,
  options?: { prismaClient?: PrismaClient }
): Promise<void> {
  const db = options?.prismaClient ?? defaultPrisma;
  const normalizedId = normalizeThrottleIdentifier(identifier);

  await db.loginAttempt.deleteMany({
    where: {
      identifier: normalizedId,
      ip,
    },
  });
}
