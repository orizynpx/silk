# Bug Fix: Form state survives a successful submit (CSV sync, new event, new vacancy)

- **Slug**: stale-form-state
- **Fixed**: 2026-12-22
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

A new shared `ResetOnHide` component remounts its children whenever Next.js hides the page in `<Activity>`. The create and edit forms for events and vacancies are wrapped in it, so they always open fresh. Edit forms are also keyed by their server values, so a record changed elsewhere shows its current data. Student CSV sync now clears the chosen file after a successful sync.

## Decisions on the assessment's open questions

1. **Unsubmitted drafts on create pages**: the user chose that create pages **always open empty**. Drafts are no longer kept when navigating away.
2. **Stale edit forms**: the user chose to **include** them in this fix.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `src/components/shared/reset-on-hide.tsx` | added | `ResetOnHide`: a `useLayoutEffect` cleanup bumps a `key` on a `Fragment` around `children`. Activity runs layout-effect cleanups when it hides a subtree, so the children remount before the page is next shown. This covers links, `router.push`/`replace` and browser back/forward. |
| `src/app/(organizer)/organizer/events/new/page.tsx` | modified | `<EventForm mode="create">` wrapped in `ResetOnHide`. |
| `src/app/(organizer)/organizer/events/[eventId]/vacancies/new/page.tsx` | modified | `<VacancyForm mode="create">` wrapped in `ResetOnHide`. This also resets `tags` and `tagInput`, because the whole component remounts. |
| `src/app/(organizer)/organizer/events/[eventId]/edit/page.tsx` | modified | `initialValues` extracted to a const. `<EventForm mode="edit">` wrapped in `ResetOnHide` and given `key={JSON.stringify(initialValues)}`. |
| `src/app/(organizer)/organizer/vacancies/[vacancyId]/edit/page.tsx` | modified | Same as the event edit page. The key includes `skillTags`, so the `tags` state is refreshed too. |
| `src/features/students/student-sync-client.tsx` | modified | On a successful sync: `setSelectedFile(null)` and bump `fileInputKey`, which is passed as `key` to `FileInput` to clear the native value. The summary stays visible. On failure the file is kept, so the user can retry. |

## Diff Highlights

```tsx
// src/components/shared/reset-on-hide.tsx
export function ResetOnHide({ children }: { children: ReactNode }) {
  const [mountKey, setMountKey] = useState(0);
  useLayoutEffect(() => {
    return () => setMountKey((k) => k + 1);
  }, []);
  return <Fragment key={mountKey}>{children}</Fragment>;
}
```

```tsx
// edit pages
<ResetOnHide>
  <EventForm key={JSON.stringify(initialValues)} mode="edit" ... initialValues={initialValues} />
</ResetOnHide>
```

## Tests Added or Updated

- None automated. As the assessment notes, unit tests run in `environment: "node"` with no DOM or testing-library, so a component-level test of the reset is not possible without new dependencies, which the assessment did not call for. The only e2e spec (`tests/e2e/indonesian-copy.spec.ts`) covers public pages and has no authenticated organizer or admin fixture. Verification is manual and belongs to `/speckit-bug-test`.

## Local Verification

- `npx tsc --noEmit -p .` → no errors.
- `npx eslint src/components/shared/reset-on-hide.tsx src/features/students/student-sync-client.tsx "src/app/(organizer)/organizer"` → no findings, including the React Compiler hook rules.
- `npx vitest run tests/unit` → 9 files, 30 tests passed.
- Manual checks: not yet done in a browser. See the reproduction steps in `assessment.md`. Additionally check:
  - Type in the "Buat Kegiatan" form without submitting, navigate away and come back (link and browser back). The form is empty.
  - Open an event's edit page, then have the record changed in another session or tab. Navigate away and back to the edit page. The new values are shown.

## Deviations from Assessment

- **Create forms use a remount-on-hide wrapper instead of `reset()` in the success handler.** The user chose that create pages always open empty, including unsubmitted drafts. A reset only in the success handler would not cover that. `ResetOnHide` covers both cases, so no `reset()` call was added to `event-form.tsx` or `vacancy-form.tsx`, and those two files are unchanged. The four organizer page files and the new shared component were not in the assessment's file list.
- **Edit forms are in scope** (open question 2). They get the same wrapper plus a content-derived `key`. `ResetOnHide` alone would remount while hidden using the props the page had then. The key makes the form remount again once fresh server props arrive.
- The `bfcacheId` alternative was rejected again: it restores state on browser back/forward, which conflicts with "always open empty".

## Follow-ups

- In development, React StrictMode runs the mount → cleanup → mount cycle once, so `ResetOnHide` remounts its children one extra time on first render. This is harmless and does not happen in production.
- Fresh edit data depends on Next.js re-fetching the dynamic page segment when you navigate back to it. Confirm this in the browser during `/speckit-bug-test`. If it does not refresh, a `router.refresh()` when the page is shown again would be needed.
- Optionally wrap `StudentSyncClient` in `ResetOnHide` too, so a file picked but not synced is also cleared when navigating away. This was not requested.
