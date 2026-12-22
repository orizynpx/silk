import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// Bug: blocked-user-redirect-loop (.specify/bugs/blocked-user-redirect-loop)
// A user blocked while signed in looped /profile → /login?alasan=… → dashboard
// → /login… because signOut() ran in a Server Component (cookie writes are
// dropped there) and the proxy bounced /login back to the dashboard on a still
// valid JWT. Blocked users now go through /auth/blocked (Route Handler) which
// signs out, and the proxy never bounces /login?alasan=… to the dashboard.

const getUser = vi.fn();
const signOut = vi.fn();
const getClaims = vi.fn();
const findUnique = vi.fn();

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

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    auth: { getUser, signOut },
  })),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({
    auth: { getClaims },
  })),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique } },
}));

process.env.NEXT_PUBLIC_SUPABASE_URL ??= "http://supabase.test";
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??= "test-key";

const { getCurrentUser, requireUser, endBlockedSession, buildBlockedLoginPath } =
  await import("@/lib/auth/dal");
const { GET: blockedRoute } = await import("@/app/auth/blocked/route");
const { proxy } = await import("@/proxy");
const { redirect } = await import("next/navigation");

function dbUser(overrides: Record<string, unknown> = {}) {
  return {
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
    ...overrides,
  };
}

function signedInAsAuthUser() {
  getUser.mockResolvedValue({ data: { user: { id: "auth-1" } }, error: null });
}

function proxyRequest(path: string) {
  return new NextRequest(new URL(path, "http://localhost:3000"), {
    headers: { cookie: "sb-test-auth-token=fake-jwt" },
  });
}

describe("blocked user session (bug: blocked-user-redirect-loop)", () => {
  beforeEach(() => {
    getUser.mockReset();
    signOut.mockReset().mockResolvedValue({ error: null });
    getClaims.mockReset();
    findUnique.mockReset();
    vi.mocked(redirect).mockClear();
  });

  describe("page guards", () => {
    it("send a blocked user to /auth/blocked without signing out in render", async () => {
      signedInAsAuthUser();
      findUnique.mockResolvedValue(
        dbUser({ blockedAt: new Date(), blockReason: "Spam" })
      );

      await expect(requireUser()).rejects.toMatchObject({
        destination: "/auth/blocked",
      });
      expect(signOut).not.toHaveBeenCalled();
    });

    it("still return an active user unchanged", async () => {
      signedInAsAuthUser();
      findUnique.mockResolvedValue(dbUser());

      await expect(getCurrentUser()).resolves.toMatchObject({
        id: "user-1",
        role: "student",
      });
      expect(redirect).not.toHaveBeenCalled();
    });
  });

  describe("endBlockedSession / GET /auth/blocked", () => {
    it("signs out and returns /login with the reason read from the database", async () => {
      signedInAsAuthUser();
      findUnique.mockResolvedValue(
        dbUser({ blockedAt: new Date(), blockReason: "  Pelanggaran aturan  " })
      );

      await expect(endBlockedSession()).resolves.toBe(
        "/login?alasan=Pelanggaran+aturan"
      );
      expect(signOut).toHaveBeenCalledTimes(1);
    });

    it("returns plain /login when the block has no reason", async () => {
      signedInAsAuthUser();
      findUnique.mockResolvedValue(dbUser({ blockedAt: new Date() }));

      await expect(endBlockedSession()).resolves.toBe("/login");
      expect(signOut).toHaveBeenCalledTimes(1);
    });

    it("does not sign out an active user and sends them to their dashboard", async () => {
      signedInAsAuthUser();
      findUnique.mockResolvedValue(dbUser());

      await expect(endBlockedSession()).resolves.toBe("/student/dashboard");
      expect(signOut).not.toHaveBeenCalled();
    });

    it("sends a visitor without a session to /login", async () => {
      getUser.mockResolvedValue({ data: { user: null }, error: null });

      await expect(endBlockedSession()).resolves.toBe("/login");
      expect(signOut).not.toHaveBeenCalled();
    });

    it("ignores any reason passed in the query string", async () => {
      signedInAsAuthUser();
      findUnique.mockResolvedValue(
        dbUser({ blockedAt: new Date(), blockReason: "Dari DB" })
      );

      const response = await blockedRoute(
        new NextRequest("http://localhost:3000/auth/blocked?alasan=palsu")
      );

      expect(response.status).toBe(303);
      expect(response.headers.get("location")).toBe(
        "http://localhost:3000/login?alasan=Dari+DB"
      );
      expect(response.headers.get("cache-control")).toBe("no-store");
    });

    it("builds the login path safely", () => {
      expect(buildBlockedLoginPath(null)).toBe("/login");
      expect(buildBlockedLoginPath("   ")).toBe("/login");
      expect(buildBlockedLoginPath("a&b=c")).toBe("/login?alasan=a%26b%3Dc");
    });
  });

  describe("proxy", () => {
    beforeEach(() => {
      getClaims.mockResolvedValue({
        data: { claims: { sub: "auth-1", app_metadata: { role: "student" } } },
        error: null,
      });
    });

    it("does not bounce /login?alasan=… to the dashboard on a valid JWT", async () => {
      const response = await proxy(proxyRequest("/login?alasan=Spam"));

      expect(response.headers.get("location")).toBeNull();
    });

    it("still redirects a signed-in user away from plain /login", async () => {
      const response = await proxy(proxyRequest("/login"));

      expect(response.headers.get("location")).toBe(
        "http://localhost:3000/student/dashboard"
      );
    });

    it("lets /auth/blocked through for signed-in and anonymous requests", async () => {
      const signedIn = await proxy(proxyRequest("/auth/blocked"));
      expect(signedIn.headers.get("location")).toBeNull();

      const anonymous = await proxy(
        new NextRequest("http://localhost:3000/auth/blocked")
      );
      expect(anonymous.headers.get("location")).toBeNull();
    });
  });
});
