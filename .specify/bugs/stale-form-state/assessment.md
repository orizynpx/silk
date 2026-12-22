# Bug Assessment: Form state survives a successful submit (CSV sync, new event, new vacancy)

- **Slug**: stale-form-state
- **Created**: 2026-12-22
- **Source**: pasted text (the user's in-session report)
- **Verdict**: valid
- **Severity**: medium

## Report (verbatim)

> saat aku upload file csv lalu klik tombol sinkronisasi mahasiswa, file tersebut masih disitu dan tidak hilang yang dimana berarti ia masih menyimpan state sebelumnya. hal ini juga terjadi saat aku membuat lowongan/kegiatan kalau tidak salah sebagai organisasi yang dimana saat ingin membuat lowongan/kegiatan baru, state sebelumnya masih kesimpan (bantu cek mana dari keduanya yang mengalami bug tsb). kenapa bisa gitu?

The user was unsure whether the vacancy form, the event form, or both are affected. Code reading shows **both** are affected, along with the CSV sync form.

## Symptom

After a successful submit, three forms keep what was just submitted:

- **Admin student sync**: the chosen CSV file stays selected.
- **Organizer "Buat Kegiatan"**: the fields of the event just created reappear on the next visit.
- **Organizer "Tambah Lowongan"**: the fields and skill tags of the vacancy just created reappear on the next visit to the same event.

Expected: each form starts empty after a successful submit. A draft that was never submitted may still be kept (see Open Questions).

## Reproduction

**CSV sync**
1. As admin, open the student sync page and pick a valid `.csv`.
2. Click "Jalankan Sinkronisasi" and wait for "Sinkronisasi data mahasiswa selesai."
3. The file name is still shown next to "Pilih File", and "Jalankan Sinkronisasi" is still enabled for the same file.

**New event**
1. As an organizer, open `/organizer/events/new`, fill in the form and click "Buat Kegiatan".
2. You land on `/organizer/events/<id>`.
3. Open "Buat Kegiatan" again, in the same tab and without a full reload. The previous name, date and description are still filled in.

**New vacancy**
1. As an organizer, open `/organizer/events/<eventId>/vacancies/new`, fill in the division and description, add skill tags, and submit.
2. You land on `/organizer/events/<eventId>`.
3. Open the new-vacancy page for the same event again. The previous division, description and tags are still there.

A full page reload (F5) clears all three, which is consistent with the root cause below.

## Suspected Code Paths

- `next.config.ts`: `cacheComponents: true`. In Next.js 16 this keeps visited routes mounted inside React `<Activity mode="hidden">` instead of unmounting them. See `node_modules/next/dist/docs/01-app/02-guides/preserving-ui-state.md` and the section "UI state preservation" in `migrating-to-cache-components.md`.
- `src/features/students/student-sync-client.tsx:22`: `selectedFile` state. On success (lines 110-112) only `setSummary` and `router.refresh()` run. `router.refresh()` keeps client state by design, and nothing clears `selectedFile` or the native `<input type="file">` value inside `FileInput` (line 134). This happens even without navigating away: the form never resets itself.
- `src/features/events/event-form.tsx:39-50, 70-77`: `react-hook-form` holds the values. In create mode, success calls `router.replace(res.data.redirectTo)` without `reset()`. `/organizer/events/new` stays alive in `<Activity>`, so returning to it shows the old values.
- `src/features/vacancies/vacancy-form.tsx:50-51, 55-70, 116-129`: `react-hook-form` values plus the local `tags` and `tagInput` state. In create mode, success calls `router.replace(`/organizer/events/${eventId}`)` without resetting either. The new-vacancy URL is per event, so the old values come back when you return to the same event's new-vacancy page.

Checked and not affected:
- `src/features/applications/application-form.tsx:131`: already runs `setFiles([])` on success.

## Root Cause Hypothesis

With `cacheComponents` enabled, Next.js no longer unmounts a page when you navigate away. It hides the page with `<Activity>`, which preserves `useState`, `react-hook-form` internals and DOM input values. These forms were written assuming the old behavior, where navigating away or refreshing would throw the state away, so none of them clears its own state after a successful submit. For the CSV sync form there is no navigation at all, only `router.refresh()`, which never resets client state even without Activity. Confidence: **high**. The behavior matches the Next.js 16 docs, and every affected success path lacks a reset.

## Proposed Remediation

**Preferred**: reset each form in its own success handler, before navigating. This is the pattern the Next.js guide recommends under "Resetting form state on submit".

- `student-sync-client.tsx`: on success, `setSelectedFile(null)` and remount `FileInput` by bumping a `key` state, which clears the native value. This is the same approach as `avatarInputKey` in `organization-profile-form.tsx`. Keep `summary` so the result stays visible. On failure, keep the file so the user can retry.
- `event-form.tsx`: in create mode only, call `reset()` from `useForm` after `createEvent` succeeds.
- `vacancy-form.tsx`: in create mode only, call `reset()` plus `setTags([])` and `setTagInput("")` after `createVacancy` succeeds.

Unsubmitted drafts are still preserved, which Activity is meant to provide.

**Alternatives**:
- Wrap the create pages' content in `<Fragment key={useRouter().bfcacheId}>`. This resets the whole subtree on every push/replace navigation and is less code, but it also throws away unsubmitted drafts. It does not fix the CSV case, which never navigates, and the docs call `bfcacheId` mainly a migration tool.
- A `useLayoutEffect` cleanup, or a callback ref on `<form>` calling `form.reset()`, runs when Activity hides the page. It covers navigation through any link, but it does not reset `react-hook-form`'s internal values or the `tags` state by itself, and again does not fix CSV.
- Disable `cacheComponents`. This is out of proportion: it changes rendering for the whole app.

**Files likely to change**:
- `src/features/students/student-sync-client.tsx`
- `src/features/events/event-form.tsx`
- `src/features/vacancies/vacancy-form.tsx`

**Tests to add or update**:
- The unit tests run in `environment: "node"` with `renderToStaticMarkup` (see `tests/unit/file-input.test.ts`). There is no DOM or testing-library, so a component test of the reset itself is not practical without adding `jsdom` and `@testing-library/react`. Verify manually with the reproduction steps above, or with a Playwright test in `tests/e2e/` covering create → navigate → back to the create page shows empty fields.
- Regression check: an unsubmitted draft on `/organizer/events/new` is still kept after navigating away and back.

## Risks & Considerations

- Calling `reset()` before `router.replace` briefly empties the form before the navigation commits. This is barely visible, because the success path is already pending and navigating.
- Edit mode is intentionally left unchanged. After a save, the kept values equal what was saved.
- Other create flows may follow the same pattern. A quick scan of `router.replace`/`router.refresh` success paths found no other form that keeps submitted input.

## Open Questions

- [NEEDS CLARIFICATION: Should an **unsubmitted** draft on the create pages be kept when the user navigates away and comes back (current Activity behavior, which the preferred fix keeps), or should the create pages always open empty?]
- [NEEDS CLARIFICATION: Edit forms (`/organizer/events/<id>/edit`, `/organizer/vacancies/<id>/edit`) initialize state once from server props. If another organizer edits the same record, returning to a kept edit page could show outdated values. Treat as in scope, or leave for a separate bug?]
