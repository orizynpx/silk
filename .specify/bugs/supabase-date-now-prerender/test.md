# Bug Verification: Supabase server client reads Date.now() during prerender of protected layouts

- **Slug**: supabase-date-now-prerender
- **Tested**: 2026-12-21
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: verified

## Summary

The original symptom no longer reproduces. With the second fix (`await io()` in `createSupabaseServerClient()` before `createServerClient(...)`), the reporter confirmed under `npm run dev` that the "Blocking Route · Server · Next.js encountered the unstable value Date.now() while prerendering" issue no longer appears. The regression test pins the real cause, and the full suite, type-check and lint pass. No regressions were found.

History: the first fix (`io()` before `getUser()` in `resolveSessionUser`) failed verification earlier on 2026-12-21. It ran after client construction, so `@supabase/ssr`'s `onAuthStateChange` background session load still read `Date.now()` during prerender. That led to the re-assessment and the current fix.

## Checks Performed

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| Reproduction (post-fix) | Manual by reporter: `npm run dev`, sign in, navigate protected pages, inspect the Next.js dev indicator / terminal | pass | Reporter (2026-12-21): "sudah saya pastikan dan errornya sudah tidak muncul" (confirmed, the error no longer appears). The same procedure reproduced the bug after the first (failed) fix. |
| New / updated tests | `npx vitest run tests/integration/session-io-deferral.test.ts` | pass | 4/4. This test was shown **red** against the pre-fix code (`expected [ 'cookies', 'createServerClient' ] to deeply equal [ 'cookies', 'io', … ]`) before turning green. |
| Regression suite | `npx vitest run` | pass | 30 files, 81 tests. |
| Type-check | `npx tsc --noEmit -p .` | pass | exit 0 |
| Lint | `npx eslint src/lib/supabase/server.ts src/lib/auth/dal.ts tests/integration/session-io-deferral.test.ts` | pass | exit 0 |
| Static placement check | Inspect `src/lib/supabase/server.ts` | pass | `await cookies()` (line 6) → `await io()` (line 12) → `return createServerClient(...)` (line 24). |
| Production build | `npm run build` | skipped | Network-dependent and slow; not run without consent. |

## Output Excerpts

```
tests/integration/session-io-deferral.test.ts
 Test Files  1 passed (1)
      Tests  4 passed (4)

full suite
 Test Files  30 passed (30)
      Tests  81 passed (81)

tsc exit: 0
eslint exit: 0

src/lib/supabase/server.ts
6:  const cookieStore = await cookies();
12: await io();
24: return createServerClient(supabaseUrl, supabasePublishableKey, {
```

## Residual Risks

- The manual check was confirmed in summary form; the roles and pages exercised were not itemized. All protected layouts and `getCurrentUser()` pages share `createSupabaseServerClient()`, so they are covered by the same change.
- `next build` was not run, so prerender behavior in a production build is unconfirmed (the dev validation is the stricter check for this issue).
- The fix relies on `@supabase/ssr` internals (eager `onAuthStateChange` registration). A future Supabase upgrade could add new synchronous time reads; the regression test guards only the `io()` → client-construction order.
- The fix is not yet deployed. Vercel will only reflect it after the changes are committed and pushed.

## Recommendation

Close the bug. It is verified end-to-end in the dev environment, where the issue was reported, and the regression test pins the actual cause. Optionally run `npm run build` once before deploying.
