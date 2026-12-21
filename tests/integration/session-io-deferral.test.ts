import { beforeEach, describe, expect, it, vi } from "vitest";

// Bug: supabase-date-now-prerender (.specify/bugs/supabase-date-now-prerender)
// @supabase/ssr's createServerClient() registers onAuthStateChange, which starts
// a background session load that reads Date.now(). Cache Components rejects that
// read during prerender, so createSupabaseServerClient() must await io() BEFORE
// the client is constructed (not merely before getUser()).

const calls: string[] = [];
const getUser = vi.fn();
const findUnique = vi.fn();

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => {
    calls.push("cookies");
    return { getAll: () => [], set: vi.fn() };
  }),
}));

vi.mock("next/cache", () => ({
  io: vi.fn(async () => {
    calls.push("io");
  }),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  forbidden: vi.fn(),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => {
    calls.push("createServerClient");
    return {
      auth: {
        getUser: (...args: unknown[]) => {
          calls.push("getUser");
          return getUser(...args);
        },
        signOut: vi.fn(async () => ({ error: null })),
      },
    };
  }),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique } },
}));

process.env.NEXT_PUBLIC_SUPABASE_URL ??= "http://supabase.test";
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??= "test-key";

const { createSupabaseServerClient } = await import("@/lib/supabase/server");
const { getActionUser } = await import("@/lib/auth/dal");

describe("Supabase server client is deferred to request time (bug: supabase-date-now-prerender)", () => {
  beforeEach(() => {
    calls.length = 0;
    getUser.mockReset();
    findUnique.mockReset();
  });

  it("awaits io() after cookies() and before constructing the Supabase client", async () => {
    await createSupabaseServerClient();

    expect(calls).toEqual(["cookies", "io", "createServerClient"]);
  });

  it("session lookup constructs the client only after io()", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });

    await getActionUser();

    expect(calls.indexOf("io")).toBeGreaterThanOrEqual(0);
    expect(calls.indexOf("io")).toBeLessThan(calls.indexOf("createServerClient"));
    expect(calls.indexOf("createServerClient")).toBeLessThan(calls.indexOf("getUser"));
  });

  it("still reports unauthenticated when there is no session", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });

    await expect(getActionUser()).resolves.toMatchObject({
      ok: false,
      code: "UNAUTHENTICATED",
    });
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("still resolves an authenticated user", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "auth-1" } }, error: null });
    findUnique.mockResolvedValue({
      id: "user-1",
      authUserId: "auth-1",
      name: "Admin",
      username: "admin",
      email: null,
      authEmail: "admin@example.test",
      role: "admin",
      avatarStorageKey: null,
      blockedAt: null,
      blockReason: null,
      studentProfile: null,
      organizationProfile: null,
      eventOrganizers: [],
    });

    await expect(getActionUser()).resolves.toMatchObject({
      ok: true,
      user: { id: "user-1", role: "admin", organizesAnyEvent: false },
    });
  });
});
