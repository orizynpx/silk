# Bug Fix: Redirect loop when the server rejects a session whose JWT the proxy still accepts

- **Slug**: invalid-session-redirect-loop
- **Fixed**: 2026-12-22
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

Every session the server rejects while Supabase auth cookies are still present now goes through the existing `/auth/blocked` Route Handler: a deleted Auth user, an orphaned Auth user with no `User` row, or a blocked account. The handler signs out and also expires every `sb-*-auth-token*` cookie explicitly, so the browser reaches `/login` without a JWT that the proxy would bounce back to the dashboard. `signOut()` is no longer called from the render path for orphaned users.

## Decisions (user, 2026-12-22)

Resolves the assessment's Open Questions:

1. **Extend `/auth/blocked`.** No new route or rename.
2. **Redirect to `/login` with no notice** for deleted or invalid sessions. Blocked users still get `?alasan=<DB reason>`.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `src/lib/supabase/auth-cookies.ts` | added | Shared `isSupabaseAuthCookieName()` / `hasSupabaseAuthCookie()`. They cover chunked `.0`/`.1` cookies and `-code-verifier`. `hasSupabaseAuthCookie()` ignores empty values (iteration 2). |
| `src/lib/auth/dal.ts` | modified | New `"orphaned"` status (no `signOut()` during render). `getCurrentUser()` redirects `unauthenticated`/`orphaned` to `/auth/blocked` only when an auth cookie is present, and otherwise returns `null` as before. `endBlockedSession()` is replaced by `endInvalidSession()`, which returns `{ destination, clearAuthCookies }` and swallows `signOut()` errors. `getActionUser()` maps `orphaned` to `UNAUTHENTICATED`. |
| `src/app/auth/blocked/route.ts` | modified | Uses `endInvalidSession()`. When `clearAuthCookies` is set, it sets `Max-Age=0` (path `/`) on every request cookie that matches the auth-cookie predicate. |
| `src/proxy.ts` | modified | Uses the shared predicate. No behavior change. |
| `tests/integration/invalid-session.test.ts` | added test | 8 tests (see below). |
| `tests/integration/blocked-session.test.ts` | updated test | Adapted to `endInvalidSession()`. The "visitor without a session" case was removed because its expectation changed (see Deviations) and is now covered in `invalid-session.test.ts`. |

## Diff Highlights

```ts
// src/lib/auth/dal.ts – getCurrentUser()
if (result.status === "unauthenticated" || result.status === "orphaned") {
  if (await requestHasSupabaseAuthCookie()) {
    redirect(BLOCKED_SESSION_PATH); // "/auth/blocked"
  }
  return null;
}
```

```ts
// src/app/auth/blocked/route.ts
const { destination, clearAuthCookies } = await endInvalidSession();
const response = NextResponse.redirect(new URL(destination, request.url), 303);
if (clearAuthCookies) {
  for (const { name } of request.cookies.getAll()) {
    if (isSupabaseAuthCookieName(name)) {
      response.cookies.set(name, "", { path: "/", maxAge: 0 });
    }
  }
}
```

## Tests Added or Updated

`tests/integration/invalid-session.test.ts`:

- `page guards › send a deleted user with leftover auth cookies to /auth/blocked`
- `page guards › send an orphaned auth user to /auth/blocked without signing out in render`
- `page guards › keep the old behavior without auth cookies: plain /login`
- `page guards › server actions report an orphaned session as unauthenticated`
- `GET /auth/blocked › signs out a deleted user, expires every auth cookie and redirects to /login`: all chunked cookies and the code-verifier cookie are expired, and the unrelated cookie is left alone.
- `GET /auth/blocked › still expires the cookies and redirects when signOut() throws`
- `GET /auth/blocked › redirects to /login without a message for a deleted user`
- `GET /auth/blocked › does not touch the cookies of an active user`

`tests/integration/blocked-session.test.ts`: 10 tests still pass against `endInvalidSession()`. The blocked flow is unchanged: the reason comes from the DB, the query string is ignored, and the proxy guards still apply.

## Local Verification

- Commands run:
  - `npx vitest run`: 32 files, 99 tests passed.
  - `npx vitest run tests/integration/invalid-session.test.ts tests/integration/blocked-session.test.ts`: 18 passed.
  - `npx tsc --noEmit -p .`: exit 0.
  - `npx eslint` on the 6 changed or added files: exit 0.
- Checked `@supabase/auth-js` `_signOut()`: 401, 403 and 404 responses from a deleted user are ignored and the session is removed. A `getSession()` error returns early without removing it. The explicit cookie expiry covers that path.
- Manual checks: not yet run. Left for `/speckit-bug-test`: delete a signed-in student, then navigate.

## Iteration 2: empty auth cookie loop (2026-12-22)

After the first version, the user's manual test in `next dev` showed a new loop: `/auth/blocked` 303 → `/login` 200 → `/auth/blocked` → … Temporary debug logging (cookie names and value lengths only) showed this:

```
[debug /auth/blocked] { destination: '/login', clearAuthCookies: true,
  requestCookies: [ 'sb-…-auth-token(len=2778)' ],
  setCookie: [ 'sb-…-auth-token ; Path=/; Max-Age=0' ] }
[debug getCurrentUser] { status: 'unauthenticated',
  cookies: [ 'sb-…-auth-token(len=0)' ] }
```

The handler did expire the cookie. The `/login` render then still saw an `sb-…-auth-token` cookie with an **empty value**, most likely forwarded by the proxy after `@supabase/ssr` cleared the session. Because the predicate matched on the name alone, `getCurrentUser()` counted that empty cookie as a live session and redirected to `/auth/blocked` again.

**Fix:** `hasSupabaseAuthCookie()` in `src/lib/supabase/auth-cookies.ts` now ignores cookies whose value is `""`. The proxy shares the predicate, so empty cookies no longer trigger a Supabase client there either. `isSupabaseAuthCookieName()`, which the handler uses to decide which cookies to expire, still matches on the name, so empty leftovers are cleaned up too.

**Test added:** `invalid-session.test.ts › page guards › treat an emptied auth cookie as no session (no bounce back to /auth/blocked)`.

**Re-verification:**
- `npx vitest run`: 32 files, 100 tests passed.
- `tsc` and `eslint`: clean.
- The user confirmed manually that after an admin deletes a signed-in account, the user lands on `/login` with no loop.
- The temporary debug logs have been removed from `route.ts` and `dal.ts`.

**Unexplained:** one `GET /login 307` from the proxy appeared right after the cookie was expired. It did not prevent the fix from working and was not investigated further.

## Deviations from Assessment

- **A visitor with an auth cookie but an unauthenticated session is now signed out.** The previous behavior of `/auth/blocked` (plain `/login`, no sign-out) is gone. This follows directly from the assessment, but it changed one existing test expectation in `blocked-session.test.ts`, which was removed and re-covered.
- **Server Actions no longer sign out orphaned users.** They used to, and that worked, because actions can write cookies. They now return `UNAUTHENTICATED`, and the cookies are cleared on the next page navigation through `/auth/blocked`. This is the same trade-off as in `blocked-user-redirect-loop` and keeps a single sign-out path.
- **`/auth/blocked` keeps its name** even though it now handles more than blocked users, as the user decided. The constant `BLOCKED_SESSION_PATH` and its doc comment explain the wider role.

## Follow-ups

- **Transient Auth outages.** If `getUser()` fails because the Auth server is briefly unreachable, a user with valid cookies is now signed out instead of looping. That is a better failure mode than the loop, but worth knowing. Distinguishing network errors from 401, 403 and 404 is possible later.
- **Option C** from `blocked-user-redirect-loop`, banning the Supabase user on block, is still deferred.
- **Optional rename** of `/auth/blocked` to a generic name if the team later prefers one. The route is internal and only passed through briefly, so this is purely cosmetic.
