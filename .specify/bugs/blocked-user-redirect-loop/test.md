# Bug Verification: Redirect loop when a logged-in user gets blocked by an admin

- **Slug**: blocked-user-redirect-loop
- **Tested**: 2026-12-22
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: verified

## Summary

The original symptom no longer reproduces. The user re-ran the assessment's reproduction manually in `next dev`: after an admin blocked a signed-in student account, the next navigation went straight to the login page with no redirect loop. The 11 new tests, the full suite (92 tests), the type-check and lint all pass. No regressions were found.

## Checks Performed

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| Reproduction (post-fix) | Manual, by the user in `next dev`: student signed in, admin blocks the account, student navigates to another page | pass | Landed directly on `/login` with no loop. Reported by the user, not observed by the agent. |
| New / updated tests | `npx vitest run tests/integration/blocked-session.test.ts` | pass | 11/11. Covers page guards, `endBlockedSession`, `GET /auth/blocked` (303, `no-store`, reason from the DB and not the query string), and proxy behavior. |
| Regression suite | `npx vitest run` | pass | 31 files, 92/92 tests. Includes `logout.test.ts`, `session-io-deferral.test.ts` and `auth-lifecycle.test.ts`. |
| Type-check | `npx tsc --noEmit -p .` | pass | exit 0 |
| Lint | `npx eslint` on the 4 changed or added files | pass | exit 0 |
| Block-reason message on `/login` | Manual browser check | not-run | Not explicitly confirmed by the user. Indirectly covered: the route handler test asserts a redirect to `/login?alasan=<DB reason>`, and `/login` rendering of `alasan` is unchanged existing behavior. |
| Auth cookie cleared after block | Manual check in DevTools | not-run | Not explicitly confirmed. Indirect evidence: the loop no longer happens, which it would if the proxy still saw a valid cookie on `/login?alasan=…`. Proxy guard B would prevent the loop on its own, however, so this does not prove that the cookie was cleared. |

## Output Excerpts

```
tests/integration/blocked-session.test.ts   Tests 11 passed (11)
Full suite   Test Files 31 passed (31)   Tests 92 passed (92)
tsc exit 0
eslint exit 0
```

In dev, the user also saw a Next.js "instant UI validation" overlay pointing at `redirect(BLOCKED_SESSION_PATH)` in `src/lib/auth/dal.ts`. This is the dev-only instant-navigation validator reporting that a `NEXT_REDIRECT` interrupted its simulated render. It is expected control flow, not a regression. The same `redirect()` existed before the fix, with a different target.

## Residual Risks

- Cookie clearing in `/auth/blocked` was verified by unit tests (mocked `signOut`) and by reading the Next.js source (`appendMutableCookies`). It was not inspected in a real browser.
- Not tested: organization accounts, accounts blocked with an empty reason (expected: plain `/login` with no message), and unblock followed by a fresh login.
- Not tested against a production build (`next build && next start`).
- Known follow-ups from `fix.md`: Option C (Supabase ban) is deferred, and the `!dbUser` path still calls `signOut()` during render.

## Recommendation

Close the bug. The reported symptom is verified fixed end to end by manual reproduction, and all automated checks pass. Optionally, confirm in the browser that the block-reason message is shown and that the `sb-…-auth-token` cookie is gone, to close the two `not-run` items. Track Option C and the `!dbUser` sign-out path as separate follow-ups.
