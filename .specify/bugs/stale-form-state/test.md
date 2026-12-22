# Bug Verification: Form state survives a successful submit (CSV sync, new event, new vacancy)

- **Slug**: stale-form-state
- **Tested**: 2026-12-22
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: verified

## Summary

The user reproduced the bug manually in the browser after the fix and reports that form state is no longer kept. Type-check, lint and the unit suite pass, and no regressions were found.

## Checks Performed

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| Reproduction (post-fix) | Manual, by the user in the browser, following `assessment.md` § Reproduction (CSV sync, "Buat Kegiatan", "Tambah Lowongan") | pass | User report: "sudah ku tes. statenya sudah tidak tersimpan lagi dan bug berhasil diatasi". Performed by the user, not by the agent. |
| New / updated tests | none | not-run | No automated tests were added (see `fix.md` § Tests Added or Updated): unit tests run in `environment: "node"` without a DOM, and no authenticated e2e fixture exists. |
| Regression suite (unit) | `npx vitest run tests/unit` | pass | 9 files, 30 tests. |
| Regression suite (integration) | `tests/integration/*` | skipped | Needs the database / Supabase (network-dependent). The changed code is client components and page JSX. No server actions changed. |
| Type-check | `npx tsc --noEmit -p .` | pass | Exit 0, no output. |
| Lint | `npx eslint src/components/shared/reset-on-hide.tsx src/features/students/student-sync-client.tsx "src/app/(organizer)/organizer"` | pass | Exit 0, including the React Compiler hook rules. |

## Output Excerpts

```
Test Files  9 passed (9)
     Tests  30 passed (30)
tsc exit 0
eslint exit 0
```

## Residual Risks

- No automated regression test exists. A future change that removes `ResetOnHide` or the `FileInput` key would bring the bug back silently. An authenticated Playwright e2e test would close this gap.
- The user's report covers the reproduction steps in general terms. Two cases added by the decisions made during the fix were not confirmed separately:
  - Edit pages showing fresh data after the record was changed in another session.
  - Unsubmitted drafts being cleared when using browser back/forward rather than a link.
- In development, StrictMode causes one extra remount of children wrapped in `ResetOnHide`. This is harmless and does not occur in production.

## Recommendation

Close the bug. It is verified by the user's manual reproduction in the browser together with a passing type-check, lint and unit suite. Consider adding an authenticated e2e test for create → navigate → return later.
