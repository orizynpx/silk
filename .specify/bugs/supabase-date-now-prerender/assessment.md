# Bug Assessment: Supabase server client reads Date.now() during prerender of protected layouts

- **Slug**: supabase-date-now-prerender
- **Created**: 2026-12-21 (re-assessment; supersedes the first assessment of the same date, whose fix failed verification, see `./test.md`)
- **Source**: pasted text
- **Verdict**: valid
- **Severity**: medium

## Report (verbatim or summarized)

> Blocking Route · Server
> Next.js encountered the unstable value Date.now() while prerendering.
> This value can change between renders, so it must be either prerendered or computed later.
>
> src\app\(admin)\layout.tsx (27:7) @ AdminLayout
> `<AdminShell>{children}</AdminShell>` inside `<Suspense fallback={<PageLoading />}>`

Re-assessment context: the first fix (`await io()` before `supabase.auth.getUser()` in `resolveSessionUser`) did not resolve it. The reporter confirmed the issue still appears after a clean `npm run dev` restart, a new tab and cleared session cookies. It shows right after admin login and again on every navigation between protected pages.

## Symptom

Under `npm run dev`, the Next.js dev overlay reports a "Blocking Route" server issue, "encountered the unstable value Date.now() while prerendering", attributed to `AdminShell` (`src/app/(admin)/layout.tsx:27`). It appears immediately after signing in and on each protected-page navigation. Expected: protected layouts prerender cleanly, and all session-dependent work (including Supabase's) runs at request time behind the existing `<Suspense>` fallback.

## Reproduction

1. `npm run dev` (with `cacheComponents: true` and `partialPrefetching: true` in `next.config.ts`).
2. Open `/login` in a fresh tab and sign in as admin. `LoginForm` calls `router.replace("/admin")` (`src/features/auth/login-form.tsx:45`).
3. Observed: the dev overlay shows the `Date.now()` "Blocking Route" issue at `AdminShell`.
4. Navigate to another protected page: the issue is reported again.

Confirmed by the reporter on 2026-12-21, both before and after the first fix, and after a clean restart.

## Suspected Code Paths

- `src/lib/supabase/server.ts:4-33` (`createSupabaseServerClient`): awaits `cookies()`, then calls `createServerClient(...)` from `@supabase/ssr`. This is the point where the unstable read gets scheduled.
- `node_modules/@supabase/ssr/dist/main/createServerClient.js`: builds the client with `skipAutoInitialize: true`, so construction itself does not initialize. It then immediately calls `client.auth.onAuthStateChange(async (event) => { ... })`.
- `node_modules/@supabase/auth-js/dist/main/GoTrueClient.js:3636` (`onAuthStateChange`): starts a fire-and-forget async task: `await this.initializePromise` → `_emitInitialSession(id)` → `_useSession` → `__loadSession`.
- `node_modules/@supabase/auth-js/dist/main/GoTrueClient.js:2513-2541` (`__loadSession`): reads `Date.now()` for the session-expiry check (`currentSession.expires_at * 1000 - Date.now()`). This is the flagged read.
- `src/lib/auth/dal.ts:114-123` (`resolveSessionUser`): calls `createSupabaseServerClient()` **before** the `await io()` added by the first fix, so the background task above is already scheduled when `io()` suspends. `io()` cannot stop it.
- `node_modules/next/dist/server/request/io.js`: confirms that `io()` returns a hanging promise in `prerender` / `prerender-runtime`, and in dev requests resolves only at the Dynamic render stage. `io()` works, but only for code that runs after it.
- `src/app/(admin)/layout.tsx:7-8`, `src/app/(common)/layout.tsx:7`, `src/app/(organizer)/layout.tsx:12`, `src/app/(student)/layout.tsx:9`, plus `getCurrentUser()` pages (`src/app/page.tsx:6`, `src/app/(auth)/login/page.tsx:18`, `src/app/(auth)/register/organization/page.tsx:8`): all reach `resolveSessionUser`, which explains why the issue repeats on every protected navigation.
- Not affected: `src/proxy.ts:98` (`createServerClient` runs in the proxy, not during prerender).

Ruled out during re-assessment:
- Client auto-initialization at construction: disabled by `skipAutoInitialize: true` in `@supabase/ssr`.
- Other Supabase packages: the only `Date.now()` reads in the server-side Supabase packages are in `auth-js` (`GoTrueClient.js`, `lib/helpers.js`). `phoenix` (realtime) is not exercised on this path.
- Stale overlay / old build: ruled out by the reporter's clean restart.

## Root Cause Hypothesis

**Confidence: high.** With `cacheComponents` and `partialPrefetching`, protected routes are prerendered with session cookies available, so `await cookies()` no longer stops the render. `createSupabaseServerClient()` then constructs the Supabase client, and `@supabase/ssr` immediately registers `onAuthStateChange`. In `auth-js`, that registration starts a background, un-awaited task which loads the session and reads `Date.now()` to check expiry. Because this task is scheduled during client construction, any `io()` placed later (the first fix put it before `getUser()`) is too late. The task runs on its own and performs the unstable read while Next.js is still prerendering. Next.js attributes the read to the rendering component, `AdminShell`.

## Proposed Remediation

**Preferred**: Defer **client construction** to request time. In `createSupabaseServerClient()` (`src/lib/supabase/server.ts`), add `await io()` (from `next/cache`) after `await cookies()` and **before** `createServerClient(...)`. During prerender, `io()` returns a hanging promise, so the client and its `onAuthStateChange` background task are never created. At request time, `io()` resolves (immediately in production; at the Dynamic stage or via `setTimeout(0)` in dev), so the behavior is unchanged. This covers every server-side caller in one place: `resolveSessionUser` (layouts and pages) and the Server Actions in `src/features/auth/actions.ts` and `src/features/organizations/register.ts`. For those actions `io()` is effectively a no-op. Remove the now-redundant `await io()` and its `next/cache` import from `resolveSessionUser` in `src/lib/auth/dal.ts`, so there is a single, clearly documented deferral point.

**Alternatives**:
- Move `await io()` to the very start of `resolveSessionUser` (before `createSupabaseServerClient()`). This fixes the reported path, but leaves any other Server Component that creates a client exposed. Narrower than the preferred fix.
- Pass custom options so `@supabase/ssr` does not register `onAuthStateChange`. This is not supported by `createServerClient`, which always registers it, so it would require patching the library.
- Disable `partialPrefetching`. This hides the symptom and gives up the feature.

**Files likely to change**:
- `src/lib/supabase/server.ts`: import `io` from `next/cache`; `await io()` between `await cookies()` and `createServerClient(...)`, with a comment explaining the `onAuthStateChange` background read.
- `src/lib/auth/dal.ts`: remove the redundant `await io()` and the `io` import added by the first fix.
- `tests/integration/session-io-deferral.test.ts`: rewrite so it guards the real cause (see below).

**Tests to add or update**:
- Replace the current call-order test with one targeting `createSupabaseServerClient()`. Mock `next/headers` (`cookies`), `next/cache` (`io`) and `@supabase/ssr` (`createServerClient`), recording call order. Assert the order is `cookies` → `io` → `createServerClient`. This test must fail against the current code, where `createServerClient` is called without a preceding `io()`.
- Keep a check that `getActionUser()` still returns `UNAUTHENTICATED` / the mapped user (existing assertions), adjusted to the new mocks.
- Full `npx vitest run`; in particular `tests/integration/logout.test.ts` mocks `@/lib/supabase/server` wholesale and must keep passing.
- Manual (required for `verified`): clean `npm run dev`, sign in as admin (and ideally student/organization), navigate between protected pages, and confirm that no `Date.now()` "Blocking Route" issue appears in the overlay or terminal.

## Risks & Considerations

- `io()` must sit **before** `createServerClient(...)`. Anything later repeats the failed first fix.
- Server Actions now pass through `io()`. In production it resolves immediately. In dev, outside staged rendering, it resolves via `setTimeout(0)` (`makeDevtoolsIOAwarePromise` in `node_modules/next/dist/server/dynamic-rendering-utils.js`), so there is no hang. This adds negligible latency.
- If a route handler or other non-render context imports `createSupabaseServerClient`, `io()` resolves there too (no work store, or `request` type), so there is no behavior change.
- The per-session App Shell for protected routes will contain the `PageLoading` fallback instead of user-specific shell content. This is expected, and auth data belongs at request time.
- Unit tests can only prove call order. Final confirmation must come from the dev overlay, because the first fix passed its unit test yet failed in the browser.
- No security impact: authorization still runs on every request.

## Open Questions

- [NEEDS CLARIFICATION: Is the same issue reported when signing in as student/organization (landing on `/student/dashboard` / `/organizer`)? It is expected, since the code path is the same.]
