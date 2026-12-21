# Bug Verification: Arah buka dropdown Select berubah-ubah sesuai pilihan aktif

- **Slug**: select-dropdown-position
- **Tested**: 2026-12-21
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: verified

## Summary

Gejala awal tidak lagi muncul. Pengguna mengecek manual di browser desktop (aplikasi lokal, `npm run dev`) dan melaporkan bahwa dropdown sudah benar, yaitu membuka ke bawah tanpa bergantung pada pilihan aktif. Lint dan type-check lulus, dan tidak ditemukan regresi.

## Checks Performed

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| Reproduction (post-fix) | Manual oleh pengguna di browser desktop: buka dropdown "Tingkat Organisasi" di `/register/organization` dengan pilihan aktif berbeda-beda | pass | Pengguna melaporkan "dropdown nya sudah benar". Dilakukan oleh pengguna, bukan oleh agen. |
| Konfirmasi akar masalah | Baca dokumentasi tipe `node_modules/@base-ui/react/select/positioner/SelectPositioner.d.ts` (Base UI 1.9.0) | pass | `alignItemWithTrigger`: "overlaps the trigger so the selected item's text is aligned with the trigger's value text. This only applies to mouse input", dengan nilai bawaan `true`. Ini cocok dengan gejala yang hanya muncul di desktop. |
| Cakupan perbaikan | `grep -rn alignItemWithTrigger src` | pass | Hanya ditemukan di `src/components/ui/select.tsx`, dengan nilai bawaan `false`. Tidak ada override di pemanggil, sehingga 11 dropdown (6 `FieldSelect` dan 5 `FilterSelect`) ikut terdampak perbaikan. |
| New / updated tests | — | not-run | Tidak ada tes otomatis yang ditambahkan, sesuai keputusan tim (verifikasi manual). |
| Regression suite | `npm test` | skipped | Vitest berjalan dengan `environment: "node"` dan tidak mencakup komponen UI, jadi tidak ada tes yang menyentuh `select.tsx`. |
| Lint | `npx eslint src/components/ui/select.tsx src/components/ui/field-select.tsx src/components/ui/filter-select.tsx` | pass | Exit 0, tanpa peringatan. |
| Type-check | `npx tsc --noEmit -p .` | pass | Exit 0, tanpa error di seluruh proyek. |

## Output Excerpts

```
ESLINT_EXIT=0
TSC_EXIT=0
git diff --stat -- src → src/components/ui/select.tsx | 2 +-
```

## Residual Risks

- Laporan manual pengguna bersifat umum ("dropdown nya sudah benar"). Tidak dirinci apakah sudah dicek juga: filter di halaman admin, dropdown form lowongan/evaluasi, perilaku flip ke atas di dekat bawah layar, dan tampilan di HP. Karena semua dropdown memakai komponen dan nilai bawaan yang sama, risikonya rendah.
- Tidak ada tes otomatis yang mencegah perilaku ini kembali (misalnya jika `select.tsx` di-generate ulang oleh shadcn CLI dengan nilai bawaan `true`).

## Recommendation

Tutup bug ini. Gejala awal sudah diverifikasi hilang lewat cek manual di desktop, serta lint dan type-check lulus. Jika kelak `src/components/ui/select.tsx` di-generate ulang dengan shadcn CLI, pastikan `alignItemWithTrigger` tetap `false`.
