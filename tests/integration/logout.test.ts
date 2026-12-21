import { beforeEach, describe, expect, it, vi } from "vitest";

// Bug: logout-redirect-error (.specify/bugs/logout-redirect-error)
// logout() must redirect to /login from inside the Server Action so Next.js
// navigates away instead of re-rendering the protected page without a session.

const signOut = vi.fn();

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
  headers: vi.fn(),
  cookies: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    auth: { signOut },
  })),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {},
}));

const { logout } = await import("@/features/auth/actions");
const { redirect } = await import("next/navigation");

describe("logout (bug: logout-redirect-error)", () => {
  beforeEach(() => {
    signOut.mockReset();
    vi.mocked(redirect).mockClear();
  });

  it("signs out and redirects to /login from inside the action", async () => {
    signOut.mockResolvedValue({ error: null });

    await expect(logout()).rejects.toMatchObject({ destination: "/login" });

    expect(signOut).toHaveBeenCalledTimes(1);
    expect(redirect).toHaveBeenCalledWith("/login");
  });

  it("returns an error result and does not redirect when signOut fails", async () => {
    signOut.mockRejectedValue(new Error("network down"));

    await expect(logout()).resolves.toEqual({
      success: false,
      error: "Gagal keluar dari akun. Silakan coba lagi.",
    });

    expect(redirect).not.toHaveBeenCalled();
  });
});
