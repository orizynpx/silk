# Bug Assessment: Arah buka dropdown Select berubah-ubah sesuai pilihan aktif

- **Slug**: select-dropdown-position
- **Created**: 2026-12-21
- **Source**: pasted text
- **Verdict**: valid
- **Severity**: low

## Report (verbatim or summarized)

> Semua menu dropdown (komponen Select) di aplikasi membuka ke arah yang berbeda-beda tergantung pilihan yang sedang aktif, bukan selalu ke bawah.
> Contoh yang ditemukan: dropdown "Tingkat Organisasi" di halaman /register/organization.
> - Jika pilihan aktif "Program Studi" (urutan pertama), menu membuka ke bawah.
> - Jika pilihan aktif "Fakultas" (urutan tengah), menu muncul setengah ke atas dan setengah ke bawah, menutupi tombolnya.
> - Jika pilihan aktif "Universitas" (urutan terakhir), menu membuka ke atas.
>
> Perilaku yang diharapkan: semua dropdown di aplikasi selalu membuka tepat di bawah tombol, apa pun pilihan yang sedang aktif. Menu boleh membuka ke atas hanya jika ruang di bawah layar tidak cukup.
>
> Dugaan awal: src/components/ui/select.tsx memakai alignItemWithTrigger = true sebagai nilai bawaan di SelectContent (Base UI Select), sehingga menu digeser agar item terpilih sejajar dengan tombol.
>
> Cakupan: perbaikan harus berlaku untuk seluruh dropdown di aplikasi, bukan hanya di halaman registrasi. Periksa semua pemakaian Select/SelectContent, termasuk FieldSelect, FilterSelect, dan form lain (registrasi organisasi, profil organisasi, form lowongan, form evaluasi). Pastikan tidak ada dropdown yang masih mengatur alignItemWithTrigger sendiri.

## Symptom

Popup Select diposisikan supaya item yang sedang terpilih berada tepat di atas tombol (trigger). Akibatnya, posisi menu bergeser sesuai urutan item terpilih: item pertama membuat menu membuka ke bawah, item tengah membuat menu menutupi tombol, dan item terakhir membuat menu membuka ke atas. Yang diharapkan: menu selalu muncul di bawah tombol, dan hanya berpindah ke atas jika ruang di bawah tidak cukup.

## Reproduction

1. Buka `/register/organization` di browser desktop dan gunakan mouse.
2. Pada dropdown "Tingkat Organisasi", pilih "Program Studi", lalu buka lagi dropdown-nya. Menu membuka ke bawah.
3. Pilih "Fakultas", lalu buka lagi. Menu menutupi tombol (setengah di atas, setengah di bawah).
4. Pilih "Universitas", lalu buka lagi. Menu membuka ke atas.

Dikonfirmasi pelapor (2026-12-21): di HP (input sentuh) dropdown membuka normal. Gejala hanya muncul di desktop dengan mouse. Ini konsisten dengan perataan item-ke-trigger Base UI yang hanya berlaku untuk input mouse.

## Suspected Code Paths

- `src/components/ui/select.tsx:65`: `SelectContent` memakai nilai bawaan `alignItemWithTrigger = true`. Nilai ini menjadi sumber perilakunya.
- `src/components/ui/select.tsx:79`: nilai tersebut diteruskan ke `SelectPrimitive.Positioner` milik `@base-ui/react/select` (`^1.9.0`).
- `src/components/ui/select.tsx:84`: `data-align-trigger={alignItemWithTrigger}` dipakai oleh kelas `data-[align-trigger=true]:animate-none` pada Popup. Jika nilainya menjadi `false`, animasi `slide-in-from-top-2` dan sejenisnya akan aktif. Ini perubahan visual kecil yang diharapkan.
- `src/components/ui/field-select.tsx:62`: `<SelectContent>` tanpa props, sehingga mewarisi nilai bawaan `true`.
- `src/components/ui/filter-select.tsx:46`: `<SelectContent>` tanpa props, sehingga mewarisi nilai bawaan `true`.

Semua dropdown di aplikasi melewati salah satu dari dua wrapper di atas. Tidak ada pemakaian `SelectContent` atau `@base-ui/react/select` secara langsung di luar `src/components/ui/`, dan tidak ada pemanggil yang mengatur `alignItemWithTrigger` sendiri. Hasil pencarian (`grep alignItemWithTrigger` hanya ditemukan di `select.tsx`):

| Wrapper | Lokasi pemakaian |
|---|---|
| `FieldSelect` | `src/features/organizations/register-form.tsx:159` (Tingkat Organisasi) |
| `FieldSelect` | `src/features/organizations/organization-profile-form.tsx:243` |
| `FieldSelect` | `src/features/vacancies/vacancy-form.tsx:193` |
| `FieldSelect` | `src/features/applications/evaluation-form.tsx:137`, `:179`, `:197` |
| `FilterSelect` | `src/app/(admin)/admin/organizations/page.tsx:125`, `:137` |
| `FilterSelect` | `src/app/(admin)/admin/skills/page.tsx:78`, `:88` |
| `FilterSelect` | `src/app/(admin)/admin/users/page.tsx:160` |

## Root Cause Hypothesis

`SelectContent` di `src/components/ui/select.tsx` (hasil generate shadcn untuk Base UI) mengaktifkan `alignItemWithTrigger` secara bawaan. Dengan opsi ini, Base UI memosisikan popup bergaya macOS: popup digeser secara vertikal supaya teks item terpilih sejajar dengan teks nilai di trigger, sehingga arah buka bergantung pada indeks item terpilih. Dengan 3 opsi (Program Studi, Fakultas, Universitas), hasilnya persis seperti tiga kasus yang dilaporkan. Kedua wrapper tidak mengoverride nilai ini, jadi semua dropdown di aplikasi terdampak. Tingkat keyakinan: **high** untuk penyebab dan cakupan, berdasarkan pembacaan kode. Perilaku di runtime belum diamati langsung.

## Proposed Remediation

**Preferred**: Ubah nilai bawaan di `SelectContent` (`src/components/ui/select.tsx:65`) dari `alignItemWithTrigger = true` menjadi `alignItemWithTrigger = false`. Dengan begitu, Positioner memakai `side="bottom"` dan `sideOffset={4}` yang sudah ada, sehingga popup selalu muncul di bawah trigger. Floating UI tetap otomatis membalik popup ke atas jika ruang di bawah tidak cukup, sesuai perilaku yang diharapkan. Karena kedua wrapper (`FieldSelect`, `FilterSelect`) dan semua pemanggilnya memakai nilai bawaan, satu baris ini memperbaiki seluruh dropdown tanpa menyentuh form satu per satu. Prop tersebut tetap tersedia jika kelak ada dropdown yang memang butuh gaya lama.

**Alternatives**:
- Mengirim `alignItemWithTrigger={false}` secara eksplisit di `field-select.tsx` dan `filter-select.tsx`, tanpa mengubah `select.tsx`. Kelebihannya, komponen hasil generate shadcn tetap asli. Kekurangannya, perbaikan tersebar di dua tempat, dan pemakaian `SelectContent` baru di masa depan akan kembali ke perilaku lama.
- Melakukan keduanya: mengubah nilai bawaan di `select.tsx` sekaligus mengirim nilai eksplisit di wrapper. Cara ini lebih defensif, tapi redundan.

**Files likely to change**:
- `src/components/ui/select.tsx`

**Tests to add or update**:
- **Keputusan tim (2026-12-21): tidak menambah tes otomatis; verifikasi dilakukan manual di browser desktop.** Opsi tes di bawah ini tetap dicatat sebagai referensi bila kelak dibutuhkan.
- (Opsional, tidak dikerjakan) Tes e2e Playwright: buka `/register/organization`, pilih "Universitas" (item terakhir), buka lagi dropdown "Tingkat Organisasi", lalu pastikan `boundingBox().y` popup (`[data-slot="select-content"]`) lebih besar atau sama dengan sisi bawah trigger `#org-level`. Ulangi untuk "Fakultas". Tes ini langsung mengunci gejala yang dilaporkan.
- Saat ini Vitest berjalan dengan `environment: "node"` dan hanya mencakup `tests/unit/**/*.test.ts` serta `tests/integration/**/*.test.ts`, jadi belum ada infrastruktur untuk tes komponen React. Tes e2e adalah cara paling murah tanpa menambah dependensi.
- Verifikasi manual tambahan: cek satu `FilterSelect` di halaman admin (misalnya `/admin/users`) dan satu `FieldSelect` di form evaluasi, karena keduanya membutuhkan login.

## Risks & Considerations

- **Perubahan visual global**: semua dropdown berubah posisi. Ini memang tujuannya, tapi perlu dicek sekilas bahwa tidak ada dropdown yang jadi terpotong, misalnya di dalam `Sheet` atau di bagian bawah layar. Mekanisme flip dan `max-h-(--available-height)` seharusnya menangani kasus ini.
- **Animasi**: popup yang tadinya `animate-none` (karena `data-align-trigger=true`) sekarang memakai animasi `fade-in`, `zoom-in-95`, dan `slide-in-from-top-2`. Ini sesuai desain shadcn standar dan tidak berisiko.
- **Tes e2e butuh server berjalan**: `/register/organization` kemungkinan merender tanpa login, tapi Playwright membutuhkan aplikasi yang berjalan beserta env Supabase. Di lingkungan ini, `node_modules` belum terpasang.
- Tidak ada risiko API, migrasi, keamanan, atau performa.
- Di luar cakupan: `src/components/ui/select.tsx:5` meng-import `cn` dari paket npm `"cn"` (`package.json:28`), bukan dari `@/lib/utils` seperti `field-select.tsx` dan `filter-select.tsx`. Ini tidak terkait bug ini, tapi layak dicek terpisah.

## Open Questions

- ~~Apakah gejala juga muncul di HP?~~ Terjawab: tidak, hanya di desktop (mouse). Verifikasi cukup di desktop, ditambah cek sekilas di HP bahwa perilakunya tetap baik.
- ~~Tes e2e atau manual?~~ Terjawab: verifikasi manual oleh tim.
