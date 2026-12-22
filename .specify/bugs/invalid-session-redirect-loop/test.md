# Bug Verification: Redirect loop when the server rejects a session whose JWT the proxy still accepts

- **Slug**: invalid-session-redirect-loop
- **Tested**: 2026-12-22
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: verified

## Summary

The original symptom no longer reproduces. The user re-ran the assessment's reproduction manually in `next dev`: after an admin deleted a signed-in student, the student's next navigation landed directly on `/login` with no loop. This covers the final fix, iteration 2 in `fix.md`. All automated checks pass, and no regressions were found. That includes the earlier `blocked-user-redirect-loop` tests.

## Checks Performed

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| Reproduction, iteration 1 | Manual by the user: delete a signed-in student, then navigate | fail | A new loop appeared: `/auth/blocked` → `/login` → … Diagnosed from temporary debug logs (an emptied auth cookie was counted as a session) and fixed in iteration 2. |
| Reproduction (post-fix, iteration 2) | Manual by the user: same steps | pass | Landed on `/login` with no loop. Reported by the user, not observed by the agent. |
| New / updated tests | `npx vitest run tests/integration/invalid-session.test.ts tests/integration/blocked-session.test.ts` | pass | 19/19: 9 in `invalid-session`, including the emptied-cookie regression, and 10 in `blocked-session`. |
| Regression suite | `npx vitest run` | pass | 32 files, 100/100 tests. |
| Type-check | `npx tsc --noEmit -p .` | pass | exit 0 |
| Lint | `npx eslint` on the 6 changed or added files | pass | exit 0 |
| Debug code removed | `grep -rn "TEMP DEBUG\|\[debug" src` | pass | No matches. |
| Blocked-user flow after this change | Manual re-test of block → navigate | not-run | Covered by the automated `blocked-session.test.ts` (10 tests). A manual browser re-run was not done after this fix. |
| Orphaned auth user (`!dbUser`) | Manual | not-run | Hard to produce by hand, because it needs the DB row deleted while the Auth user remains. Covered by unit tests only. |

## Output Excerpts

```
invalid-session + blocked-session   Test Files 2 passed (2)   Tests 19 passed (19)
Full suite                          Test Files 32 passed (32)  Tests 100 passed (100)
tsc exit 0
eslint exit 0
no debug logs
```

Diagnostic evidence from iteration 1, recorded in `fix.md`:

```
[debug /auth/blocked] … setCookie: [ 'sb-…-auth-token ; Path=/; Max-Age=0' ]
[debug getCurrentUser] { status: 'unauthenticated', cookies: [ 'sb-…-auth-token(len=0)' ] }
```

## Residual Risks

- The blocked-user flow was not manually re-tested after this change, which modified shared code in `dal.ts`, `route.ts` and `auth-cookies.ts`. Automated coverage is good, but one quick browser check before a demo is advisable.
- One `GET /login 307` from the proxy, right after the cookie was expired, remains unexplained. It did not break the flow.
- If Supabase Auth is temporarily unreachable, a valid user is now signed out instead of looping. This is noted as a follow-up in `fix.md`.
- Not tested against a production build (`next build && next start`) or with organization accounts.

## Recommendation

Close the bug. The reported symptom is verified fixed end to end by the user's manual reproduction, and all automated checks pass. Before a demo, run the block → navigate scenario once in the browser to confirm that the shared changes did not affect `blocked-user-redirect-loop`. Keep the follow-ups from `fix.md` (Auth-outage handling and Option C) on the backlog.
