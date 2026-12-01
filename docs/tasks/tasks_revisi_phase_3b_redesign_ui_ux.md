# Phase R3B: Perombakan UI/UX Mengacu Sparta Energy / Sparta Vendor Partnership (Poin 10 Lanjutan)

> **Prioritas**: P1 (Audit Selesai — Eksekusi Aktif)  
> **Referensi Note User**: Poin 10 — Perombakan UI/UX mengacu hasil audit langsung **Sparta Energy** (`energy.sparta-alfamart.web.id`) & **Sparta Vendor Partnership** (`vp.sparta-alfamart.web.id/spk`)  
> **Tier Effort & Estimasi**: Tier 3: Menengah–Tinggi (`3 – 5 hari`, dikalibrasi setelah audit live)  
> **Status**: `[x] Selesai`  
> **Arah Visual**: Sidebar terang (`bg-white`), header halaman terbuka, unified toolbar, tabel lapang 6 kolom (*Row-as-Link*), dan halaman detail 2 kolom (*sticky* approval rail).  
> **Target Area**: Layout Navigasi & Struktur Halaman, Struktur & UX Tabel Antrean/Katalog, Halaman Detail & Approval  
> **Referensi Dokumen**: [`../revisi-roadmap-sparta-pricing.md`](../revisi-roadmap-sparta-pricing.md), [`./tasks_revisi_phase_3_perapian_ui.md`](./tasks_revisi_phase_3_perapian_ui.md), [`../design-system.md`](./design-system.md)

---

## Overview

Phase R3B merupakan kelanjutan dari **Phase R3A** (baseline perapian kepadatan UI). Jika R3A berfokus merampingkan elemen yang ada, Phase R3B melakukan **perombakan pengalaman pengguna dan struktur tata letak (UI/UX)** di 3 area prioritas mengacu langsung pada contoh aplikasi **Sparta Energy / Sparta Vendor Partnership** — dengan tetap menjaga standar **100% Solid Color Anti-Slop**, **Concise UI Copy**, dialog **`Swal.fire`**, dan **margin tersembunyi di luar S&B**.

---

## Tasks

### Kategori 0: Kalibrasi Referensi Visual

- [x] **R3B.0 — Bedah aplikasi referensi Sparta Energy / Sparta Vendor Partnership & kunci blueprint desain per area**
  - Hasil audit live menetapkan 3 transformasi utama dengan mempertahankan **sidebar terang (`bg-white`)**:
    1. **Layout & Toolbar**: Header terbuka (`WorkspacePageHeader`) + `WorkspaceToolbar` terpadu pada kanvas `#F4F6F9` untuk 4 peran (`bm-manager`, `building-coordinator`, `regional-manager`, `sb-specialist`), menghilangkan hero counter ganda & badge cabang berulang.
    2. **Tabel Lapang & Row-as-Link**: `PengajuanHargaTable` dirampingkan menjadi 6–7 kolom dengan sel 2-baris, baris dapat diklik (*Row-as-Link*), group header terang, serta polish `TableActionButtons` & `MasterHargaClient`.
    3. **Detail & Approval 2 Kolom**: `PengajuanDetailLayout`, `bm-manager/[id]`, dan `regional-manager/[id]` menggunakan tata letak 2 kolom (`xl:grid-cols-[minmax(0,1fr)_360px]`) dengan panel keputusan *sticky*, `DetailSpesifikasi` solid, dan dukungan 3–10 toko pada `makeInitialStores`.

### Kategori 1: Layout Navigasi & Struktur Halaman

- [x] **R3B.1 — Rombak struktur sidebar, topbar, penempatan tab & filter halaman utama (`BM_MANAGER`, `BUILDING_COORDINATOR`, `REGIONAL_MANAGER`, `SB_SPECIALIST`)**
  - Buat `src/components/global/WorkspaceToolbar.tsx` (`WorkspacePageHeader` & `WorkspaceToolbar`) dan ekspor di `src/components/global/index.ts`.
  - Polish `AppLayoutShell.tsx`, `AppHeader.tsx`, dan `AppSidebar.tsx` (tetap `bg-white`, hilangkan badge angka statis tiruan).
  - Migrasikan `bm-manager/page.tsx`, `building-coordinator/page.tsx`, `regional-manager/page.tsx`, dan `sb-specialist/page.tsx`.
  - **UI Standard Check**: 100% solid opaque surfaces & bold badges, tanpa glassmorphism atau warna pastel pudar.

### Kategori 2: Struktur & UX Tabel Antrean / Katalog

- [x] **R3B.2 — Rombak struktur kolom, grouping, interaksi buka detail, dan aksi baris (`PengajuanHargaTable`, `TableActionButtons`, `MasterHargaClient`)**
  - Padatkan kolom `PengajuanHargaTable` menjadi 6–7 kolom lapang dengan sel 2 baris (`Item & Spesifikasi`, `Cabang & Tanggal`, gabungan tombol `Catatan` ke `Aksi`).
  - Terapkan **Row-as-Link** (`cursor-pointer` + `stopPropagation` pada aksi) dan group header paket berlatar terang (`bg-slate-100`).
  - Terapkan klik baris dan konsistensi solid pada `MasterHargaClient.tsx`.

### Kategori 3: Halaman Detail & Approval

- [x] **R3B.3 — Rombak tata letak halaman detail tiket & approval (`DetailSpesifikasi`, `PengajuanDetailLayout`, `bm-manager/[id]`, `regional-manager/[id]`)**
  - Terapkan tata letak 2 kolom desktop (`xl:grid-cols-[minmax(0,1fr)_360px]`) dengan *sticky decision rail* di kanan.
  - Hapus seluruh badge/panel pastel dan pastikan `makeInitialStores` di `bm-manager/[id]` mendukung 3–10 toko.
  - Pastikan margin tetap tidak tampil pada halaman BNM, BC, dan Regional Manager.

### Kategori 4: Verifikasi & Regresi

- [x] **R3B.4 — Audit visual & regresi menyeluruh lintas peran**
  - Audit grep anti-slop (`backdrop-blur`, `bg-*-*/opacity`, badge/panel pastel, `alert`/`confirm` native, kebocoran margin).
  - Pastikan `pnpm exec tsc --noEmit`, `pnpm test:unit`, dan `pnpm test:integration` lulus tanpa error, lalu sinkronkan `docs/tasks/README.md`.

---

## Checkpoint

- [x] Blueprint perubahan R3B selaras dengan screenshot referensi Sparta Energy / Sparta Vendor Partnership yang disetujui pengguna.
- [x] Ketiga area target (navigasi/halaman, tabel, detail/approval) konsisten secara UI/UX di seluruh peran.
- [x] Zero glassmorphism, zero badge pastel pudar, seluruh konfirmasi memakai `Swal.fire`, dan margin hanya tampil di S&B/Admin.
- [x] `pnpm exec tsc --noEmit`, `pnpm test:unit`, dan `pnpm test:integration` lulus 100%.

---

## Outcome

Setelah Phase R3B selesai, pengalaman pengguna dan tata letak antarmuka SPARTA Pricing selaras dengan standar UI/UX modern milik keluarga aplikasi Sparta (Energy / Vendor Partnership), jauh lebih intuitif, dan tetap stabil di seluruh alur bisnis.
