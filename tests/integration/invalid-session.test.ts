import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// Bug: invalid-session-redirect-loop (.specify/bugs/invalid-session-redirect-loop)
// When an admin deletes a signed-in user (or the User row is missing), the
// server rejects the session but the JWT still verifies locally in the proxy.
// Pages redirected to plain /login with the cookies intact, so the proxy
// bounced back to the dashboard → loop. Any rejected session that still has
// auth cookies now goes through /auth/blocked, which signs out AND expires
// the sb-*-auth-token cookies explicitly.

const getUser = vi.fn();
const signOut = vi.fn();
const findUnique = vi.fn();
let requestCookies: { name: string; value: string }[] = [];

class RedirectError extends Error {
  constructor(public readonly destination: string) {
    super(`NEXT_REDIRECT:${destination}`);
  }
}

vi.mock("next/navigation", () => ({
  redirect: vi.fn((destination: string) => {
    throw new RedirectError(destination);
  }),
  forbidden: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    getAll: () => requestCookies,
  })),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    auth: { getUser, signOut },
  })),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique } },
}));

const { getCurrentUser, requireUser, getActionUser } = await import(
  "@/lib/auth/dal"
);
const { GET: blockedRoute } = await import("@/app/auth/blocked/route");
const { redirect } = await import("next/navigation");

const AUTH_COOKIES = [
  { name: "sb-ref-auth-token.0", value: "chunk-0" },
  { name: "sb-ref-auth-token.1", value: "chunk-1" },
  { name: "sb-ref-auth-token-code-verifier", value: "verifier" },
];
const UNRELATED_COOKIE = { name: "theme", value: "dark" };

function authUserDeleted() {
  getUser.mockResolvedValue({
    data: { user: null },
    error: { status: 403, message: "User from sub claim in JWT does not exist" },
  });
}

function orphanedAuthUser() {
  getUser.mockResolvedValue({ data: { user: { id: "auth-1" } }, error: null });
  findUnique.mockResolvedValue(null);
}

function routeRequest() {
  const cookieHeader = requestCookies
    .map(({ name, value }) => `${name}=${value}`)
    .join("; ");
  return new NextRequest("http://localhost:3000/auth/blocked", {
    headers: cookieHeader ? { cookie: cookieHeader } : {},
  });
}

function expiredCookieNames(response: Response): string[] {
  return response.headers
    .getSetCookie()
    .filter((header) => /Max-Age=0/i.test(header))
    .map((header) => header.split("=")[0]);
}

describe("invalid session (bug: invalid-session-redirect-loop)", () => {
  beforeEach(() => {
    getUser.mockReset();
    signOut.mockReset().mockResolvedValue({ error: null });
    findUnique.mockReset();
    vi.mocked(redirect).mockClear();
    requestCookies = [];
  });

  describe("page guards", () => {
    it("send a deleted user with leftover auth cookies to /auth/blocked", async () => {
      authUserDeleted();
      requestCookies = [...AUTH_COOKIES];

      await expect(requireUser()).rejects.toMatchObject({
        destination: "/auth/blocked",
      });
      expect(signOut).not.toHaveBeenCalled();
    });

    it("send an orphaned auth user to /auth/blocked without signing out in render", async () => {
      orphanedAuthUser();
      requestCookies = [...AUTH_COOKIES];

      await expect(requireUser()).rejects.toMatchObject({
        destination: "/auth/blocked",
      });
      expect(signOut).not.toHaveBeenCalled();
    });

    it("keep the old behavior without auth cookies: plain /login", async () => {
      getUser.mockResolvedValue({ data: { user: null }, error: null });
      requestCookies = [UNRELATED_COOKIE];

      await expect(getCurrentUser()).resolves.toBeNull();
      await expect(requireUser()).rejects.toMatchObject({
        destination: "/login",
      });
    });

    it("treat an emptied auth cookie as no session (no bounce back to /auth/blocked)", async () => {
      // After /auth/blocked clears the session, the proxy can forward the
      // cookie to /login with value "". Counting it as a session looped
      // /login → /auth/blocked → /login (seen in next dev).
      getUser.mockResolvedValue({ data: { user: null }, error: null });
      requestCookies = [{ name: "sb-ref-auth-token", value: "" }];

      await expect(getCurrentUser()).resolves.toBeNull();
      expect(redirect).not.toHaveBeenCalled();
    });

    it("server actions report an orphaned session as unauthenticated", async () => {
      orphanedAuthUser();

      await expect(getActionUser()).resolves.toMatchObject({
        ok: false,
        code: "UNAUTHENTICATED",
      });
      expect(signOut).not.toHaveBeenCalled();
    });
  });

  describe("GET /auth/blocked", () => {
    it("signs out a deleted user, expires every auth cookie and redirects to /login", async () => {
      authUserDeleted();
      requestCookies = [...AUTH_COOKIES, UNRELATED_COOKIE];

      const response = await blockedRoute(routeRequest());

      expect(signOut).toHaveBeenCalledTimes(1);
      expect(response.status).toBe(303);
      expect(response.headers.get("location")).toBe(
        "http://localhost:3000/login"
      );
      expect(expiredCookieNames(response).sort()).toEqual(
        AUTH_COOKIES.map((cookie) => cookie.name).sort()
      );
    });

    it("still expires the cookies and redirects when signOut() throws", async () => {
      orphanedAuthUser();
      requestCookies = [...AUTH_COOKIES];
      signOut.mockRejectedValue(new Error("Auth API unreachable"));

      const response = await blockedRoute(routeRequest());

      expect(response.headers.get("location")).toBe(
        "http://localhost:3000/login"
      );
      expect(expiredCookieNames(response).sort()).toEqual(
        AUTH_COOKIES.map((cookie) => cookie.name).sort()
      );
    });

    it("redirects to /login without a message for a deleted user", async () => {
      authUserDeleted();
      requestCookies = [...AUTH_COOKIES];

      const response = await blockedRoute(routeRequest());

      expect(new URL(response.headers.get("location")!).search).toBe("");
    });

    it("does not touch the cookies of an active user", async () => {
      getUser.mockResolvedValue({ data: { user: { id: "auth-1" } }, error: null });
      findUnique.mockResolvedValue({
        id: "user-1",
        authUserId: "auth-1",
        name: "Mahasiswa",
        username: "mhs",
        email: null,
        authEmail: "mhs@example.test",
        role: "student",
        avatarStorageKey: null,
        blockedAt: null,
        blockReason: null,
        studentProfile: null,
        organizationProfile: null,
        eventOrganizers: [],
      });
      requestCookies = [...AUTH_COOKIES];

      const response = await blockedRoute(routeRequest());

      expect(signOut).not.toHaveBeenCalled();
      expect(response.headers.get("location")).toBe(
        "http://localhost:3000/student/dashboard"
      );
      expect(expiredCookieNames(response)).toEqual([]);
    });
  });
});
