# Bug Verification: Logout leaves user on a broken page instead of redirecting to /login

- **Slug**: logout-redirect-error
- **Tested**: 2026-12-21
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: verified

## Summary

The original symptom no longer reproduces: per the reporter's manual browser check, logging out now lands on `/login` instead of showing "This page couldn't load". The new regression tests and the full unit/integration suite pass, type-check and lint are clean, and no regressions were found.

## Checks Performed

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| Reproduction (post-fix) | Manual in browser (`npm run dev`): sign in, click "Keluar", observe destination | pass | Performed and reported by the reporter on 2026-12-21 ("sepertinya bug sudah diatasi"). Exact roles/pages exercised were not itemized (see Residual Risks). |
| New / updated tests | `npx vitest run tests/integration/logout.test.ts` | pass | 2/2: success path throws `redirect("/login")`; `signOut` failure returns error result without redirect. |
| Regression suite | `npx vitest run` | pass | 30 files, 80 tests. |
| Type-check | `npx tsc --noEmit -p .` | pass | exit 0 |
| Lint | `npx eslint src/features/auth/actions.ts src/features/auth/logout-button.tsx tests/integration/logout.test.ts` | pass | exit 0 |
| E2E (Playwright) | — | not-run | No logout E2E spec exists; requires a seeded test account and running app. Not added in this fix. |

## Output Excerpts

```
tests/integration/logout.test.ts
 Test Files  1 passed (1)
      Tests  2 passed (2)

full suite
 Test Files  30 passed (30)
      Tests  80 passed (80)

tsc exit: 0
eslint exit: 0
```

## Residual Risks

- The manual check was reported in summary form; it was not itemized which roles (admin / student / organization) and which pages (dashboard, `/profile`, nested pages) were tried, nor whether the Back button / direct protected-URL / cookie-cleared checks were done. The fix is in the shared `logout()` action and `LogoutButton`, so all roles and pages use the same path, but coverage was not individually confirmed.
- The `signOut` failure path (offline) is covered by a unit test only, not exercised in a browser.
- No automated E2E guard: a future change to the action/redirect flow would be caught only by the unit test, not an in-browser check.

## Recommendation

Close the bug — the symptom no longer reproduces in the browser and the regression tests pin the fix. Optionally, spot-check logout for the remaining roles and from `/profile`, and consider adding a Playwright logout spec once a test account setup exists.
