# Bug Fix: Native file inputs: "No file chosen" text is clickable and shown in English

- **Slug**: native-file-input-ux
- **Fixed**: 2026-12-22
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

A new shared `FileInput` component replaces the three native `<input type="file">` controls. It renders the native input visually hidden, an Indonesian **"Pilih File"** button that opens the dialog, and inert status text driven by the parent's state ("Belum ada file dipilih", the file name, or "N file dipilih"). Clicking the status text no longer opens the picker. No browser-localized English strings are shown, and the status can no longer go stale in the organization-profile and student-sync forms.

## Decisions (user, 2026-12-22)

Resolves the assessment's Open Questions:

1. **Button text:** "Pilih File" everywhere, with no per-context labels.
2. **Avatar uploaders** in `admin-profile-form.tsx` and `student-profile-client.tsx` are left unchanged.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `src/components/shared/file-input.tsx` | added | `FileInput` and the exported copy constants `FILE_INPUT_BUTTON_LABEL` / `FILE_INPUT_EMPTY_LABEL`. Hidden input (`sr-only`, `tabIndex=-1`) that forwards `id`, `accept`, `multiple`, `disabled`, `onChange` and the other input props. An outline `Button` (`type="button"`) calls `input.click()` and carries `aria-describedby` pointing to the status. The status is a plain `<span aria-live="polite">`. |
| `src/features/applications/application-form.tsx` | modified | Uses `FileInput` with `multiple`. The status is `"N file dipilih"` from `files.length`. `handleAddFiles` is unchanged and still resets the native value after each pick. |
| `src/features/organizations/organization-profile-form.tsx` | modified | Uses `FileInput` (`id="org-profile-avatar"`, so the existing `<Label htmlFor>` still works). The status is `avatarFile?.name`. On a successful save, `avatarInputKey` is bumped to remount the input, which clears the native value. |
| `src/features/students/student-sync-client.tsx` | modified | Uses `FileInput`. The status is `selectedFile?.name`. A new `rejectFile()` helper clears the native value when validation rejects a file (wrong extension, empty, or too large), so the rejected name never shows and the file can be re-picked. |
| `tests/unit/file-input.test.ts` | added test | 6 static-markup tests (`react-dom/server`, no new dependencies). |

## Diff Highlights

```tsx
// src/components/shared/file-input.tsx
<input {...inputProps} ref={ref} id={inputId} type="file" disabled={disabled}
       tabIndex={-1} className="sr-only" />
<Button type="button" variant="outline" size="sm" disabled={disabled}
        aria-describedby={statusId} onClick={() => ref.current?.click()}>
  {FILE_INPUT_BUTTON_LABEL /* "Pilih File" */}
</Button>
<span id={statusId} aria-live="polite" className="min-w-0 truncate text-sm text-muted-foreground">
  {selectedLabel || FILE_INPUT_EMPTY_LABEL /* "Belum ada file dipilih" */}
</span>
```

```tsx
// src/features/applications/application-form.tsx
<FileInput accept=".pdf,application/pdf" multiple disabled={isPending}
  onChange={handleAddFiles}
  selectedLabel={files.length > 0 ? `${files.length} file dipilih` : null} />
```

## Tests Added or Updated

`tests/unit/file-input.test.ts`:

- `renders Indonesian copy and no browser-native English strings`: "Pilih File" and "Belum ada file dipilih" appear, and there is no "No file chosen" or "Choose File".
- `shows the parent-provided selection label`
- `falls back to the empty label for null or empty selection`
- `forwards accept, multiple, disabled and id to a visually hidden file input`: also checks `sr-only` and `tabindex="-1"`.
- `keeps the status text inert: a plain span, not a label or button`: no click handler, role or tabindex, no `<label>` in the component, and the button references the status through `aria-describedby`.
- `disables the picker button together with the input`

## Local Verification

- Commands run:
  - `npx vitest run tests/unit/file-input.test.ts`: 6/6 passed.
  - `npx vitest run`: 33 files, 106 tests passed.
  - `npx tsc --noEmit -p .`: exit 0.
  - `npx eslint` on the 5 changed or added files: exit 0, after the change described under Deviations.
  - `grep -rn 'type="file"' src`: the only remaining native inputs are inside `FileInput` and the two avatar uploaders that were deliberately left alone.
- Manual checks: not yet run. The click behavior, the Indonesian copy, and the file name or count shown after picking are left for `/speckit-bug-test`.

## Deviations from Assessment

- **Organization form reset uses a `key` remount instead of clearing a ref.** The first version passed a ref and set `ref.current.value = ""` in the submit callback. ESLint's React Compiler rule `react-hooks/refs` rejected this because the callback is passed through `handleSubmit(onSubmit)` during render. Bumping a `key` state after a successful save remounts `FileInput` and clears the native value equivalently. `FileInput` therefore exposes no `inputRef` prop.
- **The student-sync form clears the value in the change handler** (`event.target.value = ""`) rather than through a ref. It is equivalent and simpler.
- **Interaction is not unit-tested.** As the assessment anticipated, clicking the button and confirming that the status text opens no dialog cannot be tested without jsdom or Playwright. The unit tests pin the markup contract instead. The optional e2e extension of `indonesian-copy.spec.ts` was not added, because those pages need authenticated users and seeded data that the current e2e setup does not provide.

## Follow-ups

- Optionally migrate the two avatar uploaders to `FileInput` for consistency. The user decided not to for now.
- Optionally add a Playwright check once an authenticated e2e fixture exists: the upload pages show "Pilih File", and clicking the status text triggers no `filechooser` event.
