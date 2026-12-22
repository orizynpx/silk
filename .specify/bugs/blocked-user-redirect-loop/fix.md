# Bug Fix: Redirect loop when a logged-in user gets blocked by an admin

- **Slug**: blocked-user-redirect-loop
- **Fixed**: 2026-12-22
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

Blocked users are no longer signed out from inside Server Components, where cookie writes are dropped. Page guards now redirect them to a new Route Handler, `/auth/blocked`. That handler reads the block reason from the database, calls `signOut()` (cookies are writable there, so the auth cookies are actually cleared), and redirects with a 303 to `/login?alasan=<reason>`. As a safety net, the proxy no longer bounces `/login?alasan=…` to the role dashboard. Option C (Supabase ban on block) is deferred, as decided.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `src/lib/auth/dal.ts` | modified | `resolveSessionUser()` no longer calls `signOut()` for blocked users. `getCurrentUser()` redirects blocked users to `/auth/blocked`. New exports: `BLOCKED_SESSION_PATH`, `buildBlockedLoginPath()`, `endBlockedSession()`. |
| `src/app/auth/blocked/route.ts` | added | GET handler. Calls `endBlockedSession()` and returns a 303 redirect with `Cache-Control: no-store`. |
| `src/proxy.ts` | modified | `/auth/blocked` added to `PUBLIC_EXACT_PATHS`. `/login` is not redirected to the dashboard when the `alasan` query parameter is present. |
| `tests/integration/blocked-session.test.ts` | added test | 11 tests covering page guards, `endBlockedSession`, the route handler and the proxy. |

## Diff Highlights

```ts
// src/lib/auth/dal.ts – getCurrentUser()
if (result.status === "blocked") {
  redirect(BLOCKED_SESSION_PATH); // "/auth/blocked"
}

// src/lib/auth/dal.ts – endBlockedSession() (used only by the Route Handler)
if (result.status === "blocked") {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut().catch(() => {});
  return buildBlockedLoginPath(result.reason); // reason from DB
}
```

```ts
// src/proxy.ts
const isBlockedNotice =
  pathname === "/login" && request.nextUrl.searchParams.has(BLOCKED_NOTICE_PARAM);
if (dashboardPath && !isBlockedNotice && (pathname === "/" || AUTH_ENTRY_PATHS.has(pathname))) { … }
```

## Tests Added or Updated

- `blocked-session.test.ts › page guards › send a blocked user to /auth/blocked without signing out in render`: `requireUser()` redirects to `/auth/blocked` and `signOut` is not called.
- `… › page guards › still return an active user unchanged`: no regression for active users.
- `… › endBlockedSession › signs out and returns /login with the reason read from the database`: reason is trimmed and URL-encoded, and `signOut` is called once.
- `… › returns plain /login when the block has no reason`
- `… › does not sign out an active user and sends them to their dashboard`
- `… › sends a visitor without a session to /login`
- `… › ignores any reason passed in the query string`: the route handler returns a 303 to `/login?alasan=<DB reason>` and sets `no-store`.
- `… › builds the login path safely`: empty or whitespace reasons and special characters are handled.
- `… › proxy › does not bounce /login?alasan=… to the dashboard on a valid JWT`
- `… › proxy › still redirects a signed-in user away from plain /login`
- `… › proxy › lets /auth/blocked through for signed-in and anonymous requests`

## Local Verification

- Commands run:
  - `npx vitest run`: 31 files, 92 tests passed.
  - `npx vitest run tests/integration/blocked-session.test.ts`: 11 tests passed.
  - `npx tsc --noEmit -p .`: no errors.
  - `npx eslint` on the changed files: no errors.
- Verified in the Next.js source (`node_modules/next/dist/server/route-modules/app-route/module.js`, `appendMutableCookies`) that cookies written through `cookies()` in a Route Handler are merged into the returned response, including `NextResponse.redirect`.
- Manual checks: not done yet. The real browser flow (block while signed in, then navigate) is left for `/speckit-bug-test`.

## Deviations from Assessment

- Server Actions (`getActionUser()`) also use `resolveSessionUser()`. They used to sign blocked users out there, which did work, because Server Actions can write cookies. They now only return the `BLOCKED` result. Cookies are cleared on the user's next page navigation via `/auth/blocked`. This is functionally equivalent: every request still rejects the blocked user, because the DB is checked each time. It keeps a single sign-out path.
- `/auth/blocked` sends an active (non-blocked) user to their dashboard and a visitor without a session to `/login`. The assessment did not specify this. These are sensible defaults that avoid dead ends.

## Follow-ups

- **Option C (deferred)**: ban or revoke the Supabase session in `blockUser()` and lift it in `unblockUser()`. The login form must keep showing the block reason when Supabase rejects a banned user.
- `resolveSessionUser()` still calls `signOut()` in the render path when the auth user has no matching DB user (`!dbUser`). That call has the same silent no-op problem and could produce a similar loop for orphaned auth accounts. Consider routing that case through a Route Handler too.
- Prefetching a protected page for a blocked user may hit `/auth/blocked` and sign the user out during the prefetch. That is acceptable, since the user is blocked anyway.
