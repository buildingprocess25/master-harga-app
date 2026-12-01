# Phase R3B: Perombakan UI/UX Mengacu Sparta Energy / Sparta Vendor Partnership (Poin 10 Lanjutan)

> **Prioritas**: P1 (Setelah Referensi Screenshot Disepakati)  
> **Referensi Note User**: Poin 10 — Perombakan UI/UX mengacu contoh **Sparta Energy / Sparta Vendor Partnership**  
> **Tier Effort & Estimasi**: Tier 3: Menengah–Tinggi (`3 – 5 hari`, dikalibrasi setelah review screenshot referensi)  
> **Status**: `[ ] Menunggu Referensi Screenshot`  
> **Target Area**: Layout Navigasi & Struktur Halaman, Struktur & UX Tabel Antrean/Katalog, Halaman Detail & Approval  
> **Referensi Dokumen**: [`../revisi-roadmap-sparta-pricing.md`](../revisi-roadmap-sparta-pricing.md), [`./tasks_revisi_phase_3_perapian_ui.md`](./tasks_revisi_phase_3_perapian_ui.md), [`../design-system.md`](./design-system.md)

---

## Overview

Phase R3B merupakan kelanjutan dari **Phase R3A** (baseline perapian kepadatan UI). Jika R3A berfokus merampingkan elemen yang ada, Phase R3B melakukan **perombakan pengalaman pengguna dan struktur tata letak (UI/UX)** di 3 area prioritas mengacu langsung pada contoh aplikasi **Sparta Energy / Sparta Vendor Partnership** — dengan tetap menjaga standar **100% Solid Color Anti-Slop**, **Concise UI Copy**, dialog **`Swal.fire`**, dan **margin tersembunyi di luar S&B**.

---

## Tasks

### Kategori 0: Kalibrasi Referensi Visual

- [ ] **R3B.0 — Bedah screenshot referensi Sparta Energy / Sparta Vendor Partnership & kunci blueprint desain per area**
  - Identifikasi pola navigasi, struktur kartu/toolbar, anatomi tabel/drawer/detail, serta ritme tipografi dari screenshot yang dikirim pengguna.
  - Rinci daftar file target dan perubahan per komponen sebelum mulai implementasi kode.

### Kategori 1: Layout Navigasi & Struktur Halaman

- [ ] **R3B.1 — Rombak struktur sidebar, topbar, penempatan tab & filter halaman utama (`BM_MANAGER`, `BUILDING_COORDINATOR`, `REGIONAL_MANAGER`, `SB_SPECIALIST`)**
  - Tata ulang arsitektur navigasi dan penempatan kontrol filter/tab sesuai pola referensi yang disepakati.
  - **UI Standard Check**: 100% solid opaque surfaces & bold badges, tanpa glassmorphism atau warna pastel pudar.

### Kategori 2: Struktur & UX Tabel Antrean / Katalog

- [ ] **R3B.2 — Rombak struktur kolom, grouping, interaksi buka detail, dan aksi baris (`PengajuanHargaTable`, `MasterHargaClient`, `TabelAntrean`)**
  - Terapkan struktur tabel & alur interaksi baris (klik baris / drawer / tombol aksi) yang lebih intuitif sesuai referensi.

### Kategori 3: Halaman Detail & Approval

- [ ] **R3B.3 — Rombak tata letak halaman detail tiket & approval (`PengajuanDetailLayout` dan workspace approval lintas peran)**
  - Tata ulang penyajian timeline, spesifikasi, perbandingan harga, dan panel keputusan agar alur evaluasi approver lebih cepat dan terfokus.
  - Pastikan margin tetap tidak tampil pada halaman BNM, BC, dan Regional Manager.

### Kategori 4: Verifikasi & Regresi

- [ ] **R3B.4 — Audit visual & regresi menyeluruh lintas peran**
  - Lakukan audit visual di `BM_MANAGER`, `BUILDING_COORDINATOR`, `REGIONAL_MANAGER`, dan `SB_SPECIALIST`.
  - Pastikan `pnpm exec tsc --noEmit`, `pnpm test:unit`, dan `pnpm test:integration` lulus tanpa error.

---

## Checkpoint

- [ ] Blueprint perubahan R3B selaras dengan screenshot referensi Sparta Energy / Sparta Vendor Partnership yang disetujui pengguna.
- [ ] Ketiga area target (navigasi/halaman, tabel, detail/approval) konsisten secara UI/UX di seluruh peran.
- [ ] Zero glassmorphism, zero badge pastel pudar, seluruh konfirmasi memakai `Swal.fire`, dan margin hanya tampil di S&B/Admin.
- [ ] `pnpm exec tsc --noEmit`, `pnpm test:unit`, dan `pnpm test:integration` lulus 100%.

---

## Outcome

Setelah Phase R3B selesai, pengalaman pengguna dan tata letak antarmuka SPARTA Pricing selaras dengan standar UI/UX modern milik keluarga aplikasi Sparta (Energy / Vendor Partnership), jauh lebih intuitif, dan tetap stabil di seluruh alur bisnis.
