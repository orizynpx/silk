# Bug Assessment: Redirect loop when the server rejects a session whose JWT the proxy still accepts

- **Slug**: invalid-session-redirect-loop
- **Created**: 2026-12-22
- **Source**: pasted text (description prepared in-session; reproduction confirmed manually by the user)
- **Verdict**: valid
- **Severity**: medium

## Report (summarized)

> Redirect loop saat sesi tidak valid di server tetapi JWT masih valid di proxy (contoh: akun dihapus admin ketika pengguna masih login). Pengguna yang sedang login lalu akunnya dihapus oleh admin akan terjebak redirect loop saat pindah halaman … Loop berhenti hanya setelah access token Supabase kedaluwarsa (~1 jam). Seharusnya: cookie sesi dihapus sekali lalu pengguna diarahkan ke /login.

The report scopes the fix to every case where the server rejects the session while auth cookies remain in the browser: a deleted Supabase user, a missing DB `User` row (`!dbUser`), and revoked sessions. The blocked-user behavior from `blocked-user-redirect-loop` must stay unchanged.

## Symptom

A signed-in user whose account an admin deletes gets stuck in a redirect loop on their next navigation. The loop runs protected page → `/login` → role dashboard → `/login` … until the access token expires. Expected: the auth cookies are cleared once and the user lands on `/login`.

## Reproduction

Confirmed manually by the user in `next dev`:

1. Sign in as a student in browser A.
2. Sign in as admin in browser B and delete that student at `/admin/users`.
3. In browser A, with the old session still in its cookies, navigate to any protected page.
4. Observe the loop `/page` → `/login` → `/student/dashboard` → `/login` → …

Not reproduced, but follows from the same code path: an auth user whose DB `User` row is missing (the `!dbUser` branch).

## Suspected Code Paths

- `src/features/admin/delete-user.ts:178` (`deleteNonAdminUserWithCascade` → `cleanupAuth`): deletes the DB row, then the Supabase Auth user. Existing access tokens stay cryptographically valid until they expire.
- `src/lib/auth/dal.ts:121` (`resolveSessionUser`): `getUser()` fails for a deleted user, so it returns `"unauthenticated"`. Nothing clears the cookies.
- `src/lib/auth/dal.ts:165-166` (`!dbUser` branch): calls `signOut()` from the render path. That is a no-op for cookies, because `setAll` in `src/lib/supabase/server.ts` swallows cookie-write errors in Server Components. Same defect class as the earlier blocked-user bug.
- `src/lib/auth/dal.ts:240-265` (`getCurrentUser` / `requireUser`): an unauthenticated result makes `requireUser()` call `redirect("/login")`, with the auth cookies still present.
- `src/proxy.ts:125-147`: `getClaims()` verifies the JWT locally. The project uses asymmetric signing keys, which is confirmed by the loop reproducing. Because the claims are valid, it redirects `/login` to the role dashboard. The `?alasan` guard from the previous fix does not apply to a plain `/login`.
- `src/lib/auth/dal.ts:219` (`endBlockedSession`) and `src/app/auth/blocked/route.ts`: the existing Route Handler signs out only the `"blocked"` status. For `"unauthenticated"` it returns `/login` without signing out.

## Root Cause Hypothesis

Confidence: **high**, since the loop reproduces. The server-side guard (`getUser()` plus the DB lookup) and the proxy (local JWT verification) disagree about whether the user is signed in, and nothing reconciles them by clearing the cookies. The earlier fix reconciled only the `"blocked"` case. In the `"unauthenticated with leftover cookie"` and `"!dbUser"` cases, the page redirects to a plain `/login` with the cookies intact. The proxy sees valid claims and bounces back to the dashboard, whose layout rejects the session again. This continues until the JWT expires and the proxy's refresh fails.

## Proposed Remediation

**Preferred**:

1. **Generalize the sign-out Route Handler.** Turn `/auth/blocked` into a general session-ending handler. Either rename it to `/auth/session-ended` and keep `/auth/blocked` as an alias, or extend the existing handler. Rename `endBlockedSession()` to something like `endInvalidSession()`. It returns:
   - `blocked`: `signOut()`, then `/login?alasan=<DB reason>`. This is the existing behavior.
   - `unauthenticated` or `!dbUser` while an auth cookie is present: `signOut()`, then `/login`.
   - `authenticated`: the role dashboard.
   - no cookie: `/login`.
2. **Manual cookie fallback.** After `signOut()` (or if it throws), the handler explicitly deletes every request cookie whose name starts with `sb-` and contains `-auth-token`. Chunked names such as `sb-…-auth-token.0` and `.1` are included. The same predicate as `hasSupabaseAuthCookie()` in `src/proxy.ts` should be used, ideally from a shared helper. This guarantees the browser reaches `/login` without auth cookies even if `signOut()` fails before it removes the session. That can happen in `@supabase/auth-js` `_signOut()`: if `getSession()` returns a non-"session missing" error, for example a refresh failure for a deleted user, it returns early without `_removeSession()`.
3. **Route page guards to the handler only when needed.** In `getCurrentUser()`:
   - On `unauthenticated` or `!dbUser`, check for a Supabase auth cookie through `cookies()`. If one is present, `redirect()` to the handler. If not, keep today's behavior: return `null`, and `requireUser()` redirects to `/login`.
   - Remove `signOut()` from the `!dbUser` render path and introduce a distinct status for it (for example `"orphaned"`) so the handler can tell the cases apart.
4. **Proxy.** `/auth/blocked` (or `/auth/session-ended`) is already public. After the fix, `/login` arrives with no auth cookie, so the existing `!hasSupabaseAuthCookie` path lets it through. The proxy needs no change unless the route is renamed, in which case the new path must be added to `PUBLIC_EXACT_PATHS`.

**Alternatives**:

- **Proxy calls `getUser()` (an Auth server round trip) instead of `getClaims()`.** This makes the proxy agree with the server. It is rejected because it adds a network call to every navigation and goes against the proxy's documented design.
- **Clear cookies in the proxy whenever `/login` is requested right after a server-side rejection.** The proxy cannot know about the rejection without extra state, such as a marker query parameter. This is more fragile than a dedicated handler.

**Files likely to change**:

- `src/lib/auth/dal.ts`
- `src/app/auth/blocked/route.ts` (extended, or moved to `src/app/auth/session-ended/route.ts`)
- `src/proxy.ts` (only if the route is renamed or the cookie predicate is shared)
- possibly a small shared helper such as `src/lib/supabase/auth-cookies.ts` for the auth-cookie predicate
- `tests/integration/blocked-session.test.ts` (update) and/or a new `tests/integration/invalid-session.test.ts`

**Tests to add or update**:

- `requireUser()` with `getUser()` failing **and** an auth cookie present redirects to the handler.
- `requireUser()` with no auth cookie redirects to `/login`, as before.
- The `!dbUser` case redirects to the handler, and `signOut` is not called during render.
- Handler for `unauthenticated` with a cookie: calls `signOut`, deletes the `sb-*-auth-token*` cookies on the response, and redirects to `/login`.
- Handler when `signOut()` throws: still deletes the cookies and still redirects to `/login`.
- Handler for `blocked`: unchanged, with the reason taken from the DB.
- Login, root and register-organization pages (which call `getCurrentUser()`) with a leftover cookie redirect to the handler and render no error.
- Regression: all of `blocked-session.test.ts` still passes.

## Risks & Considerations

- **New loop risk.** If the handler ever redirects to `/login` with auth cookies still present, `/login` → `getCurrentUser()` → handler → `/login` loops server-side. The manual cookie deletion is therefore mandatory. Tests must assert that the `Set-Cookie` headers expire the auth cookies.
- **Cookie detection in `getCurrentUser()`** reads `cookies()`, which is already used by `createSupabaseServerClient()`, so prerender and `io()` behavior do not change.
- **Chunked cookies.** `@supabase/ssr` splits large sessions into `sb-<ref>-auth-token.0`, `.1` and so on. All chunks must be cleared, along with the `-code-verifier` cookie if present.
- **Prefetch.** Partial prefetching of a protected page with a stale cookie may hit the handler and clear the cookies during the prefetch. That is acceptable, because the session is invalid anyway.
- **The dev-only instant-UI validation overlay** will again report `NEXT_REDIRECT` for these redirects. That is expected, as with the previous fix.
- **Scope.** The redirect target for an `"invalid_role"` user is unchanged (`forbidden()`).

## Open Questions

- [NEEDS CLARIFICATION: Should the handler be renamed to a generic path (e.g. `/auth/session-ended`), with `/auth/blocked` kept or removed, or should the existing `/auth/blocked` route simply handle all invalid-session cases?]
- [NEEDS CLARIFICATION: Should `/login` show a notice for a deleted or invalid session (e.g. `?pesan=sesi-berakhir` via the existing `SAFE_NOTICES`), or redirect silently?]
