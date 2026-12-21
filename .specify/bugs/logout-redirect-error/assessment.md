# Bug Assessment: Logout leaves user on a broken page instead of redirecting to /login

- **Slug**: logout-redirect-error
- **Created**: 2026-12-21
- **Source**: pasted text
- **Verdict**: valid
- **Severity**: medium

## Report (verbatim or summarized)

> Setelah logout, user tidak di-redirect ke /login dan tetap di halaman terakhir yang muncul "This page couldn't load. Reload to try again". Setelah reload/back baru di-redirect ke /login.

(After logout, the user is not redirected to /login and stays on the last page, which shows "This page couldn't load. Reload to try again". Only after reload/back is the user redirected to /login.)

## Symptom

Clicking "Keluar" (logout) from any protected page leaves the user on that page, which shows the Next.js error screen "This page couldn't load. Reload to try again". Expected: the session ends and the user goes straight to `/login`. The redirect only happens after a manual reload or back navigation.

## Reproduction

1. Sign in as any role (student, organization, or admin).
2. Open any protected page, for example `/student/dashboard`, `/organizer`, `/admin`, or `/profile`.
3. Click the "Keluar" button (in the sidebar of `AppShell` or on `/profile`).
4. Observed: the page shows "This page couldn't load. Reload to try again" and the URL stays the same.
5. Reload the page: the proxy now redirects to `/login`.

[NEEDS CLARIFICATION: whether it happens on every protected route or only some. Code analysis says every route under the `(admin)`, `(common)`, `(organizer)` and `(student)` layouts is affected.]

## Suspected Code Paths

- `src/features/auth/actions.ts:264-280` (`logout`): calls `supabase.auth.signOut()`, which deletes the Supabase auth cookies, then **returns** `{ redirectTo: "/login" }` instead of redirecting on the server.
- `src/features/auth/logout-button.tsx:24-33` (`handleLogout`): relies on `router.replace(result.data.redirectTo)` + `router.refresh()` on the client **after** the action resolves. It never gets that far, because the action response already carries a failed re-render (see below).
- `node_modules/next/dist/docs/01-app/02-guides/server-actions.md:47-48`: in this Next.js version, a Server Action that sets or deletes a cookie automatically re-renders the current page in the same response. A `redirect()` instead "navigates the router and streams the destination's RSC Payload".
- `src/app/(admin)/layout.tsx:8`, `src/app/(common)/layout.tsx:7`, `src/app/(organizer)/layout.tsx:12`, `src/app/(student)/layout.tsx:9`: protected layouts call `requireRole()` / `requireUser()`.
- `src/lib/auth/dal.ts:227-233` (`requireUser`): during the cookie-triggered re-render the session is gone, so `getCurrentUser()` returns `null` and `redirect("/login")` is thrown from inside the re-render of the current page, not from the action itself.
- `src/proxy.ts:67-96` (`proxy`): it runs on the action's POST, but the auth cookie is still present on that incoming request, so it lets the request through. This is why the proxy only redirects on the *next* request (reload/back).

## Root Cause Hypothesis

**Confidence: high.** `logout` deletes the auth cookies with `signOut()` but does not end the action with `redirect()`. Because cookies were mutated, Next.js re-renders the *current protected route* inside the action response. That render runs the layout guards (`requireUser` / `requireRole`) with no session, so the guard throws `redirect("/login")` partway through rendering the current page during an action refresh. The client cannot apply the resulting RSC payload and falls into the default error UI ("This page couldn't load"). The `router.replace("/login")` in `LogoutButton` never runs, because the transition fails first. The proxy cannot help: it saw the cookie on the incoming POST and only acts on the next request.

## Proposed Remediation

**Preferred**: Make the server action perform the navigation. In `logout()`, call `supabase.auth.signOut()` inside `try/catch` (return the existing error result on failure), then call `redirect("/login")` from `next/navigation` **outside** the `try/catch`. `redirect()` throws a control-flow exception that a surrounding `catch` would swallow. The action response then navigates straight to `/login` and streams its payload, instead of re-rendering the protected page. Change the return type to `AuthActionResult<never>`, because the only value ever returned is the error result. In `LogoutButton`, drop `useRouter`, `router.replace` and `router.refresh`, and keep only the `toast.error` for the failure path.

**Alternatives**:
- Make logout a Route Handler (`POST /api/auth/logout`) that signs out and returns a 303 redirect, then submit it with a plain `<form>`. This is robust and works without JS, but it adds a route and moves away from the established Server Action pattern in `contracts/actions.md`.
- Keep the client redirect but do a full navigation with `window.location.assign("/login")`. This does not fix the root cause: the action response still carries the failed re-render, so it is timing-dependent and fragile.

**Files likely to change**:
- `src/features/auth/actions.ts`: `logout()` signs out, then calls `redirect("/login")` outside `try/catch`; add the `redirect` import.
- `src/features/auth/logout-button.tsx`: remove the router-based redirect.
- `specs/001-committee-recruitment-platform/contracts/actions.md`: update the `logout` row (output is now a server-side redirect, not `{ redirectTo }`).

**Tests to add or update**:
- Unit/integration test for `logout()` in `tests/integration/auth-lifecycle.test.ts`: with `createSupabaseServerClient` mocked, assert that `signOut` is called and that `redirect("/login")` is thrown (a `NEXT_REDIRECT` error with destination `/login`).
- Unit test: when `signOut` rejects, `logout()` returns `{ success: false, error: "Gagal keluar dari akun. Silakan coba lagi." }` and does not redirect.
- Manual/E2E check: logging out from `/student/dashboard`, `/organizer`, `/admin` and `/profile` lands on `/login` with no error screen. A protected URL opened afterwards redirects to `/login`.

## Risks & Considerations

- `redirect()` must not be placed inside the `try` block, or the `catch` turns a successful logout into an error toast.
- Callers of `logout()` that expect `result.data.redirectTo` will break at type level. The only caller found is `src/features/auth/logout-button.tsx`.
- The action contract in `specs/.../contracts/actions.md` documents `{ redirectTo: "/login" }`. Update it to avoid spec drift.
- Other Server Actions that change auth cookies on a protected page (for example `changePassword`, if it rotates the session) could hit the same re-render behavior. They are not in scope here, but worth a glance during the fix.
- No security regression: the session is still cleared server-side before navigating.

## Open Questions

- [NEEDS CLARIFICATION: Is a browser/E2E test harness (e.g. Playwright) available in the project for the manual check, or should verification stay manual?]
