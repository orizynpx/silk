# Bug Fix: Arah buka dropdown Select berubah-ubah sesuai pilihan aktif

- **Slug**: select-dropdown-position
- **Fixed**: 2026-12-21
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

Nilai bawaan `alignItemWithTrigger` di `SelectContent` diubah dari `true` ke `false`. Popup Select tidak lagi digeser agar item terpilih sejajar dengan trigger. Popup kini selalu muncul di bawah tombol (`side="bottom"`, `sideOffset={4}`), dan hanya berpindah ke atas jika ruang di bawah tidak cukup. Karena semua dropdown memakai nilai bawaan ini lewat `FieldSelect` atau `FilterSelect`, perbaikan berlaku untuk seluruh aplikasi.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `src/components/ui/select.tsx` | modified | Baris 65: `alignItemWithTrigger = true` menjadi `alignItemWithTrigger = false`. Prop tetap tersedia untuk override per pemakaian. |

## Diff Highlights (optional)

```diff
 function SelectContent({
   ...
   alignOffset = 0,
-  alignItemWithTrigger = true,
+  alignItemWithTrigger = false,
   ...props
 }
```

Dropdown yang terdampak (semuanya tanpa override, dicek dengan `grep alignItemWithTrigger src`, yang hanya ditemukan di `select.tsx`):
- `FieldSelect`: `register-form.tsx:159`, `organization-profile-form.tsx:243`, `vacancy-form.tsx:193`, `evaluation-form.tsx:137/179/197`
- `FilterSelect`: `admin/organizations/page.tsx:125/137`, `admin/skills/page.tsx:78/88`, `admin/users/page.tsx:160`

## Tests Added or Updated

- Tidak ada. Sesuai keputusan tim yang dicatat di assessment, verifikasi dilakukan manual di browser desktop.

## Local Verification

- Commands run: `grep -rn alignItemWithTrigger src` → hanya ditemukan di `src/components/ui/select.tsx`. Nilai bawaan sekarang `false`, dan tidak ada pemanggil yang mengoverride.
- Commands run: `git diff --stat` → untuk kode sumber, hanya `src/components/ui/select.tsx` yang berubah (1 baris). Perubahan pada `.specify/*` sudah ada sebelum perbaikan ini dan tidak terkait.
- Not run: `npm run lint`, `tsc`, `npm test`, `npm run test:e2e`. `node_modules` belum terpasang di lingkungan ini. Perubahan hanya mengganti nilai literal boolean pada parameter bertipe `boolean`, jadi tidak ada risiko tipe.
- Manual checks: belum dilakukan. Tim akan memverifikasi di browser desktop:
  1. `/register/organization`: pilih "Fakultas" lalu "Universitas", dan buka ulang dropdown "Tingkat Organisasi" setiap kali. Menu harus membuka di bawah tombol.
  2. Satu `FilterSelect` di halaman admin (misalnya `/admin/users`) dan satu dropdown di form lowongan atau evaluasi.
  3. Dropdown di dekat bagian bawah layar harus berpindah ke atas, bukan terpotong.
  4. Cek sekilas di HP bahwa perilakunya tetap normal.

## Deviations from Assessment

Tidak ada.

## Follow-ups

- Popup kini memakai animasi muncul shadcn standar (`fade-in`, `zoom-in-95`, `slide-in-from-top-2`), karena `data-align-trigger` bernilai `false`. Ini perubahan yang diharapkan, tapi tetap perlu diperhatikan saat cek manual.
- Di luar cakupan: `select.tsx` meng-import `cn` dari paket npm `"cn"`, bukan `@/lib/utils`. Ini perlu dicek terpisah.
