# Master Task Index: SPARTA-HARGA Implementation Plan

Dokumen ini merupakan indeks rencana implementasi bertahap (*Task Breakdown Plan*) untuk pengembangan sistem **SPARTA-HARGA** (Repositori `master-harga-app`), disusun berdasarkan urutan **Bobot Prioritas** dan prinsip **Clean Architecture**:

---

## Sprint Revisi SPARTA Pricing — Papan Monitoring Tahapan (Phase R1 – R6)

Gunakan tabel di bawah ini untuk memantau progres implementasi Sprint Revisi (ubah status menjadi `[~] Berjalan` atau `[x] Selesai` serta centang item pada masing-masing file checklist):

| Phase | Dokumen Tasks | Ref. Note | Target Jadwal | Tier Effort | Checklist | Status |
| :---: | :--- | :---: | :--- | :--- | :---: | :--- |
| **R1** | **[`tasks_revisi_phase_1_notif_regional.md`](./tasks_revisi_phase_1_notif_regional.md)** — Alert & Tab Penolakan Kontraktor Regional | Poin 7 | Minggu 1 (Hari 1) | Tier 1: Effortless (`0,5–1 hari`) | `4 / 4` | `[x] Selesai` |
| **R2** | **[`tasks_revisi_phase_2_survei_dinamis.md`](./tasks_revisi_phase_2_survei_dinamis.md)** — Survei Min. 3 Toko + Tombol `(+)` s.d. 10 Toko | Poin 4 | Minggu 1 (Hari 2–3) | Tier 2: Rendah–Sedang (`1,5–2 hari`) | `7 / 7` | `[x] Selesai` |
| **R3A** | **[`tasks_revisi_phase_3_perapian_ui.md`](./tasks_revisi_phase_3_perapian_ui.md)** — Perapian Baseline Kepadatan UI | Poin 10 | Minggu 1 (Hari 4–5) & Minggu 2 (Hari 10) | Tier 2: Sedang (`2,5–3 hari`) | `6 / 6` | `[x] Selesai` |
| **R3B** | **[`tasks_revisi_phase_3b_redesign_ui_ux.md`](./tasks_revisi_phase_3b_redesign_ui_ux.md)** — Perombakan UI/UX Mengacu Sparta Energy / Vendor Partnership | Poin 10 | Setelah Referensi Screenshot Disepakati | Tier 3: Menengah–Tinggi (`3–5 hari`) | `0 / 5` | `[ ] Menunggu Referensi` |
| **R4** | **[`tasks_revisi_phase_4_matriks_cabang.md`](./tasks_revisi_phase_4_matriks_cabang.md)** — Tabel Matriks Perbandingan Harga per Cabang | Poin 8 | Minggu 2 (Hari 6–8) | Tier 2: Sedang (`2–2,5 hari`) | `0 / 6` | `[ ] Belum Dimulai` |
| **R5** | **[`tasks_revisi_phase_5_harga_wilayah.md`](./tasks_revisi_phase_5_harga_wilayah.md)** — Visibilitas UI Harga Wilayah & Script Seeding Excel Control | Poin 1 | Minggu 2 (Hari 8–9) | Tier 2: Sedang (`1,5–2 hari`) | `0 / 5` | `[ ] Belum Dimulai` |
| **R6** | **[`tasks_revisi_phase_6_histori_harga.md`](./tasks_revisi_phase_6_histori_harga.md)** — Historical Perubahan Harga & Trend *(Stretch Goal)* | Poin 2 | Akhir Minggu 2 / Awal Fase 2 | Tier 3: Menengah–Tinggi (`2,5–3,5 hari`) | `0 / 6` | `[ ] Belum Dimulai` |

**Backlog Ditunda (Fase Lanjutan — Di Luar Scope 2 Minggu):**
- **Poin 5 & 6** — SLA per proses, Dashboard Monitoring Bottleneck, Search Trend 1 Item, dan Chart Top 5 / Top 10 Kenaikan Harga *(menunggu Phase R6 & penetapan target SLA manajemen)*.
- **Poin 3** — Alur Approval Harga DC oleh `DC Specialist` & `DC Manager` *(menunggu kesiapan tim DC)*.
- **Poin 9** — Pendalaman model rekomendasi harga wilayah tertentu *(non-prioritas)*.

---

## Daftar Fase Implementasi Awal (Baseline) Berdasarkan Bobot Prioritas

| Dokumen Tugas | Nama Fase & Fokus Utama | Prioritas | Bobot | Sasaran Target |
| :--- | :--- | :---: | :---: | :--- |
| **[`tasks_phase_1_global_kit.md`](./tasks_phase_1_global_kit.md)** | **Shared Contracts & Pustaka Komponen Global** | **P0** | **95%** | Mendefinisikan TypeScript contracts (`src/types/`) dan 8 komponen domain reusable + unified template di [`src/components/global/`](../../src/components/global) agar unblock Dev A, Dev B, dan Dev C. |
| **[`tasks_phase_2_database_seeder.md`](./tasks_phase_2_database_seeder.md)** | **Database Seeder & Master Data Baseline** | **P1** | **85%** | Menyediakan seed data master PostgreSQL lengkap (`prisma/seed.ts`): 4 Divisi, Cabang, Sub-Wilayah, Koefisien AHSP, Kontraktor, Akun Whitelist, dan 6 Sampel Tiket Siklus Lengkap. |
| **[`tasks_phase_3_sso_whitelist.md`](./tasks_phase_3_sso_whitelist.md)** | **SSO Whitelist & State Machine Engine** | **P2** | **75%** | Integrasi pertukaran token `login-sparta`, Zero-Trust Whitelist guard (403 jika tidak terdaftar), session management, auto-redirect middleware, dan state machine audit log. |
| **[`tasks_phase_4_operasional_cabang.md`](./tasks_phase_4_operasional_cabang.md)** | **Operasional Cabang & Survei Lapangan (Person 2 - Dev A)** | **P1** | **85%** | Modul B&M Manager (Inisiasi & Review Layer 1), Workspace Building Coordinator (Survei 3 Toko Fisik, Multi-upload Nota), Master Toko Cabang, dan Layout Shell terintegrasi. |

---

## Rujukan Dokumen Arsitektur & Standar

- **[`../revisi-roadmap-sparta-pricing.md`](../revisi-roadmap-sparta-pricing.md)**: Breakdown 10 catatan revisi pengguna, klasifikasi *effort* (*Effortless* hingga *Ditunda*), dan roadmap 2 minggu.
- **[`../project-spec.md`](../project-spec.md)**: Spesifikasi arsitektur sistem, aturan bisnis multi-divisi, dan alur pra-survei hingga rilis master harga.
- **[`../design-system.md`](../design-system.md)**: Standar desain Alfamart Industrial High-Legibility (HEX Solid `#005BAC`, `#ED1C24`, `#FFD100`, tanpa `oklch`).
- **[`../database-schema-erd.md`](../database-schema-erd.md)**: Skema fisik 13 tabel PostgreSQL dan konvensi mapping `snake_case` Prisma 7.
- **[`../task-breakdown.md`](../task-breakdown.md)**: Matriks pembagian peran tim 4 orang Fullstack dan panduan kolaborasi anti-conflict.
