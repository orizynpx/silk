import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_EXACT_PATHS = new Set<string>([
  "/login",
  "/register/organization",
  // Signs out blocked users; must be reachable with or without a session.
  "/auth/blocked",
]);

// /login?alasan=... carries a block notice. Never bounce it to the dashboard:
// the JWT can still look valid while the account is blocked in the database.
const BLOCKED_NOTICE_PARAM = "alasan";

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

interface AuthClaims {
  sub?: string;
  app_metadata?: { role?: unknown };
  user_metadata?: { role?: unknown };
}

function hasSupabaseAuthCookie(request: NextRequest): boolean {
  return request.cookies
    .getAll()
    .some(
      (cookie) =>
        cookie.name.startsWith("sb-") && cookie.name.includes("-auth-token")
    );
}

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const { pathname } = request.nextUrl;

  // Shared unauthenticated behavior: protected pages redirect to /login,
  // public paths and API routes pass through.
  const handleUnauthenticated = () => {
    if (
      pathname === "/" ||
      (!isPublicPath(pathname) && !pathname.startsWith("/api/"))
    ) {
      return createRedirectWithCookies(request, "/login", supabaseResponse);
    }
    return supabaseResponse;
  };

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabasePublishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (
    !supabaseUrl ||
    !supabasePublishableKey ||
    !hasSupabaseAuthCookie(request)
  ) {
    return handleUnauthenticated();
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

  // Verify the session locally from the JWT claims (JWKS is cached across
  // requests) instead of calling the Auth server on every navigation.
  // Real authorization (role, ownership, verification gate, block state) is
  // still enforced in src/lib/auth/dal.ts via getUser() + the database.
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims as AuthClaims | undefined;

  if (error || !claims?.sub) {
    return handleUnauthenticated();
  }

  const optimisticRole = claims.app_metadata?.role ?? claims.user_metadata?.role;
  const dashboardPath = getOptimisticDashboardPath(optimisticRole);

  const isBlockedNotice =
    pathname === "/login" &&
    request.nextUrl.searchParams.has(BLOCKED_NOTICE_PARAM);

  if (
    dashboardPath &&
    !isBlockedNotice &&
    (pathname === "/" || AUTH_ENTRY_PATHS.has(pathname))
  ) {
    return createRedirectWithCookies(request, dashboardPath, supabaseResponse);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|csv)$).*)",
  ],
};
