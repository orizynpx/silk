# Bug Assessment: Native file inputs: "No file chosen" text is clickable and shown in English

- **Slug**: native-file-input-ux
- **Created**: 2026-12-22
- **Source**: pasted text (description prepared in-session from the user's report)
- **Verdict**: valid
- **Severity**: low

## Report (summarized)

> Input file bawaan browser — teks "No file chosen" ikut bisa diklik dan teksnya berbahasa Inggris. … Seharusnya hanya tombol pemilih file yang bisa diklik; teks status file bersifat read-only. … tombol "Choose File" dan teks "No file chosen" mengikuti bahasa browser (bahasa Inggris), padahal seluruh UI berbahasa Indonesia.

The user's original report: "saat aku ingin mengupload sesuatu, tulisan 'No file chosen' nya clickable (harusnya read-only)."

## Symptom

On three upload forms, clicking the "No file chosen" status text, or the empty space to its right across the full row, opens the file picker. Only the picker button should do that, and the status text should be inert. The button and status text ("Choose File" / "No file chosen") also follow the browser's locale, so they appear in English while the app is Indonesian (`<html lang="id">`).

## Reproduction

1. Open one of these upload forms:
   - a vacancy application form (PDF attachments),
   - the organization profile form (logo/photo), or
   - admin student sync (CSV).
2. Click the "No file chosen" text, or the blank area to its right. The file picker opens.
3. Observe that the button and status text are in English.

## Suspected Code Paths

- `src/features/applications/application-form.tsx:158-165`: native `<input type="file" multiple>` with `block w-full` and Tailwind `file:*` styling. The whole row is the clickable control. `handleAddFiles` resets `event.target.value = ""` after adding files (line 57), so the native text reads "No file chosen" even after files have been added. The chosen files are listed separately below.
- `src/features/organizations/organization-profile-form.tsx:287-293`: native single-file input with `block w-full`. After a successful save, `setAvatarFile(null)` (line 123) clears React state but not the input, so the native text keeps showing the old file name. This is a stale status (secondary issue).
- `src/features/students/student-sync-client.tsx:127-133`: native CSV input with `block w-full`. On validation failure, `setSelectedFile(null)` (lines 30-45) leaves the native text showing the rejected file name. This is also a stale status (secondary issue).
- **Not affected**: `src/features/auth/admin-profile-form.tsx:143-152` and `src/features/students/student-profile-client.tsx:258-267`. They already use the target pattern: an `sr-only` input inside a button-styled `Label`, with no native status text.

## Root Cause Hypothesis

Confidence: **high**. A native `<input type="file">` renders its button and status text as a single control, so clicking anywhere on the element opens the picker. `block w-full` stretches that control across the row. The browser localizes the button and status strings; CSS and HTML attributes cannot override them, and `lang="id"` does not change them in Chromium-based browsers. Because the status text is owned by the browser rather than by React state, it also drifts out of sync with component state in two of the three forms.

## Proposed Remediation

**Preferred**: Add a shared, controlled component, `src/components/shared/file-input.tsx` (`FileInput`), and use it in the three affected forms.

- Render the real `<input type="file">` visually hidden (`sr-only`), forwarding `id`, `accept`, `multiple`, `disabled` and `onChange`, and expose a ref so the input can be cleared.
- Render a `Button` (existing `src/components/ui/button.tsx`, `variant="outline"`, `type="button"`) labelled **"Pilih File"** that calls `inputRef.current?.click()`. It is keyboard-operable by default.
- Render a non-interactive status `<span>` whose text comes from the **parent's state**, not from the input. Pass it through a prop such as `selectedLabel?: string`, with a default of **"Belum ada file dipilih"**. For example: the file name, or "3 file dipilih" for the application form. The span has no click handler and is not a `<label>`, so clicking it does nothing.
- Connect the visible field label to the input through `id`/`htmlFor` where a label exists. Give the hidden input an `aria-describedby` pointing to the status text, so screen readers announce the current selection.

In each form:
- **`application-form.tsx`**: pass `multiple` and `disabled`, and set the status from `files.length` ("Belum ada file dipilih" / "N file dipilih"). Keep `handleAddFiles` unchanged; resetting the value still allows re-picking the same file.
- **`organization-profile-form.tsx`**: set the status from `avatarFile?.name`. On a successful save, also clear the input value so the same file can be chosen again. This fixes the stale text.
- **`student-sync-client.tsx`**: set the status from `selectedFile?.name`. When validation rejects a file, clear the input value so the stale name disappears and the file can be re-picked.

Validation and upload logic stay unchanged.

**Alternatives**:
- A `<label htmlFor>` styled as a button, instead of a `Button` with `onClick` → `click()`. It needs no JS, but a `<label>` is not focusable or keyboard-activatable by default without extra work. Since `Button` is already available, it is the better choice.
- A CSS-only fix that drops `w-full` and uses `file:` styling. It shrinks the clickable area but cannot make the status text inert or translate it, so it does not meet the report's requirements.

**Files likely to change**:
- `src/components/shared/file-input.tsx` (new)
- `src/features/applications/application-form.tsx`
- `src/features/organizations/organization-profile-form.tsx`
- `src/features/students/student-sync-client.tsx`
- `tests/unit/file-input.test.tsx` (new); possibly `vitest.config.ts` if `.test.tsx` is not yet included
- optionally `tests/e2e/indonesian-copy.spec.ts`

**Tests to add or update**:
- Unit test (node environment, `react-dom/server` `renderToStaticMarkup`; no new dependencies):
  - Renders "Pilih File" and the default "Belum ada file dipilih".
  - Renders a custom `selectedLabel`.
  - Forwards `accept`, `multiple`, `disabled` and `id` to a hidden `type="file"` input.
  - The status text is a plain element (not a `<label>` or button), so it is not interactive.
  - The markup contains no "Choose File" or "No file chosen".
- Optional e2e test (Playwright, needs a running app and auth): the upload pages show "Pilih File", and clicking the status text opens no file chooser.

## Risks & Considerations

- **Accessibility**: a hidden input must remain reachable for assistive technology through the visible button and labels. Do not use `display:none` on the input if a `<label htmlFor>` must keep working. `sr-only` keeps it in the accessibility tree.
- **Test environment**: Vitest runs with `environment: "node"`, and there is no jsdom or testing-library, so interaction such as clicking cannot be unit-tested without adding dependencies. The assessment recommends static-markup tests only, without new dependencies.
- **Vitest include pattern**: `vitest.config.ts` includes `tests/**/*.test.ts`. A `.test.tsx` file needs the glob widened, or the test must be written as `.ts` with `React.createElement`.
- **Behavior parity**: `application-form` relies on resetting the input after each pick so the same file can be added again. The component must keep `onChange` semantics identical, receiving the native event.
- **Scope**: the avatar inputs that already use a custom button are unaffected. Optionally migrate them later for consistency.

## Open Questions

- [NEEDS CLARIFICATION: Button text — "Pilih File" for all three, or context-specific labels such as "Pilih PDF", "Pilih Gambar" and "Pilih CSV"?]
- [NEEDS CLARIFICATION: Should the two existing avatar uploaders (admin/student profile) also be migrated to `FileInput` for consistency, or left as is?]
