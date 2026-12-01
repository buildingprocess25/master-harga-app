# Phase R2: Survei Pasar Minimal 3 Toko + Tombol `(+)` Tambah Toko (Poin 4)

> **Prioritas**: P1 (Minggu 1 — Hari 2–3)  
> **Referensi Note User**: Poin 4 — Survey harga minimal 3 toko, berikan logo `(+)` untuk tambah toko  
> **Tier Effort & Estimasi**: Tier 2: Rendah–Sedang (`1,5 – 2 hari`)  
> **Status**: `[ ] Belum Dimulai`  
> **Target File**: `src/lib/wilayah-ahsp.ts`, `src/app/api/pengajuan/[id]/survey/route.ts`, `src/app/api/pengajuan/review/route.ts`, `src/app/api/pengajuan/wilayah/route.ts`, `src/app/building-coordinator/[id]/page.tsx`, `src/components/pengajuan/SurveiPerKomponen.tsx`, `src/components/bm-manager/ReviewUlangSpesifikasiModal.tsx`, `src/components/bm-manager/ModalPengajuanHargaWilayah.tsx`, `src/components/global/RincianSurvei3TokoCard.tsx`, `src/components/katalog/DetailHargaRilisContent.tsx`, `src/components/sb-specialist/EvaluasiMarginWorkspace.tsx`, `src/components/sb-specialist/MasterSurveiClient.tsx`  
> **Referensi Dokumen**: [`../revisi-roadmap-sparta-pricing.md`](../revisi-roadmap-sparta-pricing.md), [`../design-system.md`](../design-system.md)

---

## Overview

Phase R2 mengganti batasan kaku "tepat 3 toko" menjadi **minimal 3 toko dan maksimal 10 toko** di seluruh form input survei (**Building Coordinator**, **Review Ulang BNM**, dan **Pengajuan Harga Wilayah BNM**), lengkap dengan tombol `(+)` tambah toko, tombol hapus untuk baris ke-4 dst., serta kalkulasi rata-rata dinamis (*N* toko). Skema Prisma `SurveiTokoItem` (`@@unique([rincianAhspId, urutanToko])`) sudah mendukung jumlah baris > 3 sehingga tidak diperlukan migrasi database.

---

## Tasks

### Kategori 1: Helper Kalkulasi & Validasi Dinamis (DRY)

- [ ] **R2.1 — Refactor helper survei toko di `src/lib/wilayah-ahsp.ts`**
  - Definisikan konstanta bersama `MIN_TOKO_SURVEI = 3` dan `MAX_TOKO_SURVEI = 10`.
  - Perluas `makeThreeStores` (atau sediakan helper `normalizeStoresMinThree`) agar mempertahankan seluruh data toko existing dari 3 hingga 10 toko tanpa memotong `slice(0, 3)`.
  - Ubah kalkulasi rata-rata pada `susunRincianWilayahDariInduk` (dan helper rata-rata bersama) agar membagi total harga dengan jumlah toko valid aktual (*N* toko), dengan validasi minimal `MIN_TOKO_SURVEI` dan maksimal `MAX_TOKO_SURVEI`.
  - **Code Standard Check**: Gunakan helper tunggal bersama antara form BC, BNM, dan API (hindari duplikasi rumus rata-rata).

### Kategori 2: Endpoint API & Service Survei

- [ ] **R2.2 — Perbarui API survei Building Coordinator (`src/app/api/pengajuan/[id]/survey/route.ts`)**
  - Ubah validasi agar menerima `3 <= surveyToko.length <= 10` per komponen material/alat.
  - Simpan `urutanToko = 1..N` beserta seluruh lampiran per toko dan hitung rata-rata dinamis *N* toko.

- [ ] **R2.3 — Perbarui API & service Review Ulang serta Wilayah (`src/app/api/pengajuan/review/route.ts`, `src/lib/services/review-pengajuan-service.ts`, `src/app/api/pengajuan/wilayah/route.ts`, `src/lib/services/wilayah-pengajuan-service.ts`)**
  - Pastikan penyimpanan, validasi batas 3–10 toko, dan kalkulasi rata-rata pada Review Ulang dan Pengajuan Wilayah konsisten dengan helper di `src/lib/wilayah-ahsp.ts`.

### Kategori 3: UI Form Input Survei (`+` Tambah Toko & Hapus Baris >= 4)

- [ ] **R2.4 — Perbarui form survei Building Coordinator (`src/app/building-coordinator/[id]/page.tsx`, `src/components/pengajuan/SurveiPerKomponen.tsx`)**
  - Tambahkan tombol solid `(+)` **"Tambah Toko"** per komponen (nonaktif ketika jumlah baris mencapai 10).
  - Tambahkan tombol hapus khusus untuk baris toko ke-4 dst. (baris 1–3 dikunci agar batas minimal 3 toko selalu terjaga).
  - Tampilkan indikator progres toko & pratinjau rata-rata dinamis (`Rata-rata N Toko`).
  - **UI Standard Check**: Tombol solid high-contrast, konfirmasi hapus menggunakan `Swal.fire` bila baris sudah terisi harga/lampiran, margin tetap tersembunyi untuk non-S&B.

- [ ] **R2.5 — Perbarui modal Review Ulang & Pengajuan Wilayah BNM (`ReviewUlangSpesifikasiModal.tsx`, `ModalPengajuanHargaWilayah.tsx`)**
  - Terapkan tombol `(+)` tambah toko (maks. 10), tombol hapus baris ke-4 dst., dan kalkulasi rata-rata *N* toko dengan perilaku identik seperti form BC.
  - Pastikan margin tetap tersembunyi di kedua modal BNM tersebut sesuai aturan sebelumnya.

### Kategori 4: Tampilan Detail Read-Only & Unit Test

- [ ] **R2.6 — Perbarui komponen tampilan detail agar label jumlah toko dinamis**
  - Perbarui [`RincianSurvei3TokoCard.tsx`](../../src/components/global/RincianSurvei3TokoCard.tsx), [`DetailHargaRilisContent.tsx`](../../src/components/katalog/DetailHargaRilisContent.tsx), [`EvaluasiMarginWorkspace.tsx`](../../src/components/sb-specialist/EvaluasiMarginWorkspace.tsx), [`MasterSurveiClient.tsx`](../../src/components/sb-specialist/MasterSurveiClient.tsx), dan [`master-survei-service.ts`](../../src/lib/services/master-survei-service.ts) agar menampilkan seluruh toko (1..N) dan label dinamis (`N Toko` / `Rata-rata N Toko`), bukan hardcoded `"3 Toko"`.

- [ ] **R2.7 — Tambah & perbarui unit test (`tests/unit/wilayah-pengajuan.test.ts`, `tests/unit/master-survei.test.ts`)**
  - Uji kasus: `< 3` toko ditolak, `3` toko valid, `5` toko menghasilkan rata-rata akurat dibagi 5, `10` toko diterima sebagai batas maksimum, dan `> 10` toko ditolak.
  - Jalankan `pnpm exec tsc --noEmit` dan `pnpm test:unit`.

---

## Checkpoint

- [ ] Form BC, Review Ulang BNM, dan Pengajuan Wilayah BNM memiliki tombol `(+)` tambah toko hingga maksimal 10 toko dan tombol hapus untuk toko ke-4 dst.
- [ ] Validasi backend menolak input < 3 toko atau > 10 toko dengan pesan ringkas yang jelas.
- [ ] Rata-rata komponen dan estimasi total harga pada form, API, serta seluruh halaman detail terhitung akurat sesuai jumlah toko aktual (*N* toko).
- [ ] Margin tidak bocor ke tampilan BNM, BC, maupun Regional Manager.
- [ ] `pnpm exec tsc --noEmit` dan `pnpm test:unit` lulus seluruhnya.

---

## Outcome

Setelah Phase R2 selesai, tim operasional cabang (BC dan B&M Manager) dapat memasukkan data survei lebih dari 3 toko (hingga 10 toko) kapan saja diperlukan di lapangan, dan seluruh kalkulasi AHSP serta tampilan approval/master harga otomatis mengikuti jumlah toko aktual tanpa perlu migrasi database.
