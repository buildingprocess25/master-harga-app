# Phase R1: Alert & Tab Penolakan Kontraktor Regional (Poin 7)

> **Prioritas**: P1 (Minggu 1 — Hari 1, Quick Win Pertama)  
> **Referensi Note User**: Poin 7 — Notifikasi ke Regional saat penolakan Kontraktor masuk ke S&B  
> **Tier Effort & Estimasi**: Tier 1: Effortless (`0,5 – 1 hari`)  
> **Status**: `[x] Selesai`  
> **Target File**: `src/lib/regional-dashboard-util.ts`, `src/app/regional-manager/page.tsx`, `tests/unit/regional-dashboard.test.ts`  
> **Referensi Dokumen**: [`../revisi-roadmap-sparta-pricing.md`](../revisi-roadmap-sparta-pricing.md), [`../design-system.md`](../design-system.md)

---

## Overview

Phase R1 bertujuan memastikan **Regional Manager** langsung mengetahui ketika terdapat penawaran harga yang ditolak atau dibahas ulang oleh Kontraktor (`DITOLAK_KONTRAKTOR` / `USULAN_KONTRAKTOR`) dan masuk ke antrean **S&B Specialist**. Sesuai kesepakatan ruang lingkup, fitur ini dibangun secara *effortless* tanpa tabel notifikasi baru dan tanpa integrasi email/SMTP, melainkan dengan memisahkan dan menonjolkan data tiket terkait melalui **tab khusus + alert banner ringkas** pada halaman dashboard Regional Manager.

---

## Tasks

### Kategori 1: Pemisahan Data & Filter Tiket Penolakan

- [x] **R1.1 — Ekstrak filter khusus tiket penolakan kontraktor (`src/app/regional-manager/page.tsx`)**
  - Pisahkan daftar tiket berstatus `DITOLAK_KONTRAKTOR` dan `USULAN_KONTRAKTOR` dari tiket `PENDING_KONTRAKTOR` yang saat ini tercampur dalam `itemsKuorumRaw`.
  - Pastikan API `/api/pengajuan?role=REGIONAL_MANAGER` tetap mengembalikan seluruh tiket cakupan regional dengan kedua status tersebut.
  - **Code Standard Check**: Gunakan helper/memo terpisah yang ringkas dan hindari duplikasi logika filter cabang/kategori/pencarian (`applyFilters`).

### Kategori 2: UI Alert Banner & Tab Khusus Regional Manager

- [x] **R1.2 — Tambah tab terpisah "Ditolak Kontraktor (Masuk S&B)" (`src/app/regional-manager/page.tsx`)**
  - Tambahkan tab navigasi khusus **"Ditolak Kontraktor (Masuk S&B)"** dengan badge jumlah solid (`bg-[#990F14]` / `#ED1C24` atau `#D97706` teks putih tebal) pada tab dan kartu metrik ringkas di atas daftar.
  - Pastikan status `PENDING_KONTRAKTOR` tetap terpantau bersih di tab Penawaran Kontraktor agar fokus masing-masing tab jelas.
  - **UI Standard Check**: 100% solid opaque surfaces & bold badges, tanpa glassmorphism atau warna pastel pudar (`bg-rose-50`), serta copy ringkas tanpa keterangan teknis berlebih.

- [x] **R1.3 — Tambah banner peringatan ringkas & tautan langsung ke detail tiket (`src/app/regional-manager/page.tsx`)**
  - Tampilkan banner solid tegas di atas area daftar hanya ketika jumlah tiket `DITOLAK_KONTRAKTOR` / `USULAN_KONTRAKTOR` >= 1.
  - Sertakan tombol cepat untuk berpindah ke tab penolakan serta tautan langsung ke halaman detail tiket (`/regional-manager/[id]`).
  - Pastikan margin tetap tidak ditampilkan pada tampilan Regional Manager.

### Kategori 3: Verifikasi & Regresi

- [x] **R1.4 — Verifikasi fungsional & statis**
  - Uji skenario dengan >= 1 tiket berstatus `DITOLAK_KONTRAKTOR` / `USULAN_KONTRAKTOR` (tab badge, banner muncul, klik langsung mengarah ke tab/detail tiket).
  - Uji skenario kosong (0 tiket penolakan -> banner tersembunyi rapi, badge menampilkan `0` atau bersih).
  - Jalankan `pnpm exec tsc --noEmit` dan `pnpm test:unit`.

---

## Checkpoint

- [x] Tab **"Ditolak Kontraktor (Masuk S&B)"** menampilkan tiket `DITOLAK_KONTRAKTOR` dan `USULAN_KONTRAKTOR` sesuai cakupan cabang Regional Manager.
- [x] Banner peringatan muncul otomatis hanya saat ada minimal 1 tiket penolakan dan tidak memenuhi layar secara berlebihan.
- [x] Seluruh badge, tombol, dan panel mengikuti standar 100% solid color (tanpa transparansi/pastel pudar) dan bahasa ringkas.
- [x] `pnpm exec tsc --noEmit` dan `pnpm test:unit` lulus tanpa error.

---

## Outcome

Setelah Phase R1 selesai, Regional Manager tidak lagi melewatkan kasus penolakan Kontraktor yang masuk ke S&B Specialist karena tercampur dengan kuorum berjalan, tanpa menambah kompleksitas tabel database ataupun layanan email eksternal.
