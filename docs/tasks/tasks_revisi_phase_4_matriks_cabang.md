# Phase R4: Tabel Matriks Perbandingan Harga per Cabang (Poin 8)

> **Prioritas**: P1 (Minggu 2 — Hari 6–8)  
> **Referensi Note User**: Poin 8 — Perbandingan harga per cabang dibuat seperti table (sesuai gambar contoh + optimasi UX)  
> **Tier Effort & Estimasi**: Tier 2: Sedang (`2 – 2,5 hari`)  
> **Status**: `[ ] Belum Dimulai`  
> **Target File**: `src/lib/services/master-harga-service.ts`, `src/app/api/master-harga/matriks/route.ts`, `src/app/master-harga/ekspor-matriks/route.ts`, `src/components/katalog/TabelMatriksCabang.tsx`, `src/components/global/AppSidebar.tsx`, serta integrasi pada rute S&B Specialist & Regional Manager  
> **Referensi Dokumen**: [`../revisi-roadmap-sparta-pricing.md`](../revisi-roadmap-sparta-pricing.md), [`../design-system.md`](../design-system.md)

---

## Overview

Phase R4 menghadirkan **Tabel Matriks Perbandingan Harga Lintas Cabang** (baris = `Item Pekerjaan`, kolom = `Cabang-cabang`) sesuai gambar contoh pengguna, dibangun langsung di atas data `MasterHargaCabang` dan `MasterHargaWilayah` tanpa migrasi database. Selain bentuk tabel pivot dasar, fase ini menyertakan **6 optimasi UX** (*sticky* kolom & header, filter Divisi/Regional/multi-select Cabang, indikator harga wilayah `+N wilayah`, toggle sorotan disparitas terendah/tertinggi, *drill-down* sel, serta ekspor Excel CSV).

---

## Tasks

### Kategori 1: Service Query Pivot Lintas Cabang

- [ ] **R4.1 — Buat fungsi query & mapper matriks cabang (`src/lib/services/master-harga-service.ts` / helper murni)**
  - Implementasikan fungsi murni pemetaan data `MasterHargaCabang` + `MasterHargaWilayah` menjadi struktur matriks `{ columns: CabangKolom[], rows: BarisMatriksItem[] }` lengkap dengan `minHarga`, `maksHarga`, `selisihPersen`, dan jumlah variasi wilayah per sel cabang.
  - Sediakan query server berpaginasi (`getMatriksHargaPerCabang`) dengan filter: `divisiId` (default/wajib 1 divisi agar 1 sel bernilai tunggal), `regional`, `cabangIds[]` (cakupan wewenang atau pilihan filter), `kelompok` (`SIP`/`ME`), `kategori`, dan `q`.
  - **Code Standard Check**: Pisahkan fungsi transformasi murni agar mudah diuji unit test tanpa koneksi database.

### Kategori 2: Endpoint API & Ekspor Excel Matriks

- [ ] **R4.2 — Buat endpoint API JSON matriks (`src/app/api/master-harga/matriks/route.ts`)**
  - Terapkan guard sesi & whitelist (`ROLE_KATALOG`), dengan pembatasan cabang otomatis untuk `REGIONAL_MANAGER` via `getCabangWewenang` dan akses lintas cabang nasional untuk `SB_SPECIALIST` (serta role internal lain sesuai kebijakan akses katalog).

- [ ] **R4.3 — Buat endpoint ekspor matriks ke CSV/Excel (`src/app/master-harga/ekspor-matriks/route.ts`)**
  - Gunakan pola UTF-8 BOM + pemisah `;` seperti `src/app/master-harga/ekspor/route.ts` agar hasil pivot (`Item Pekerjaan | Satuan | Cabang A | Cabang B | ...`) langsung terbuka rapi di Microsoft Excel sesuai gambar referensi user.

### Kategori 3: UI Tabel Matriks + 6 Optimasi UX

- [ ] **R4.4 — Bangun komponen `src/components/katalog/TabelMatriksCabang.tsx`**
  - **Optimasi 1 (Sticky):** Kunci kolom kiri `Item Pekerjaan` (+ kode/satuan) dengan `sticky left-0 bg-white` dan header kolom cabang dengan `sticky top-0` saat scroll horizontal/vertikal.
  - **Optimasi 2 (Filter Fokus):** Sediakan selector Divisi, filter Regional, multi-select Cabang pembanding, filter Kelompok/Kategori, serta input pencarian item.
  - **Optimasi 3 (Indikator Wilayah):** Tampilkan chip ringkas solid mis. `+2 wilayah` pada sel yang memiliki `MasterHargaWilayah`, dapat diklik untuk melihat rincian harga per wilayah.
  - **Optimasi 4 (Toggle Sorotan Disparitas):** Sediakan toggle opsional untuk menyorot sel harga terendah/tertinggi di setiap baris (off secara default agar tabel tetap tenang).
  - **Optimasi 5 (Drill-Down & Ekspor):** Klik sel harga membuka rincian AHSP & tanggal berlaku (`DetailHargaRilisContent` / modal ringkas), plus tombol **"Ekspor Excel"**.
  - **UI Standard Check**: Angka rata kanan `font-mono tabular-nums`, surface 100% solid, tidak ada margin ditampilkan di view Regional Manager.

- [ ] **R4.5 — Integrasikan ke navigasi S&B Specialist & Regional Manager**
  - Pasang akses menuju Matriks Perbandingan Cabang pada halaman Master Harga S&B Specialist (`/sb-specialist/master-harga`) dan Katalog Harga Regional Manager (`/regional-manager/katalog-harga`) — baik sebagai sub-tab maupun halaman khusus yang terdaftar di `AppSidebar.tsx`.

### Kategori 4: Unit Test & Verifikasi

- [ ] **R4.6 — Tambah unit test & verifikasi UI**
  - Tambah unit test fungsi pemetaan pivot, perhitungan nilai terendah/tertinggi per baris, serta pengelompokan jumlah wilayah di `tests/unit/matriks-perbandingan.test.ts` (atau `tests/unit/master-harga-grouping.test.ts`).
  - Verifikasi horizontal scroll dengan >= 6 kolom cabang, sticky kolom item tetap stabil, dan ekspor file membuka kolom matriks dengan benar.
  - Jalankan `pnpm exec tsc --noEmit` dan `pnpm test:unit`.

---

## Checkpoint

- [ ] Tabel matriks menampilkan baris `Item Pekerjaan` dan kolom `Cabang-cabang` dengan format angka `tabular-nums` rata kanan yang rapi.
- [ ] Kolom item kiri dan header cabang tetap *sticky* saat scroll horizontal pada 5+ cabang.
- [ ] Multi-select cabang, filter divisi/regional, chip indikator wilayah, toggle disparitas, drill-down sel, dan ekspor Excel berjalan baik.
- [ ] Akses Regional Manager hanya menampilkan cabang dalam cakupan regionalnya dan tidak membocorkan informasi margin.
- [ ] `pnpm exec tsc --noEmit` dan `pnpm test:unit` lulus tanpa error.

---

## Outcome

Setelah Phase R4 selesai, S&B Specialist dan Regional Manager dapat membandingkan harga ratusan item antar banyak cabang dalam satu layar matriks yang ringkas dan nyaman dibaca, sekaligus mengunduhnya langsung ke format Excel.
