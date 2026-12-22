import {
  OrganizationLevel,
  Role,
  VerificationStatus,
} from "@prisma/client";
import { cache } from "react";
import { forbidden, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface CurrentUser {
  id: string;
  authUserId: string;
  name: string;
  username: string;
  email: string | null;
  authEmail: string;
  role: Role;
  avatarStorageKey: string | null;
  blockedAt: Date | null;
  blockReason: string | null;
  studentProfile: {
    id: string;
    nim: string;
    faculty: string;
    studyProgram: string;
    entryYear: number | null;
    bio: string | null;
  } | null;
  organizationProfile: {
    id: string;
    level: OrganizationLevel;
    description: string | null;
    verificationStatus: VerificationStatus;
    verifiedAt: Date | null;
    official: boolean;
  } | null;
  organizesAnyEvent: boolean;
}

export type ActionAuthResult =
  | { ok: true; user: CurrentUser }
  | {
      ok: false;
      code: "UNAUTHENTICATED" | "BLOCKED" | "FORBIDDEN" | "UNVERIFIED_ORG";
      error: string;
    };

const VALID_ROLES = new Set<string>([
  Role.student,
  Role.organization,
  Role.admin,
]);

export function isValidRole(value: unknown): value is Role {
  return typeof value === "string" && VALID_ROLES.has(value);
}

export function getRoleDashboardPath(role: Role): string {
  switch (role) {
    case Role.student:
      return "/student/dashboard";
    case Role.organization:
      return "/organizer";
    case Role.admin:
      return "/admin";
  }
}

export function formatBlockedMessage(reason: string | null | undefined): string {
  const cleaned = reason?.trim();
  return `Akun dinonaktifkan oleh administrator. Alasan: ${cleaned || "Tidak ada alasan yang dicantumkan."}`;
}

export function isVerifiedOrganizerOrStudent(user: CurrentUser): boolean {
  if (user.role === Role.student) {
    return true;
  }
  if (user.role === Role.organization) {
    return (
      user.organizationProfile?.verificationStatus ===
      VerificationStatus.verified
    );
  }
  return false;
}

export function getOrganizerGateReason(user: CurrentUser): string | null {
  if (user.role === Role.student) {
    return null;
  }
  if (user.role !== Role.organization) {
    return "Akses ditolak.";
  }
  const status = user.organizationProfile?.verificationStatus;
  if (status === VerificationStatus.verified) {
    return null;
  }
  if (status === VerificationStatus.rejected) {
    return "Verifikasi organisasi ditolak. Perbarui profil organisasi kamu atau hubungi admin.";
  }
  return "Akun sedang ditinjau admin — kamu belum dapat membuat atau mengelola kegiatan.";
}

// Memoized per request/render pass so layouts and pages that both call
// requireRole/requireUser don't repeat the Supabase Auth + DB lookup.
const resolveSessionUser = cache(async (): Promise<
  | { status: "unauthenticated" }
  | { status: "blocked"; reason: string | null }
  | { status: "invalid_role" }
  | { status: "authenticated"; user: CurrentUser }
> => {
  // Prerender deferral (io()) happens inside createSupabaseServerClient().
  const supabase = await createSupabaseServerClient();
  const {
    data: { user: authUser },
    error,
  } = await supabase.auth.getUser();

  if (error || !authUser) {
    return { status: "unauthenticated" };
  }

  const dbUser = await prisma.user.findUnique({
    where: { authUserId: authUser.id },
    select: {
      id: true,
      authUserId: true,
      name: true,
      username: true,
      email: true,
      authEmail: true,
      role: true,
      avatarStorageKey: true,
      blockedAt: true,
      blockReason: true,
      studentProfile: {
        select: {
          id: true,
          nim: true,
          faculty: true,
          studyProgram: true,
          entryYear: true,
          bio: true,
        },
      },
      organizationProfile: {
        select: {
          id: true,
          level: true,
          description: true,
          verificationStatus: true,
          verifiedAt: true,
          official: true,
        },
      },
      eventOrganizers: {
        take: 1,
        select: { id: true },
      },
    },
  });

  if (!dbUser) {
    await supabase.auth.signOut().catch(() => {});
    return { status: "unauthenticated" };
  }

  if (dbUser.blockedAt !== null) {
    // Do not sign out here: this runs inside Server Components, where cookie
    // writes are silently dropped, so the auth cookies would survive and the
    // proxy would bounce /login back to the dashboard (redirect loop).
    // Pages send blocked users to /auth/blocked, which signs out in a Route
    // Handler where cookies can be cleared (see endBlockedSession()).
    return { status: "blocked", reason: dbUser.blockReason };
  }

  if (!isValidRole(dbUser.role)) {
    return { status: "invalid_role" };
  }

  return {
    status: "authenticated",
    user: {
      id: dbUser.id,
      authUserId: dbUser.authUserId,
      name: dbUser.name,
      username: dbUser.username,
      email: dbUser.email,
      authEmail: dbUser.authEmail,
      role: dbUser.role,
      avatarStorageKey: dbUser.avatarStorageKey,
      blockedAt: dbUser.blockedAt,
      blockReason: dbUser.blockReason,
      studentProfile: dbUser.studentProfile,
      organizationProfile: dbUser.organizationProfile,
      organizesAnyEvent: dbUser.eventOrganizers.length > 0,
    },
  };
});

/** Route Handler that signs a blocked user out (cookies are writable there). */
export const BLOCKED_SESSION_PATH = "/auth/blocked";

export function buildBlockedLoginPath(reason: string | null | undefined): string {
  const cleaned = reason?.trim();
  if (!cleaned) {
    return "/login";
  }
  return `/login?${new URLSearchParams({ alasan: cleaned }).toString()}`;
}

/**
 * Route Handler helper for /auth/blocked: if the current session belongs to a
 * blocked user, signs it out (clearing the auth cookies on the response) and
 * returns the /login path carrying the block reason read from the database.
 * Returns the role dashboard for an active user and /login otherwise.
 */
export async function endBlockedSession(): Promise<string> {
  const result = await resolveSessionUser();

  if (result.status === "blocked") {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut().catch(() => {});
    return buildBlockedLoginPath(result.reason);
  }

  if (result.status === "authenticated") {
    return getRoleDashboardPath(result.user.role);
  }

  return "/login";
}

/**
 * Page/Server Component helper: returns the active signed-in user or null.
 * Blocked users are sent to /auth/blocked, which signs them out and redirects
 * to /login with the reason.
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const result = await resolveSessionUser();

  if (result.status === "blocked") {
    redirect(BLOCKED_SESSION_PATH);
  }

  if (result.status === "invalid_role") {
    forbidden();
  }

  if (result.status === "unauthenticated") {
    return null;
  }

  return result.user;
}

/**
 * Page/Server Component guard: requires an active signed-in user.
 */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

/**
 * Page/Server Component guard: requires one of the specified roles.
 */
export async function requireRole(
  allowedRoles: readonly Role[]
): Promise<CurrentUser> {
  const user = await requireUser();
  if (!allowedRoles.includes(user.role)) {
    redirect(getRoleDashboardPath(user.role));
  }
  return user;
}

/**
 * Page/Server Component guard: requires a student (treated as verified organizer)
 * or a verified organization. Pending/rejected organizations redirect to /organizer.
 */
export async function requireVerifiedOrganizerOrStudent(): Promise<CurrentUser> {
  const user = await requireUser();

  if (user.role === Role.student) {
    return user;
  }

  if (user.role === Role.organization) {
    if (
      user.organizationProfile?.verificationStatus ===
      VerificationStatus.verified
    ) {
      return user;
    }
    redirect("/organizer");
  }

  redirect(getRoleDashboardPath(user.role));
}

/**
 * Server Action helper: resolves the active user without calling redirect().
 */
export async function getActionUser(): Promise<ActionAuthResult> {
  const result = await resolveSessionUser();

  if (result.status === "unauthenticated") {
    return {
      ok: false,
      code: "UNAUTHENTICATED",
      error: "Kamu belum masuk.",
    };
  }

  if (result.status === "blocked") {
    return {
      ok: false,
      code: "BLOCKED",
      error: formatBlockedMessage(result.reason),
    };
  }

  if (result.status === "invalid_role") {
    return {
      ok: false,
      code: "FORBIDDEN",
      error: "Akses ditolak.",
    };
  }

  return { ok: true, user: result.user };
}

/**
 * Server Action guard: requires one of the specified roles without calling redirect().
 */
export async function requireActionRole(
  allowedRoles: readonly Role[]
): Promise<ActionAuthResult> {
  const auth = await getActionUser();
  if (!auth.ok) {
    return auth;
  }
  if (!allowedRoles.includes(auth.user.role)) {
    return {
      ok: false,
      code: "FORBIDDEN",
      error: "Akses ditolak.",
    };
  }
  return auth;
}

/**
 * Server Action guard: requires a student or verified organization without calling redirect().
 */
export async function requireActionVerifiedOrganizerOrStudent(): Promise<ActionAuthResult> {
  const auth = await getActionUser();
  if (!auth.ok) {
    return auth;
  }
  const gateReason = getOrganizerGateReason(auth.user);
  if (gateReason) {
    return {
      ok: false,
      code:
        auth.user.role === Role.organization ? "UNVERIFIED_ORG" : "FORBIDDEN",
      error: gateReason,
    };
  }
  return auth;
}
