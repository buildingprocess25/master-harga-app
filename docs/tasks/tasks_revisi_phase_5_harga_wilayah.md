# Phase R5: Visibilitas UI Harga per Wilayah & Script Seeding Excel Control (Poin 1)

> **Prioritas**: P1 (Minggu 2 — Hari 8–9)  
> **Referensi Note User**: Poin 1 — Provide harga per wilayah (nanti akan di-inject oleh Control) sehingga harga per wilayah per cabang beda  
> **Tier Effort & Estimasi**: Tier 2: Sedang (`1,5 – 2 hari`)  
> **Status**: `[x] Selesai`  
> **Target File**: `src/components/sb-specialist/MasterHargaClient.tsx`, `src/components/bm-manager/KatalogHargaBmClient.tsx`, `src/components/katalog/DetailHargaRilisContent.tsx`, `src/components/katalog/TabelMatriksCabang.tsx`, `scripts/import-harga-wilayah-control.ts`  
> **Referensi Dokumen**: [`../revisi-roadmap-sparta-pricing.md`](../revisi-roadmap-sparta-pricing.md), [`../database-schema-erd.md`](../database-schema-erd.md), [`../design-system.md`](../design-system.md)

---

## Overview

Phase R5 memastikan sistem siap menampung dan menampilkan perbedaan harga antar wilayah dalam satu cabang (`WilayahCabang` & `MasterHargaWilayah` yang sudah ada di skema Prisma) dengan dua fokus kerja: (1) memperjelas visibilitas UI antara **Harga Induk Cabang** dan **Harga Khusus Wilayah**, serta (2) menyiapkan kontrak template kolom dan **script seeding/importer idempoten (`--dry-run`)** untuk inject manual data Excel dari tim Control ke database.

---

## Tasks

### Kategori 1: Penyempurnaan UI Tampilan Harga per Wilayah

- [x] **R5.1 — Perjelas pembedaan Harga Induk vs Harga Wilayah di katalog (`MasterHargaClient.tsx`, `KatalogHargaBmClient.tsx`, `DetailHargaRilisContent.tsx`, `TabelKatalog.tsx`)**
  - Tampilkan daftar harga per wilayah di bawah cabang induk secara bersih dan mudah dibaca (nama wilayah, harga wilayah, selisih nominal/% terhadap induk, tanggal berlaku).
  - Gunakan label ringkas (`Induk` vs `Wilayah` / `Wilayah: <Nama>`) dengan surface 100% solid dan bebas penjelasan internal (*concise_ui_copy*).

- [x] **R5.2 — Hubungkan rincian wilayah pada sel Tabel Matriks Perbandingan (`TabelMatriksCabang.tsx`)**
  - Pastikan klik pada badge indikator wilayah (`+N wilayah`) atau sel cabang di tabel matriks (Phase R4) langsung menampilkan daftar lengkap seluruh variasi harga wilayah dalam cabang tersebut (`#section-harga-wilayah` + tooltip daftar wilayah).

### Kategori 2: Template & Script Seeding Excel Tim Control

- [x] **R5.3 — Definisikan kontrak template CSV/Excel standar tim Control**
  - Tetapkan kolom baku import: `kode_cabang`, `nama_wilayah`, `kode_item` (atau `kode_master`), `kode_divisi`, `harga_wilayah`, `berlaku_sejak`, `catatan` pada `src/lib/import-harga-wilayah.ts` dan contoh file `docs/templates/template-import-harga-wilayah-control.csv`.

- [x] **R5.4 — Buat script importer idempoten dengan mode `--dry-run` (`scripts/import-harga-wilayah-control.ts`)**
  - Validasi eksistensi `Cabang`, `Divisi`, dan `MasterItem`/`MasterHargaCabang` aktif sebelum transaksi upsert `WilayahCabang` & `MasterHargaWilayah`, lengkap dengan flag `--dry-run` serta laporan ringkas (`Baris Valid`, `Baris Error`, `Wilayah Baru`, `Created Harga`, `Updated Harga`).

### Kategori 3: Verifikasi

- [x] **R5.5 — Uji script `--dry-run` & tampilan UI multi-wilayah**
  - Tambahkan unit test di `tests/unit/import-harga-wilayah.test.ts` dan verifikasi `--dry-run` melalui `tsx scripts/import-harga-wilayah-control.ts --file docs/templates/template-import-harga-wilayah-control.csv --dry-run`.
  - Pastikan `pnpm exec tsc --noEmit`, `pnpm test:unit`, dan `pnpm test:integration` lulus tanpa error.

---

## Checkpoint

- [x] Katalog Master Harga, Detail Item, dan Tabel Matriks Perbandingan menampilkan variasi harga wilayah per cabang secara jelas tanpa tumpang tindih dengan harga induk cabang.
- [x] Script `scripts/import-harga-wilayah-control.ts` tersedia, idempoten, mendukung `--dry-run`, dan melaporkan kesalahan baris secara spesifik.
- [x] Tidak ada file seed lokal pribadi (`prisma/seed-master-harga.ts`) yang termodifikasi/ter-commit.
- [x] `pnpm exec tsc --noEmit`, `pnpm test:unit`, dan `pnpm test:integration` lulus tanpa error.

---

## Outcome

Setelah Phase R5 selesai, tim hanya tinggal menerima file Excel final dari tim Control untuk langsung di-inject dengan aman melalui script tervalidasi, dan pengguna langsung melihat perbedaan harga antar wilayah di seluruh tampilan katalog dan matriks perbandingan.
