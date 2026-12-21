# Bug Fix: Logout leaves user on a broken page instead of redirecting to /login

- **Slug**: logout-redirect-error
- **Fixed**: 2026-12-21
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

`logout()` now ends with a server-side `redirect("/login")` after `signOut()`, so the action response navigates to `/login` instead of re-rendering the current protected page with no session. The client-side router redirect in `LogoutButton` is removed, because the action now handles navigation.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `src/features/auth/actions.ts` | modified | Import `redirect` from `next/navigation`; `logout()` returns `AuthActionResult<never>`. `signOut()` stays in `try/catch` (error result on failure); `redirect("/login")` sits after, outside `try/catch`. |
| `src/features/auth/logout-button.tsx` | modified | Removed `useRouter`, `router.replace`, `router.refresh`; only shows `toast.error` on failure. |
| `specs/001-committee-recruitment-platform/contracts/actions.md` | modified | `logout` row now documents the server-side redirect instead of `{ redirectTo: "/login" }`. |
| `tests/integration/logout.test.ts` | added test | Regression tests for the success (redirect) and failure (no redirect) paths. |

## Diff Highlights (optional)

```ts
export async function logout(): Promise<AuthActionResult<never>> {
  try {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  } catch {
    return { success: false, error: "Gagal keluar dari akun. Silakan coba lagi." };
  }
  redirect("/login"); // outside try/catch: redirect() throws a control-flow exception
}
```

```tsx
const result = await logout();   // on success the action redirects and never returns
if (!result.success) {
  toast.error(result.error);
}
```

## Tests Added or Updated

- `tests/integration/logout.test.ts` › "signs out and redirects to /login from inside the action": asserts `signOut` is called once and `redirect("/login")` is thrown. It would fail against the old code, which returned `{ success: true, data: { redirectTo } }`.
- `tests/integration/logout.test.ts` › "returns an error result and does not redirect when signOut fails": asserts the existing error message is returned and `redirect` is not called. This pins down that `redirect` stays outside the `try/catch`.

## Local Verification

- Commands run:
  - `npx vitest run tests/integration/logout.test.ts tests/integration/auth-lifecycle.test.ts` → 2 files, 6 tests passed.
  - `npx vitest run` (full unit + integration suite) → 29 files, 77 tests passed.
  - `npx tsc --noEmit -p .` → no errors.
  - `npx eslint src/features/auth/actions.ts src/features/auth/logout-button.tsx tests/integration/logout.test.ts` → no issues.
- Manual checks: none yet. Browser verification (logging out from `/student/dashboard`, `/organizer`, `/admin`, `/profile`) is left to `/speckit-bug-test`.

## Deviations from Assessment

- The tests went into a new file, `tests/integration/logout.test.ts`, instead of `tests/integration/auth-lifecycle.test.ts`. Testing `logout()` requires `vi.mock` of `next/navigation`, `next/headers`, `next/cache`, `@/lib/supabase/*` and `@/lib/prisma`, and `vi.mock` is hoisted file-wide. A separate file keeps those mocks from affecting the existing throttle/DAL tests. Coverage matches what the assessment asked for.

## Follow-ups

- Run `/speckit-bug-test slug=logout-redirect-error`, including a browser check. Playwright is available via `npm run test:e2e` if an E2E case is wanted.
- As the assessment noted, check whether other Server Actions that mutate auth cookies on protected pages (e.g. `changePassword`) can hit the same re-render behavior.
