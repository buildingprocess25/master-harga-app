# Phase R6 (Stretch Goal / Awal Fase 2): Historical Perubahan Harga & Trend (Poin 2)

> **Prioritas**: P2 (Stretch Goal Akhir Minggu 2 / Pembuka Fase 2)  
> **Referensi Note User**: Poin 2 — Historical perubahan harga (berapa kali berubah, harga dulu vs sekarang, trend) dari Master Survei / pembaruan harga  
> **Tier Effort & Estimasi**: Tier 3: Menengah–Tinggi (`2,5 – 3,5 hari`)  
> **Status**: `[ ] Belum Dimulai`  
> **Target File**: `prisma/schema.prisma`, `src/lib/services/riwayat-harga-service.ts`, `src/lib/services/master-survei-service.ts`, `src/lib/services/kuorum-service.ts`, `src/components/sb-specialist/MasterSurveiClient.tsx`, `src/components/sb-specialist/MasterHargaClient.tsx`, `src/components/global/ModalRiwayatHarga.tsx`  
> **Referensi Dokumen**: [`../revisi-roadmap-sparta-pricing.md`](../revisi-roadmap-sparta-pricing.md), [`../database-schema-erd.md`](../database-schema-erd.md)

---

## Overview

Phase R6 membangun pondasi pencatatan historis angka harga secara terstruktur untuk melacak **berapa kali harga berubah**, **harga dulu vs sekarang**, serta **arah & persentase trend** setiap kali harga acuan komponen di **Master Survei** (`jadikanHargaAcuan`) atau **harga rilis item** (`MasterHargaCabang` / `MasterHargaWilayah`) diperbarui — **tanpa melakukan *auto-cascade* massal** ke harga rilis saat komponen Master Survei diubah. Model data ini juga menjadi prasyarat bagi Fase Dashboard lanjutan (Poin 5 & Poin 6).

---

## Tasks

### Kategori 1: Skema Database & Migrasi

- [ ] **R6.1 — Tambah model `RiwayatPerubahanHarga` di `prisma/schema.prisma`**
  - Tambah enum `EntitasRiwayatHarga` (`MASTER_KOEFISIEN`, `HARGA_CABANG`, `HARGA_WILAYAH`).
  - Tambah model `RiwayatPerubahanHarga` (mapping `snake_case`) berisi relasi/referensi entitas (`masterKoefisienId`, `masterHargaCabangId`, `masterHargaWilayahId`), `hargaSebelum`, `hargaSesudah`, `selisihNominal`, `selisihPersen`, `sumberPerubahan`, `pengajuanHargaId` (opsional), `diubahOlehId`, `createdAt`.
  - Buat file migrasi Prisma & jalankan `prisma generate`.

### Kategori 2: Service Pencatatan Histori (Tanpa Auto-Cascade)

- [ ] **R6.2 — Buat `src/lib/services/riwayat-harga-service.ts`**
  - Implementasikan fungsi murni penghitungan delta & trend (`naik` / `turun` / `tetap`), `catatRiwayatPerubahanHarga`, dan query ringkasan per item/komponen (total frekuensi perubahan, harga awal, harga sebelumnya, harga saat ini, daftar kronologis).

- [ ] **R6.3 — Pasang pencatatan histori pada titik pembaruan harga (`master-survei-service.ts` & `kuorum-service.ts`)**
  - Rekam riwayat saat `jadikanHargaAcuan` mengubah `MasterKoefisien.hargaAcuanDefault` (hanya jika nominal benar-benar berubah).
  - Rekam riwayat saat harga rilis `MasterHargaCabang` / `MasterHargaWilayah` dibuat ulang atau diperbarui nilainya (kuorum rilis / keputusan banding / review ulang), tanpa *auto-cascade* massal dari Master Survei.

### Kategori 3: UI Riwayat & Indikator Trend

- [ ] **R6.4 — Tampilkan ringkasan perubahan & trend di `MasterSurveiClient.tsx` dan `MasterHargaClient.tsx`**
  - Tambahkan indikator ringkas *"Diubah X kali · Rp Lama → Rp Baru (+Y%)"* dengan ikon/warna trend solid yang jelas (merah untuk naik, hijau untuk turun) serta tombol **"Riwayat Harga"**.

- [ ] **R6.5 — Buat komponen `src/components/global/ModalRiwayatHarga.tsx`**
  - Tampilkan modal timeline kronologis perubahan harga (tanggal, harga lama, harga baru, selisih Rp & %, sumber tiket/survei, nama pengguna) dalam desain tabel/daftar solid yang ringkas.

### Kategori 4: Unit Test & Verifikasi

- [ ] **R6.6 — Tambah unit test & jalankan pemeriksaan menyeluruh**
  - Uji perhitungan `selisihNominal`, `selisihPersen` (termasuk kasus harga awal `0`/null), pengurutan kronologis, dan guard agar tidak menulis duplikat riwayat bila harga sebelum == harga sesudah.
  - Jalankan `pnpm exec tsc --noEmit` dan `pnpm test:unit`.

---

## Checkpoint

- [ ] Tabel `RiwayatPerubahanHarga` termigrasi rapi sesuai konvensi `snake_case` ERD proyek.
- [ ] Setiap pembaruan harga acuan di Master Survei dan pembaruan harga rilis di Master Harga otomatis tercatat lengkap dengan aktor, waktu, dan delta.
- [ ] Perubahan di Master Survei tidak memicu pengubahan massal (*auto-cascade*) terhadap harga rilis item.
- [ ] Pengguna S&B dapat melihat berapa kali item/komponen berubah serta histori harga dulu vs sekarang beserta trend-nya.
- [ ] `pnpm exec tsc --noEmit` dan `pnpm test:unit` lulus tanpa error.

---

## Outcome

Setelah Phase R6 selesai, perubahan harga di Master Survei maupun Master Harga Resmi terdokumentasi rapi per periode beserta frekuensi perubahan dan trend-nya, sekaligus membuka kesiapan data historis untuk grafik Top 5/10 kenaikan harga dan trend item di Fase Dashboard berikutnya.
