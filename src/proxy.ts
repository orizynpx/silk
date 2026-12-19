import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_EXACT_PATHS = new Set<string>([
  "/login",
  "/register/organization",
]);

const PUBLIC_PREFIXES = ["/reset-password/", "/templates/"];

const AUTH_ENTRY_PATHS = new Set<string>([
  "/login",
  "/register/organization",
]);

function isPublicPath(pathname: string): boolean {
  if (PUBLIC_EXACT_PATHS.has(pathname)) {
    return true;
  }
  return PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function getOptimisticDashboardPath(role: unknown): string | null {
  switch (role) {
    case "student":
      return "/student/dashboard";
    case "organization":
      return "/organizer";
    case "admin":
      return "/admin";
    default:
      return null;
  }
}

function createRedirectWithCookies(
  request: NextRequest,
  destinationPath: string,
  sourceResponse: NextResponse
): NextResponse {
  const redirectUrl = request.nextUrl.clone();
  redirectUrl.pathname = destinationPath;
  redirectUrl.search = "";

  const redirectResponse = NextResponse.redirect(redirectUrl);
  for (const cookie of sourceResponse.cookies.getAll()) {
    redirectResponse.cookies.set(cookie);
  }
  return redirectResponse;
}

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabasePublishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabasePublishableKey) {
    return supabaseResponse;
  }

  const supabase = createServerClient(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        supabaseResponse = NextResponse.next({
          request,
        });
        for (const { name, value, options } of cookiesToSet) {
          supabaseResponse.cookies.set(name, value, options);
        }
      },
    },
  });

  // Refresh the auth session cookie via Supabase SSR.
  // Real authorization (role, ownership, verification gate, block state) is enforced in src/lib/auth/dal.ts.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;

  if (!user) {
    if (pathname === "/" || (!isPublicPath(pathname) && !pathname.startsWith("/api/"))) {
      return createRedirectWithCookies(request, "/login", supabaseResponse);
    }
    return supabaseResponse;
  }

  const optimisticRole =
    user.app_metadata?.role ?? user.user_metadata?.role ?? null;
  const dashboardPath = getOptimisticDashboardPath(optimisticRole);

  if (dashboardPath && (pathname === "/" || AUTH_ENTRY_PATHS.has(pathname))) {
    return createRedirectWithCookies(request, dashboardPath, supabaseResponse);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|csv)$).*)",
  ],
};
