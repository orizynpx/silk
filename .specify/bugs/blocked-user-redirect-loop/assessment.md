# Bug Assessment: Redirect loop when a logged-in user gets blocked by an admin

- **Slug**: blocked-user-redirect-loop
- **Created**: 2026-12-22
- **Source**: pasted text
- **Verdict**: valid
- **Severity**: medium

## Report (summarized)

> Redirect loop saat akun diblokir admin ketika pengguna masih login. Langkah: login sebagai student, admin memblokir akun tersebut, pengguna (masih dengan sesi aktif) membuka /profile → halaman terus-menerus refresh/redirect.

The reporter also named suspected causes: `signOut()` is called from a Server Component and cannot clear cookies, `proxy.ts` redirects `/login` to the dashboard, and `blockUser` does not revoke the Supabase session.

## Symptom

A user who is blocked while still signed in, and who then navigates to any protected page (for example `/profile`), gets stuck. The page keeps "refreshing" during client-side navigation, or the browser shows "too many redirects" on a full load. Expected: the user is signed out once and lands on `/login?alasan=<reason>` with the blocked message.

## Reproduction

1. Sign in as a student (or organization) user in browser A.
2. In browser B, sign in as admin and block that user from `/admin/users`.
3. In browser A, without reloading the session, navigate to `/profile` (or any page under the `(common)`, `(student)` or `(organizer)` layouts).
4. Observe the loop `/profile` → `/login?alasan=…` → `/student/dashboard` → `/login?alasan=…` → … until the Supabase access token expires (default about 1 hour).

## Suspected Code Paths

- `src/lib/auth/dal.ts:resolveSessionUser()`: when `blockedAt !== null` it calls `supabase.auth.signOut()`. That code runs inside Server Components (layouts and pages via `requireUser()`).
- `src/lib/supabase/server.ts:29-38` (`setAll`): cookie writes throw inside Server Components and the empty `catch {}` swallows the error, so `signOut()` never deletes the `sb-*-auth-token` cookies.
- `src/lib/auth/dal.ts:getCurrentUser()`: redirects a blocked user to `/login?alasan=…` while the auth cookies are still present.
- `src/proxy.ts:125-132`: verifies the session only from JWT claims (`getClaims()`) and redirects any request for `/login` (an `AUTH_ENTRY_PATHS` member) to the role dashboard when the claims are valid. It knows nothing about the block state.
- `src/app/(student)/layout.tsx`, `src/app/(common)/layout.tsx` and the other protected layouts call `requireUser()`, which detects the block again and redirects back to `/login`, which closes the loop.
- `src/features/admin/actions.ts:blockUser()` (around line 459): only sets `blockedAt` and `blockReason` in the database. It does not revoke the user's Supabase sessions or refresh tokens, so the JWT stays valid until it expires.

## Root Cause Hypothesis

Confidence: **high**. Blocked-user detection happens in Server Components, where cookies cannot be modified. The `signOut()` call there silently does nothing to the browser's cookies, and the redirect to `/login` arrives with a still-valid JWT. The proxy treats any valid JWT on `/login` as "already signed in" and sends the user to their dashboard. The dashboard's layout detects the block again and redirects to `/login`, which produces an infinite loop. The loop ends only when the access token expires and the proxy's token refresh fails. On a refresh attempt the session was already revoked server-side by the earlier `signOut()` call (which still hits the Auth API even though the cookie write fails).

## Proposed Remediation

**Preferred** (A + B):

- **A. Sign out in a context that can write cookies.** Add a Route Handler, for example `src/app/auth/blocked/route.ts` (GET). It creates the server Supabase client, calls `signOut()` (cookies are writable in Route Handlers), and then responds with a redirect to `/login?alasan=<reason>`. The reason is read from the database for the current user, or passed through a sanitized query parameter. In `src/lib/auth/dal.ts`, `getCurrentUser()` redirects blocked users to `/auth/blocked` instead of `/login`. `resolveSessionUser()` stops calling `signOut()` from the render path, because it is a no-op there and misleading. Server Actions (`getActionUser`) keep returning `BLOCKED` as they do today. `/auth/blocked` must be added to the proxy's public paths so that an unauthenticated request does not bounce.
- **B. Defensive guard in the proxy.** In `src/proxy.ts`, do not redirect `/login` to the dashboard when the request carries `alasan` (or a dedicated marker such as `pesan`). This guarantees the blocked message can always render even if cookie clearing fails for some other reason.

**Alternatives** (optional):

- **C. Revoke sessions when blocking.** In `blockUser()`, after the transaction commits, use `createSupabaseAdminClient()` to ban the user (`auth.admin.updateUserById(authUserId, { ban_duration: … })`) and/or sign out all of their sessions. The refresh token is then dead immediately. Trade-offs: `unblockUser()` must lift the ban, two sources of truth (DB `blockedAt` and the Supabase ban) must stay in sync, and an access token still lives until it expires, so A and B are still needed. Recommended as a follow-up hardening.
- **Check the block state in the proxy.** Query the database or Supabase on every request. Rejected because it adds a DB round trip per navigation and goes against the proxy's design comment (optimistic checks only).

**Files likely to change**:

- `src/lib/auth/dal.ts`
- `src/proxy.ts`
- `src/app/auth/blocked/route.ts` (new; place it in a route group or at the top level so that no protected layout wraps it)
- `src/features/admin/actions.ts` (only if C is adopted, together with `unblockUser`)
- `tests/integration/auth-lifecycle.test.ts` or a new `tests/integration/blocked-session.test.ts`

**Tests to add or update**:

- `getCurrentUser()` / `requireUser()` for a blocked user redirects to `/auth/blocked` and does not call `signOut()` in the render path.
- The `/auth/blocked` route handler calls `signOut()`, clears the auth cookies on the response, and redirects to `/login?alasan=<reason>`. With no session, it redirects to `/login`.
- The proxy does not redirect `/login?alasan=…` to the dashboard, even with valid claims. It still redirects a plain `/login` for a signed-in user.
- (If C) `blockUser()` calls the Supabase admin ban and `unblockUser()` lifts it. Both are mocked.

## Risks & Considerations

- **Open redirect / injection**: if the reason travels in the query string, it must only be rendered as text on `/login` (as today). Never build a redirect target from user input. Prefer reading the reason from the database inside the route handler.
- **Route placement**: `/auth/blocked` must not sit under a layout that calls `requireUser()`, or the loop reappears. It must also be in `PUBLIC_EXACT_PATHS` in the proxy.
- **Next.js version differences**: AGENTS.md warns that this Next.js version has breaking changes. Check `node_modules/next/dist/docs/` for Route Handler and `cookies()` semantics before implementing, especially with `cacheComponents` and `io()`.
- Blocked users who are on a page that makes only Server Action calls still receive the `BLOCKED` error result. That behavior is unchanged and acceptable.
- Option C touches Supabase Auth state. A failed admin API call must not roll back the DB block. Log it and continue.

## Decisions (2026-12-22)

- **Scope**: implement A + B only. Option C (Supabase ban/revoke on `blockUser`) is deferred to a separate follow-up.
- **Block reason source**: `/auth/blocked` reads `blockReason` from the database for the current session user (no reason in the query string into `/auth/blocked`). It then redirects to `/login?alasan=<reason>` so the existing login page rendering keeps working.

## Open Questions

- None.
