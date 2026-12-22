/**
 * Matches the cookies @supabase/ssr uses for the session, including chunked
 * values (`sb-<ref>-auth-token.0`, `.1`, …) and the PKCE code verifier
 * (`sb-<ref>-auth-token-code-verifier`).
 */
export function isSupabaseAuthCookieName(name: string): boolean {
  return name.startsWith("sb-") && name.includes("-auth-token");
}

/**
 * True when a non-empty Supabase auth cookie is present. Empty values do not
 * count: when @supabase/ssr clears a session in the proxy it forwards the
 * cookie to the page with value "", and treating that as a live session made
 * /login bounce back to /auth/blocked forever (invalid-session-redirect-loop).
 */
export function hasSupabaseAuthCookie(
  cookies: readonly { name: string; value: string }[]
): boolean {
  return cookies.some(
    (cookie) => isSupabaseAuthCookieName(cookie.name) && cookie.value !== ""
  );
}
