# Phase R3: Perapian Kepadatan UI & Ruang Napas Visual (Poin 10)

> **Prioritas**: P1 (Minggu 1 Hari 4–5 [Bagian A] & Minggu 2 Hari 10 [Bagian B] — Prioritas Utama 2 Minggu)  
> **Referensi Note User**: Poin 10 — UI coba contoh Sparta Energy / Sparta Vendor Partnership (perapian kepadatan UI agar tidak penuh/padat)  
> **Tier Effort & Estimasi**: Tier 2: Sedang (`2,5 – 3 hari`)  
> **Status**: `[ ] Belum Dimulai`  
> **Target File**: `src/components/global/AppLayoutShell.tsx`, `src/components/global/AppHeader.tsx`, `src/components/global/AppSidebar.tsx`, `src/components/global/table/PengajuanHargaTable.tsx`, `src/components/pengajuan/TabelAntrean.tsx`, `src/components/sb-specialist/MasterHargaClient.tsx`, `src/components/katalog/FilterKatalog.tsx`, `src/components/global/PengajuanDetailLayout.tsx`, `src/components/katalog/DetailHargaRilisContent.tsx`, serta halaman daftar peran utama  
> **Referensi Dokumen**: [`../revisi-roadmap-sparta-pricing.md`](../revisi-roadmap-sparta-pricing.md), [`../design-system.md`](../design-system.md)

---

## Overview

Phase R3 berfokus pada **penyederhanaan dan perapian kepadatan visual (*UI decluttering*)** tanpa merombak tema atau alur bisnis. Sasaran utamanya adalah mengurangi kesan "penuh dan padat" pada layar kerja operasional dengan merampingkan blok hero, menertibkan badge bertumpuk pada tabel, memberi ruang napas (*whitespace*) lebih lega, dan mengurangi kotak bersarang (*nested borders*) pada modal serta halaman detail — sambil tetap mematuhi standar **100% Solid Color Anti-Slop** (tanpa transparansi/glassmorphism atau badge pastel pudar) dan bahasa UI ringkas (*concise_ui_copy*).

---

## Tasks

### Kategori 1: Bagian A — Layout Shell, Header & Kartu Metrik (Minggu 1, Hari 4)

- [ ] **R3.1 — Rampingkan header halaman & spacing shell utama (`AppLayoutShell.tsx`, `AppHeader.tsx`, `AppSidebar.tsx`, `HeaderHalaman.tsx`)**
  - Kurangi tinggi vertikal blok hero/header pada halaman daftar (`bm-manager`, `building-coordinator`, `regional-manager`, `sb-specialist`) agar tabel kerja langsung terlihat tanpa banyak scroll.
  - Pertahankan keselarasan padding container utama, header profil, dan footer sidebar yang dinamis (`Head Office (HO)` / cabang aktif).

- [ ] **R3.2 — Standarkan kartu metrik ringkas di atas tabel**
  - Rapikan kartu statistik atas menjadi 1 baris *compact* dengan hierarki angka–label yang jelas dan tanpa teks penjelasan berulang (*concise_ui_copy*).
  - **UI Standard Check**: Gunakan surface putih solid (`bg-white`), border struktural solid (`border-2 border-slate-300`), dan kontras teks tinggi.

### Kategori 2: Bagian A — Penyederhanaan Kepadatan Tabel Utama (Minggu 1, Hari 5)

- [ ] **R3.3 — Kurangi badge bertumpuk & tambah ruang napas baris (`PengajuanHargaTable.tsx`, `TabelAntrean.tsx`, `MasterHargaClient.tsx`)**
  - Batasi maksimal 1–2 badge/chip esensial per sel tabel; pindahkan metadata sekunder ke teks polos rapi atau halaman detail.
  - Tambah padding vertikal/horizontal sel dan perbaiki *line-height* deskripsi item agar pemindaian mata lebih tenang.
  - **UI Standard Check**: Semua badge status tetap menggunakan Solid Bold Fill dengan teks putih tebal; hilangkan sisa badge pastel/transparan bila ditemukan.

- [ ] **R3.4 — Rapikan toolbar filter & pencarian (`FilterKatalog.tsx` & toolbar filter role)**
  - Susun input pencarian, dropdown filter, dan tombol reset dalam bar horizontal yang konsisten tingginya, dengan label ringkas dan input solid (`bg-white border-2 border-slate-300`).

### Kategori 3: Bagian B — Perapian Halaman Detail, Modal & Audit Lintas Role (Minggu 2, Hari 10)

- [ ] **R3.5 — Kurangi *nested borders* pada detail & modal (`PengajuanDetailLayout.tsx`, `DetailHargaRilisContent.tsx`, `ReviewUlangSpesifikasiModal.tsx`, `ModalPengajuanHargaWilayah.tsx`)**
  - Hilangkan kotak-dalam-kotak berlapis yang tidak perlu pada panel spesifikasi, rincian survei toko, dan modal pengajuan; gunakan pembatas garis tipis (`divide-y` / `border-b`) dan spasi seksi yang konsisten.
  - Pastikan rincian kalkulasi sederhana (`Material & Alat + Tenaga Kerja = Total`) tetap jelas terbaca tanpa kolom margin untuk non-S&B.

- [ ] **R3.6 — Audit visual & regresi lintas role utama**
  - Verifikasi tampilan pada akun/halaman `BM_MANAGER`, `BUILDING_COORDINATOR`, `REGIONAL_MANAGER`, dan `SB_SPECIALIST` (desktop & lebar laptop standar): tidak ada overflow tabel pecah, tidak ada teks terpotong tak wajar, dan tidak ada margin bocor ke non-S&B.
  - Jalankan `pnpm exec tsc --noEmit` dan `pnpm test:unit`.

---

## Checkpoint

- [ ] Tinggi header/hero halaman daftar lebih ringkas sehingga tabel utama langsung tampak di *above-the-fold*.
- [ ] Sel tabel utama tidak lagi dipenuhi badge bertumpuk; jarak baris terasa lega dan mudah dipindai.
- [ ] Modal survei/review dan halaman detail memiliki struktur seksi yang lebih bersih tanpa border berlapis berlebihan.
- [ ] Zero glassmorphism (`backdrop-blur-*`), zero `bg-*-*/opacity`, zero badge pastel pudar, serta seluruh dialog konfirmasi memakai `Swal.fire`.
- [ ] `pnpm exec tsc --noEmit` dan `pnpm test:unit` lulus tanpa error.

---

## Outcome

Setelah Phase R3 selesai, seluruh layar kerja utama dan halaman detail SPARTA Pricing tampil lebih bersih, lega, dan tenang secara visual tanpa mengorbankan kelengkapan informasi maupun kepatuhan pada standar Solid Color UI.
