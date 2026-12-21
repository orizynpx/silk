# Bug Fix: Supabase server client reads Date.now() during prerender of protected layouts

- **Slug**: supabase-date-now-prerender
- **Fixed**: 2026-12-21 (second attempt; replaces the first fix, which failed verification, see `./test.md`)
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

`createSupabaseServerClient()` now awaits `io()` after `cookies()` and **before** `createServerClient(...)`. During prerender, the Supabase client is therefore never constructed, so `@supabase/ssr`'s `onAuthStateChange` registration cannot start its background session load, which reads `Date.now()`. The first attempt's `io()` in `resolveSessionUser` (placed after client construction, too late) was removed.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `src/lib/supabase/server.ts` | modified | Import `io` from `next/cache`; `await io()` between `await cookies()` and `createServerClient(...)`, with a comment explaining the `onAuthStateChange` background read. |
| `src/lib/auth/dal.ts` | modified | Removed the first attempt's `await io()` and the `io` import from `resolveSessionUser`. A one-line comment points to where deferral now happens. |
| `tests/integration/session-io-deferral.test.ts` | rewritten test | Now guards the real cause: `cookies` → `io` → `createServerClient` order, plus the unchanged auth results. |

## Diff Highlights (optional)

```ts
// src/lib/supabase/server.ts
export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  // createServerClient() registers onAuthStateChange, which immediately starts
  // a background session load that reads Date.now(). ... defer client
  // construction to request time.
  await io();
  ...
  return createServerClient(supabaseUrl, supabasePublishableKey, { ... });
}
```

```ts
// src/lib/auth/dal.ts (resolveSessionUser)
  // Prerender deferral (io()) happens inside createSupabaseServerClient().
  const supabase = await createSupabaseServerClient();
  const { data: { user: authUser }, error } = await supabase.auth.getUser();
```

## Tests Added or Updated

`tests/integration/session-io-deferral.test.ts`, which mocks `next/headers`, `next/cache`, `@supabase/ssr` and `@/lib/prisma`, and records call order:
- "awaits io() after cookies() and before constructing the Supabase client": asserts the exact order `["cookies", "io", "createServerClient"]`.
- "session lookup constructs the client only after io()": through `getActionUser()`, asserts `io` < `createServerClient` < `getUser`.
- "still reports unauthenticated when there is no session": the result is unchanged and the DB is not queried.
- "still resolves an authenticated user": the user mapping is unchanged.

**Red/green check**: run against the pre-fix code (with `io()` only in `dal.ts`), the first two tests **failed** (`expected [ 'cookies', 'createServerClient' ] to deeply equal [ 'cookies', 'io', … ]`; `expected 2 to be less than 1`). After the fix, all four pass. The first attempt's test could not catch this bug.

## Local Verification

- Commands run:
  - `npx vitest run tests/integration/session-io-deferral.test.ts` before the fix → 2 failed / 2 passed (expected red).
  - `npx vitest run tests/integration/session-io-deferral.test.ts` after the fix → 4/4 passed.
  - `npx vitest run` (full suite) → 30 files, 81 tests passed (including `tests/integration/logout.test.ts`, which mocks `@/lib/supabase/server` wholesale).
  - `npx tsc --noEmit -p .` → exit 0.
  - `npx eslint src/lib/supabase/server.ts src/lib/auth/dal.ts tests/integration/session-io-deferral.test.ts` → exit 0.
- Manual checks: none yet. The dev-overlay check is required for `verified` and is left to `/speckit-bug-test`.

## Deviations from Assessment

None. Note: the test still lives in `tests/integration/session-io-deferral.test.ts` (rewritten in place), as the assessment specified.

## Follow-ups

- `/speckit-bug-test slug=supabase-date-now-prerender` (overwrite `test.md`, which currently records the failed first attempt). Under a clean `npm run dev`, sign in as admin (ideally also student and organization), navigate between protected pages, and confirm that no `Date.now()` "Blocking Route" issue appears in the overlay or terminal.
- If the issue persists, capture the overlay's full call stack (including ignore-listed frames) and the terminal output, then re-assess.
