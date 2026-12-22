import { NextResponse, type NextRequest } from "next/server";
import { endInvalidSession } from "@/lib/auth/dal";
import { isSupabaseAuthCookieName } from "@/lib/supabase/auth-cookies";

// Bugs: blocked-user-redirect-loop, invalid-session-redirect-loop
// (.specify/bugs/…). Server Components cannot clear cookies, so pages send any
// session the server rejects (blocked, deleted or orphaned account) here while
// auth cookies are still present. signOut() inside endInvalidSession() writes
// through cookies(), which Next.js merges into this response; the auth cookies
// are also expired explicitly so the browser never reaches /login with a JWT
// the proxy would still accept (which would bounce it back to the dashboard).
export async function GET(request: NextRequest) {
  const { destination, clearAuthCookies } = await endInvalidSession();
  const response = NextResponse.redirect(new URL(destination, request.url), 303);
  response.headers.set("Cache-Control", "no-store");

  if (clearAuthCookies) {
    for (const { name } of request.cookies.getAll()) {
      if (isSupabaseAuthCookieName(name)) {
        response.cookies.set(name, "", { path: "/", maxAge: 0 });
      }
    }
  }

  return response;
}
