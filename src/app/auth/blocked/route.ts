import { NextResponse, type NextRequest } from "next/server";
import { endBlockedSession } from "@/lib/auth/dal";

// Bug: blocked-user-redirect-loop (.specify/bugs/blocked-user-redirect-loop)
// Server Components cannot clear cookies, so pages redirect blocked users here.
// signOut() inside endBlockedSession() writes through cookies(), which Next.js
// merges into this Route Handler's response, so the auth cookies are removed
// before the browser lands on /login.
export async function GET(request: NextRequest) {
  const destination = await endBlockedSession();
  const response = NextResponse.redirect(new URL(destination, request.url), 303);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
