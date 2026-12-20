import { createHash, randomBytes } from "node:crypto";
import { Role, type PrismaClient } from "@prisma/client";
import { prisma as defaultPrisma } from "@/lib/prisma";

export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000; // 1 hour

export function generateRawResetToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashResetToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

export function buildPasswordResetUrl(
  rawToken: string,
  baseUrl?: string
): string {
  const origin = (
    baseUrl ??
    process.env.NEXT_PUBLIC_APP_URL ??
    process.env.APP_URL ??
    "http://localhost:3000"
  ).replace(/\/+$/, "");

  return `${origin}/reset-password/${rawToken}`;
}

export interface IssuedPasswordResetToken {
  tokenId: string;
  rawToken: string;
  expiresAt: Date;
}

export async function issuePasswordResetToken(params: {
  userId: string;
  issuedById: string | null;
  issuedByName: string;
  source: "web" | "cli";
  prismaClient?: PrismaClient;
  now?: Date;
}): Promise<IssuedPasswordResetToken> {
  const db = params.prismaClient ?? defaultPrisma;
  const now = params.now ?? new Date();
  const expiresAt = new Date(now.getTime() + PASSWORD_RESET_TTL_MS);
  const rawToken = generateRawResetToken();
  const tokenHash = hashResetToken(rawToken);

  const created = await db.$transaction(async (tx) => {
    await tx.passwordResetToken.updateMany({
      where: {
        userId: params.userId,
        usedAt: null,
        invalidatedAt: null,
      },
      data: {
        invalidatedAt: now,
      },
    });

    const tokenRow = await tx.passwordResetToken.create({
      data: {
        userId: params.userId,
        tokenHash,
        issuedById: params.issuedById,
        issuedByName: params.issuedByName,
        expiresAt,
      },
      select: { id: true },
    });

    await tx.auditLogEntry.create({
      data: {
        actorId: params.issuedById,
        actorName: params.issuedByName,
        action: "password_link.issued",
        targetType: "password_link",
        targetId: params.userId,
        metadata: {
          source: params.source,
          tokenId: tokenRow.id,
          expiresAt: expiresAt.toISOString(),
        },
      },
    });

    return tokenRow;
  });

  return {
    tokenId: created.id,
    rawToken,
    expiresAt,
  };
}

export interface ResetTokenTargetUser {
  id: string;
  authUserId: string;
  authEmail: string;
  role: Role;
  blockedAt: Date | null;
  blockReason: string | null;
}

export type ValidateResetTokenResult =
  | { valid: true; tokenId: string; user: ResetTokenTargetUser }
  | {
      valid: false;
      reason: "invalid" | "used" | "invalidated" | "expired" | "blocked";
      message: string;
    };

export const INVALID_RESET_TOKEN_MESSAGE =
  "Tautan atur ulang kata sandi tidak valid, sudah digunakan, atau telah kedaluwarsa. Hubungi admin untuk mendapatkan tautan baru.";

export async function validatePasswordResetToken(
  rawToken: string,
  options?: { prismaClient?: PrismaClient; now?: Date }
): Promise<ValidateResetTokenResult> {
  const trimmed = rawToken.trim();
  if (!trimmed) {
    return {
      valid: false,
      reason: "invalid",
      message: INVALID_RESET_TOKEN_MESSAGE,
    };
  }

  const db = options?.prismaClient ?? defaultPrisma;
  const now = options?.now ?? new Date();
  const tokenHash = hashResetToken(trimmed);

  const record = await db.passwordResetToken.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      expiresAt: true,
      usedAt: true,
      invalidatedAt: true,
      user: {
        select: {
          id: true,
          authUserId: true,
          authEmail: true,
          role: true,
          blockedAt: true,
          blockReason: true,
        },
      },
    },
  });

  if (!record) {
    return {
      valid: false,
      reason: "invalid",
      message: INVALID_RESET_TOKEN_MESSAGE,
    };
  }

  if (record.usedAt !== null) {
    return {
      valid: false,
      reason: "used",
      message: INVALID_RESET_TOKEN_MESSAGE,
    };
  }

  if (record.invalidatedAt !== null) {
    return {
      valid: false,
      reason: "invalidated",
      message: INVALID_RESET_TOKEN_MESSAGE,
    };
  }

  if (record.expiresAt <= now) {
    return {
      valid: false,
      reason: "expired",
      message: INVALID_RESET_TOKEN_MESSAGE,
    };
  }

  if (record.user.blockedAt !== null) {
    const reason = record.user.blockReason?.trim() || "Tidak ada alasan yang dicantumkan.";
    return {
      valid: false,
      reason: "blocked",
      message: `Akun dinonaktifkan oleh administrator. Alasan: ${reason}`,
    };
  }

  return {
    valid: true,
    tokenId: record.id,
    user: record.user,
  };
}

export type ConsumeResetTokenResult =
  | { consumed: true; user: ResetTokenTargetUser }
  | { consumed: false; error: string };

export async function consumePasswordResetToken(
  rawToken: string,
  options?: { prismaClient?: PrismaClient; now?: Date }
): Promise<ConsumeResetTokenResult> {
  const db = options?.prismaClient ?? defaultPrisma;
  const now = options?.now ?? new Date();

  const validation = await validatePasswordResetToken(rawToken, {
    prismaClient: db,
    now,
  });

  if (!validation.valid) {
    return { consumed: false, error: validation.message };
  }

  const tokenHash = hashResetToken(rawToken.trim());
  const updateResult = await db.passwordResetToken.updateMany({
    where: {
      tokenHash,
      usedAt: null,
      invalidatedAt: null,
      expiresAt: { gt: now },
    },
    data: {
      usedAt: now,
    },
  });

  if (updateResult.count !== 1) {
    return {
      consumed: false,
      error: INVALID_RESET_TOKEN_MESSAGE,
    };
  }

  return {
    consumed: true,
    user: validation.user,
  };
}
