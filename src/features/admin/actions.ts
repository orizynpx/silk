"use server";

import { Role } from "@prisma/client";
import { headers } from "next/headers";
import { z } from "zod";
import { requireActionRole } from "@/lib/auth/dal";
import {
  buildPasswordResetUrl,
  issuePasswordResetToken,
} from "@/lib/domain/password-reset";
import { prisma } from "@/lib/prisma";

export type AdminActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string };

const issuePasswordResetLinkInputSchema = z.object({
  userId: z.string().uuid("ID pengguna tidak valid."),
});

async function resolveRequestOrigin(): Promise<string> {
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL;
  }
  if (process.env.APP_URL) {
    return process.env.APP_URL;
  }
  const hdrs = await headers();
  const host = hdrs.get("x-forwarded-host") ?? hdrs.get("host");
  const proto = hdrs.get("x-forwarded-proto") ?? "http";
  if (host) {
    return `${proto}://${host}`;
  }
  return "http://localhost:3000";
}

/**
 * Issues a single-use, 1-hour copyable password reset link for an active non-admin user.
 * Refuses admin targets (admin recovery is CLI-only via scripts/admin-reset-link.ts)
 * and blocked accounts. Never sends email.
 */
export async function issuePasswordResetLink(input: {
  userId: string;
}): Promise<AdminActionResult<{ url: string; expiresAt: string }>> {
  const auth = await requireActionRole([Role.admin]);
  if (!auth.ok) {
    return { success: false, error: auth.error };
  }

  const parsed = issuePasswordResetLinkInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Input tidak valid.",
    };
  }

  try {
    const target = await prisma.user.findUnique({
      where: { id: parsed.data.userId },
      select: {
        id: true,
        role: true,
        blockedAt: true,
      },
    });

    if (!target) {
      return { success: false, error: "Pengguna tidak ditemukan." };
    }

    if (target.role === Role.admin) {
      return {
        success: false,
        error:
          "Tautan atur ulang kata sandi admin hanya dapat dibuat melalui CLI server.",
      };
    }

    if (target.blockedAt !== null) {
      return {
        success: false,
        error:
          "Tidak dapat membuat tautan kata sandi untuk akun yang sedang dinonaktifkan.",
      };
    }

    const issued = await issuePasswordResetToken({
      userId: target.id,
      issuedById: auth.user.id,
      issuedByName: auth.user.name,
      source: "web",
    });

    const origin = await resolveRequestOrigin();
    const url = buildPasswordResetUrl(issued.rawToken, origin);

    return {
      success: true,
      data: {
        url,
        expiresAt: issued.expiresAt.toISOString(),
      },
    };
  } catch {
    return {
      success: false,
      error: "Terjadi kesalahan saat membuat tautan atur ulang kata sandi.",
    };
  }
}
