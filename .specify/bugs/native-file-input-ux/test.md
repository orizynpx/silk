# Bug Verification: Native file inputs: "No file chosen" text is clickable and shown in English

- **Slug**: native-file-input-ux
- **Tested**: 2026-12-22
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: verified

## Summary

The original symptom no longer reproduces. The user checked the fix locally and confirmed that it behaves as intended: only the "Pilih File" button opens the picker, and the status text is inert and in Indonesian. All automated checks pass, and no regressions were found.

## Checks Performed

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| Reproduction (post-fix) | Manual by the user in local dev: open the upload forms, click the status text, use "Pilih File" | pass | The user reported "sudah ku cek di local dan sudah sesuai yang kuinginkan perbaikannya". Reported by the user, not observed by the agent. The report did not say whether each of the three forms was checked individually. |
| New / updated tests | `npx vitest run tests/unit/file-input.test.ts` | pass | 6/6. Covers Indonesian copy, no "Choose File" or "No file chosen", the selection label and its fallback, the hidden input forwarding `accept`/`multiple`/`disabled`/`id`, and the inert status span plus `aria-describedby`. |
| Regression suite | `npx vitest run` | pass | 33 files, 106/106 tests. |
| Type-check | `npx tsc --noEmit -p .` | pass | exit 0 |
| Lint | `npx eslint` on the 5 changed or added files | pass | exit 0, including the React Compiler `react-hooks/refs` rule. |
| Remaining native inputs | `grep -rn 'type="file"' src` | pass | Only inside `FileInput` and the two avatar uploaders that were deliberately left unchanged. Neither renders native status text: both are `sr-only` inside a button-styled label. |
| English native strings | `grep -rn "No file chosen\|Choose File" src` | pass | The only match is a code comment in `file-input.tsx`. |
| Click behavior (automated) | jsdom or Playwright interaction test | not-run | No DOM test environment or authenticated e2e fixture exists. Covered by the user's manual check. |

## Output Excerpts

```
tests/unit/file-input.test.ts   Test Files 1 passed (1)   Tests 6 passed (6)
Full suite                      Test Files 33 passed (33) Tests 106 passed (106)
tsc exit 0
eslint exit 0
```

## Residual Risks

- No automated test exercises the click behavior. A future change that wraps the status text in a `<label>`, or that makes the input visible again, would be caught only partly: the markup test asserts no `<label>` and `sr-only`.
- The manual check was not broken down per form. Application PDFs (multiple), the organization logo and the student CSV share one component, so the risk is low. The form-specific resets were not separately confirmed by hand: the organization form after save and the CSV form after a rejected file.
- Not tested in browsers other than the user's local one, and not in a production build.

## Recommendation

Close the bug. The user verified it manually in local dev, and all automated checks pass. If convenient, spot-check the two form-specific behaviors once: the organization logo status resets after saving, and a rejected CSV can be re-picked. Optionally, add a Playwright `filechooser` check once an authenticated e2e fixture exists.
