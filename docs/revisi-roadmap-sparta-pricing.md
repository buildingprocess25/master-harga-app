# Breakdown Revisi, Klasifikasi Effort & Roadmap 2 Minggu — SPARTA Pricing

Dokumen ini merangkum hasil bedah (*breakdown*) 10 catatan revisi dari pengguna terhadap kondisi aktual codebase **SPARTA-HARGA (`master-harga-app`)**, klasifikasi tingkat *effort* dari yang paling *effortless* hingga yang paling tinggi, serta rencana eksekusi prioritas **UI-First untuk 2 minggu ke depan**.

---

## 1. Ringkasan Eksekutif & Arah Prioritas

Berdasarkan hasil penyelarasan ruang lingkup, terdapat tiga prinsip utama untuk eksekusi tahap ini:

1. **Prioritas UI 2 Minggu ke Depan:** Fokus menyelesaikan fitur yang berdampak langsung pada kelancaran operasional dan kenyamanan visual pengguna — yaitu penyederhanaan kepadatan UI, matriks perbandingan harga antar cabang, survei minimal 3 toko yang fleksibel (`+` tambah toko), tampilan harga per wilayah, serta visibilitas penolakan kontraktor bagi Regional Manager.
2. **Maksimalkan Skema Database yang Sudah Ada:** Sebagian besar fitur prioritas (harga wilayah, survei > 3 toko, tab penolakan Regional, dan matriks cabang) dapat dibangun di atas tabel Prisma yang sudah tersedia tanpa migrasi skema berisiko.
3. **Parkir Fitur High-Effort & Dashboard:** Sesuai arahan, fitur **Dashboard SLA & Statistik** (Poin 5 & 6), **Approval DC** (Poin 3), dan **Pendalaman Rekomendasi Harga Wilayah** (Poin 9) ditunda terlebih dahulu.

**Distribusi 10 Catatan Revisi:**
- **Tier 1 (Effortless / Quick Win):** 1 item — masuk **Minggu 1**
- **Tier 2 (Rendah–Sedang):** 4 item — seluruhnya masuk **Sprint 2 Minggu**
- **Tier 3 (Menengah–Tinggi):** 1 item — **Stretch Goal Akhir Minggu 2 / Awal Fase 2**
- **Tier 4 (Tinggi / Ditunda):** 4 item — masuk **Fase Lanjutan**

---

## 2. Tabel Klasifikasi Effort (Urut dari Paling Effortless ke Paling Effort)

| Urutan Effort | No. Note | Topik Revisi | Tier Effort | Estimasi | Dampak DB | Status Sprint 2 Minggu |
| :---: | :---: | :--- | :--- | :---: | :--- | :--- |
| **1** | **7** | Notifikasi Regional saat Penolakan Kontraktor masuk ke S&B | **Tier 1: Effortless** | `0,5 – 1 hari` | Tidak ada (memanfaatkan `PengajuanHarga`) | **Masuk Minggu 1** |
| **2** | **4** | Survei Harga Minimal 3 Toko + Tombol `(+)` Tambah Toko | **Tier 2: Rendah–Sedang** | `1,5 – 2 hari` | Tidak ada (`SurveiTokoItem` sudah mendukung `urutanToko` dinamis) | **Masuk Minggu 1** |
| **3** | **1** | Provide Harga per Wilayah (Inject Manual Control + UI Wilayah) | **Tier 2: Sedang** | `1,5 – 2 hari` | Tidak ada (`WilayahCabang` & `MasterHargaWilayah` sudah tersedia; perlu script seeding) | **Masuk Minggu 2** |
| **4** | **8** | Tabel Matriks Perbandingan Harga per Cabang (+ Optimasi UX) | **Tier 2: Sedang** | `2 – 2,5 hari` | Tidak ada (pivot dari `MasterHargaCabang`) | **Masuk Minggu 2** |
| **5** | **10** | Perapian Kepadatan UI (Gaya Bersih & Lega ala Sparta Energy / Vendor Partnership) | **Tier 2: Sedang** | `2,5 – 3 hari` | Tidak ada (*pure UI/UX*) | **Masuk Minggu 1 & 2 (Prioritas Utama)** |
| **6** | **2** | Historical Perubahan Harga (Master Survei & Harga Rilis, Jumlah Perubahan & Trend) | **Tier 3: Menengah–Tinggi** | `2,5 – 3,5 hari` | Ada (`+1` tabel `RiwayatPerubahanHarga`) | **Stretch Goal Akhir Minggu 2 / Awal Fase 2** |
| **7** | **6** | Chart Dashboard Top 5 / Top 10 Item Trend Kenaikan Harga | **Tier 4: Tinggi (Ditunda)** | `3 – 4 hari` (setelah Poin 2) | Bergantung pada Poin 2 | **Ditunda (Fase Dashboard)** |
| **8** | **9** | Pendalaman Rekomendasi Harga Wilayah Tertentu | **Tier 4: Tinggi (Ditunda)** | `4 – 6 hari` | Perlu model/parameter rekomendasi | **Ditunda (Non-Prioritas)** |
| **9** | **3** | Approval Harga DC (`DC Specialist` & `DC Manager`) | **Tier 4: Tinggi (Ditunda)** | `4 – 6 hari` | Ada (`enum RoleUser`, aturan transisi DC) | **Ditunda (DC Belum Siap)** |
| **10** | **5** | SLA per Proses, Dashboard Monitoring Bottleneck & Search Trend 1 Item | **Tier 4: Sangat Tinggi (Ditunda)** | `5 – 8 hari` | Ada (konfigurasi target SLA + agregasi `ApprovalAuditLog`) | **Ditunda (Fase Dashboard)** |

---

## 3. Breakdown Detail per Poin (1 s.d. 10)

### Poin 7 — Notifikasi ke Regional saat Penolakan Kontraktor Masuk S&B
- **Catatan User:** *"Ketika ada penolakan di proses Approval Kontraktor dan masuk ke S&B, berikan notifikasi ke Regional juga."*
- **Kesepakatan Ruang Lingkup:** Menggunakan **tab & alert khusus di halaman Regional Manager** yang menarik langsung daftar tiket berstatus penolakan/banding kontraktor yang masuk ke S&B — **tanpa membuat tabel notifikasi baru dan tanpa integrasi email/SMTP**.
- **Kondisi Codebase Saat Ini:**
  - Data status `DITOLAK_KONTRAKTOR` dan `USULAN_KONTRAKTOR` sudah tersimpan di `PengajuanHarga`.
  - Pada `src/app/regional-manager/page.tsx`, status `PENDING_KONTRAKTOR`, `USULAN_KONTRAKTOR`, dan `DITOLAK_KONTRAKTOR` saat ini masih tercampur dalam satu tab *Penawaran Kontraktor*, sehingga kasus yang ditolak dan eskalasi ke S&B tidak langsung menonjol.
- **Rencana Implementasi:**
  - Tambahkan banner peringatan ringkas dan/atau tab terpisah **"Ditolak Kontraktor (Masuk S&B)"** dengan badge jumlah pada `src/app/regional-manager/page.tsx` serta tautan langsung menuju detail tiket terkait.

---

### Poin 4 — Survei Harga Minimal 3 Toko + Tombol `(+)` Tambah Toko
- **Catatan User:** *"Survey harga minimal 3 toko, berikan logo (+) untuk tambah toko."*
- **Kesepakatan Ruang Lingkup:** Berlaku seragam di **seluruh form survei** (Building Coordinator, Review Ulang BNM, dan Pengajuan Harga Wilayah BNM). Wajib mengisi minimal 3 toko, tersedia tombol `(+)` untuk menambah hingga **maksimal 10 toko**, dan tombol hapus khusus untuk baris toko ke-4 dan seterusnya.
- **Kondisi Codebase Saat Ini:**
  - Skema Prisma `SurveiTokoItem` memiliki `@@unique([rincianAhspId, urutanToko])`, sehingga database **sudah mendukung lebih dari 3 toko tanpa migrasi**.
  - Validasi dan helper saat ini masih mengunci tepat 3 toko (`[0, 1, 2]` / `makeThreeStores` / `validStores.slice(0, 3)`) di `src/lib/wilayah-ahsp.ts`, `/api/pengajuan/[id]/survey`, `/api/pengajuan/review`, `/api/pengajuan/wilayah`, `ReviewUlangSpesifikasiModal.tsx`, `ModalPengajuanHargaWilayah.tsx`, `SurveiPerKomponen.tsx`, serta komponen tampilan detail (`RincianSurvei3TokoCard.tsx`, `DetailHargaRilisContent.tsx`, `EvaluasiMarginWorkspace.tsx`, `MasterSurveiClient.tsx`).
- **Rencana Implementasi:**
  - Ubah logika kalkulasi dan validasi backend menjadi dinamis (`3 <= jumlahToko <= 10`) dengan pembagi rata-rata mengikuti jumlah toko aktual (`N` toko).
  - Tambahkan tombol `(+)` pada form input survei beserta tombol hapus untuk baris ke-4 dst., lalu perbarui label tampilan detail dari *"3 Toko"* menjadi dinamis (`N Toko` / *Rata-rata N Toko*).

---

### Poin 1 — Provide Harga per Wilayah (Inject Control + Tampilan UI)
- **Catatan User:** *"Provide harga per wilayah (nanti akan di inject oleh Control) sehingga harga per wilayah per cabang beda."*
- **Kesepakatan Ruang Lingkup:** Inject data dilakukan **secara manual ke database melalui script migrasi/seeding berbasis file Excel dari tim Control**, sementara sisi aplikasi berfokus memastikan **UI menampilkan harga per wilayah dengan jelas** (terutama membedakan harga cabang dasar vs variasi per wilayah).
- **Kondisi Codebase Saat Ini:**
  - Model `WilayahCabang` dan `MasterHargaWilayah` (relasi ke `MasterHargaCabang` + `Cabang`) serta alur pengajuan wilayah BNM (`ModalPengajuanHargaWilayah.tsx` dan `wilayah-pengajuan-service.ts`) sudah tersedia.
  - Belum ada script importer khusus format Excel dari tim Control, dan visibilitas harga antar wilayah di halaman katalog/perbandingan masih tersembunyi di balik modal drill-down.
- **Rencana Implementasi:**
  - Siapkan script seeding terstruktur untuk membaca template Excel tim Control ke `WilayahCabang` dan `MasterHargaWilayah`.
  - Perjelas tampilan variasi harga wilayah di Katalog Master Harga, modal rincian item, dan integrasikan indikator wilayah ke Tabel Matriks Perbandingan (Poin 8).
  - **Prasyarat:** Membutuhkan contoh/template file Excel resmi dari tim Control sebelum eksekusi seeding data produksi.

---

### Poin 8 — Tabel Matriks Perbandingan Harga per Cabang (+ Optimasi UX)
- **Catatan User:** *"Perbandingan harga per cabang dibuat seperti table (ada gambar contohnya)."*
- **Kesepakatan Ruang Lingkup:** Menyediakan tampilan tabel matriks pivot lintas cabang dengan struktur baris = `Item Pekerjaan` dan kolom = `Cabang-cabang` (mengacu pada gambar contoh pengguna), disertai penyempurnaan UX agar tetap nyaman dibaca untuk puluhan cabang dan ratusan item.

**Ilustrasi Format Matriks Referensi:**

| Item Pekerjaan | Cikokol | Cianjur | Cileungsi | Cilacap | Bandung | ... |
| :--- | ---: | ---: | ---: | ---: | ---: | :---: |
| Pondasi batu kali, 1 pc : 6 ps | 100.000 | 130.000 | 160.000 | 190.000 | 220.000 | ... |
| Pondasi plat setempat | 30.000 | 60.000 | 90.000 | 120.000 | 150.000 | ... |
| Pondasi rolaq bata, 1 pc : 6 ps | 50.000 | 80.000 | 110.000 | 140.000 | 170.000 | ... |

- **Kondisi Codebase Saat Ini:**
  - Saat ini baru tersedia perbandingan 1 item antar cabang satu regional di halaman detail tiket Regional Manager (`PerbandinganRegionalCard.tsx`). Di Katalog Master Harga (`MasterHargaNasionalView.tsx` & `MasterHargaClient.tsx`), harga per cabang harus dibuka satu per satu lewat modal.
- **6 Optimasi UX & Teknis yang Direkomendasikan:**
  1. **Sticky Kolom Item & Header:** Kolom `Item Pekerjaan` (+ satuan) terkunci di sisi kiri (*sticky left*) dan header cabang terkunci di atas saat tabel digeser horizontal/vertikal.
  2. **Filter Cerdas Agar Matriks Fokus:** Filter wajib untuk **Divisi** (default 1 divisi agar nilai per sel tunggal & jelas), filter **Regional**, **multi-select Cabang** pembanding (agar tidak memaksa memuat semua cabang nasional sekaligus), dan pencarian nama item.
  3. **Integrasi Harga Wilayah (Sinergi Poin 1):** Jika sebuah cabang memiliki harga khusus wilayah, tampilkan indikator ringkas pada sel (mis. badge/chip `+2 wilayah`) yang dapat diklik untuk membuka daftar harga per wilayahnya.
  4. **Toggle Sorotan Disparitas Opsional:** Sediakan sakelar opsional (*highlight* nilai terendah/tertinggi atau deviasi tinggi per baris) sehingga tabel tetap bersih secara default namun tetap membantu analisis cepat.
  5. **Drill-Down Sel & Ekspor Excel:** Klik sel angka untuk membuka rincian AHSP & tanggal berlaku harga cabang tersebut, plus tombol **Ekspor Excel (`.xlsx`/`.csv`)** sesuai hasil filter aktif.
  6. **Batasan Akses Peran:** S&B Specialist dapat membandingkan lintas cabang nasional; Regional Manager dibatasi pada cabang-cabang dalam cakupan regionalnya.

---

### Poin 10 — Perapian Kepadatan UI & Perombakan UI/UX (R3A & R3B)
- **Catatan User:** *"UI coba contoh Sparta energy atau sparta vendor partnership."*
- **Kesepakatan Ruang Lingkup:** Pengerjaan dipecah menjadi dua tahap agar terukur:
  - **Phase R3A (Baseline Decluttering — Selesai):** Penyederhanaan kepadatan tabel, header/hero, kartu metrik, dan pengurangan *nested borders*.
  - **Phase R3B (Perombakan UI/UX — Menunggu Referensi Screenshot):** Penataan ulang pengalaman & tata letak UI/UX mengacu pada contoh **Sparta Energy / Sparta Vendor Partnership** untuk 3 area utama: *(1) layout navigasi & struktur halaman*, *(2) struktur & UX tabel antrean/katalog*, dan *(3) halaman detail & approval*.
- **Kondisi Codebase Saat Ini:**
  - Komponen layout (`AppLayoutShell.tsx`, `AppSidebar.tsx`, `AppHeader.tsx`) dan tabel utama (`PengajuanHargaTable.tsx`, `MasterHargaClient.tsx`, `TabelAntrean.tsx`) saat ini menumpuk cukup banyak badge status, kode paket, sub-teks berulang, dan *nested border* dalam satu baris/layar.
- **4 Area Fokus Perapian:**
  1. **Kurangi Badge & Label Bertumpuk di Tabel:** Pertahankan maksimal 1–2 indikator paling penting per sel; pindahkan metadata sekunder ke tooltip atau halaman detail.
  2. **Rampingkan Header & Kartu Metrik:** Perkecil tinggi blok hero/ringkasan di atas halaman daftar agar tabel kerja utama langsung terlihat tanpa banyak *scroll*.
  3. **Ruang Napas Visual (*Whitespace*) Lebih Lega:** Tambah padding antar blok/baris tabel serta sederhanakan hierarki warna teks agar lebih tenang, namun tetap **100% solid & tegas** (tanpa transparansi/glassmorphism atau badge pastel pudar).
  4. **Sederhanakan Border Bertingkat pada Modal & Form Survei:** Kurangi kotak-dalam-kotak (*nested cards*) pada modal review, pengajuan wilayah, dan form survei toko.

---

### Poin 2 — Historical Perubahan Harga (Master Survei & Harga Rilis)
- **Catatan User:** *"Apabila ada perubahan harga dari perubahan master survey di beberapa item, buatkan historical perubahan harga tersebut berapa kali dan harga dulu dan sekarang (trend)."*
- **Kesepakatan Ruang Lingkup:** Catat & tampilkan histori perubahan harga (**jumlah perubahan, harga dulu → harga sekarang, selisih Rp & %, serta indikator trend**) setiap kali harga acuan Master Survei (`jadikanHargaAcuan`) atau harga rilis item (`MasterHargaCabang` / `MasterHargaWilayah`) diperbarui — **tanpa auto-cascade mengubah harga rilis item secara massal** saat komponen survei diperbarui.
- **Kondisi Codebase Saat Ini:**
  - `jadikanHargaAcuan` di `src/lib/services/master-survei-service.ts` langsung menimpa `hargaAcuanDefault` di `MasterKoefisien` tanpa mencatat riwayat. `ApprovalAuditLog` hanya mencatat log status tiket, bukan histori angka harga per item/komponen.
- **Rencana Implementasi (Stretch Goal / Awal Fase 2):**
  - Tambahkan 1 tabel baru **`RiwayatPerubahanHarga`** (mencatat target komponen/item, harga lama, harga baru, selisih, sumber perubahan, aktor, dan timestamp).
  - Sajikan ringkasan *"Diubah X kali · Rp Lama → Rp Baru (+Y%)"* serta modal timeline perubahan di Master Survei & Detail Item Master Harga.

---

### Poin 6 — Dashboard Top 5 / Top 10 Item Trend Kenaikan Harga *(Ditunda)*
- **Catatan User:** *"Di dashboard perlu ditampilkan item yang trend kenaikan harganya naik seperti chart (ambil top 5 atau top 10 saja)."*
- **Status:** **Ditunda (Fase Dashboard).**
- **Alasan & Ketergantungan:** Membutuhkan data histori perubahan harga dari **Poin 2 (`RiwayatPerubahanHarga`)** agar peringkat kenaikan (berdasarkan % atau nominal antar periode) akurat dan bukan hasil perkiraan dari satu tiket aktif saja.

---

### Poin 9 — Pendalaman Rekomendasi Harga Wilayah Tertentu *(Ditunda)*
- **Catatan User:** *"Perlu pendalaman terkait rekomendasi harga di wilayah tertentu seperti yang sudah dibuat (tidak prioritas)."*
- **Status:** **Ditunda (Non-Prioritas).**
- **Kondisi & Catatan:** Alur dasar pengajuan & perbandingan wilayah sudah ada di `wilayah-pengajuan-service.ts` dan `PerbandinganRegionalCard.tsx`. Pendalaman formula rekomendasi (mis. pembobotan jarak, indeks kemahalan, atau baseline multi-cabang) membutuhkan kajian bisnis lanjutan bersama Control dan B&M.

---

### Poin 3 — Approval Harga DC (`DC Specialist` & `DC Manager`) *(Ditunda)*
- **Catatan User:** *"Harga DC nanti approvalnya ke DC Specialist dan DC Manager (bisa nanti saja karena DC saat ini belum siap)."*
- **Status:** **Ditunda (Kesiapan Organisasi DC).**
- **Dampak Teknis Nanti:** Memerlukan penambahan nilai `RoleUser` di Prisma (`DC_SPECIALIST`, `DC_MANAGER`), penyesuaian routing approval khusus divisi `DC` pada `transisi-tiket.ts`, serta halaman workspace & guard khusus untuk kedua peran tersebut.

---

### Poin 5 — SLA per Proses, Dashboard Monitoring Bottleneck & Search Trend 1 Item *(Ditunda)*
- **Catatan User:** *"Nanti akan ditetapkan SLA dari setiap proses dan dibuat dashboard dari SLA tersebut untuk monitoring performance dan menganalisis bottleneck nantinya. Dibuat juga search item untuk melihat trend dari spesifik 1 item."*
- **Status:** **Ditunda (Fase Dashboard).**
- **Pondasi yang Sudah Ada & Gap:**
  - `ApprovalAuditLog.createdAt` sudah merekam jejak waktu perpindahan status di database sehingga data historis durasi antar tahap tetap aman terkumpul dari sekarang.
  - Gap sebelum eksekusi: belum ada ketetapan angka target SLA resmi per tahap proses (Survey BC, Review BM, Validasi S&B, Approval Regional, Kuorum Kontraktor), perhitungan hari kerja/libur, serta histori harga (Poin 2) untuk grafik trend 1 item.

---

## 4. Roadmap Eksekusi 2 Minggu (UI-First) & Fase Lanjutan

### Minggu 1 (Hari 1–5) — Quick Win, Survei Dinamis & Perapian UI Global
- **Hari 1 — Poin 7:** Tambah banner & tab *"Ditolak Kontraktor (Masuk S&B)"* di `src/app/regional-manager/page.tsx` dengan counter dan link langsung ke detail tiket.
- **Hari 2–3 — Poin 4:** Perbarui form survei BC, Review Ulang BNM, Pengajuan Wilayah BNM, API terkait, dan tampilan rincian agar wajib **minimal 3 toko** dengan tombol `(+)` **maksimal 10 toko** serta rata-rata dinamis *N* toko.
- **Hari 4–5 — Poin 10 (Bagian A):** Perapian kepadatan UI halaman utama (*AppShell*, hero/kartu metrik yang lebih ringkas, toolbar filter, dan penyederhanaan badge bertumpuk pada tabel daftar).

### Minggu 2 (Hari 6–10) — Matriks Perbandingan, UI Wilayah & Poles Detail
- **Hari 6–8 — Poin 8:** Bangun halaman/tab **Tabel Matriks Perbandingan Harga per Cabang** (sticky kolom item & header, filter Divisi/Regional/multi-cabang, indikator wilayah, drill-down sel, dan ekspor Excel).
- **Hari 8–9 — Poin 1:** Perjelas tampilan harga per wilayah di Katalog Master Harga, modal item, dan matriks cabang; siapkan template & script seeding Excel untuk tim Control.
- **Hari 10 — Poin 10 (Bagian B) & Verifikasi:** Poles kepadatan halaman detail tiket, modal survei/approval, dan lakukan uji regresi UI serta validasi tipe/unit test.

### Stretch Goal & Fase Lanjutan (Setelah Sprint 2 Minggu)
- **Stretch Goal Akhir Minggu 2 / Awal Fase 2 — Poin 2:** Implementasi model `RiwayatPerubahanHarga` + UI histori perubahan harga & trend pada Master Survei dan Master Harga.
- **Fase 2 (Dashboard & Analitik) — Poin 5 & 6:** Dashboard SLA monitoring bottleneck antar proses, search grafik trend per 1 item, dan chart Top 5 / Top 10 kenaikan harga.
- **Fase 3 (Ekspansi Peran & Riset) — Poin 3 & 9:** Alur approval `DC Specialist` & `DC Manager` setelah struktur tim DC siap, serta pendalaman model rekomendasi harga wilayah.

### Papan Monitoring & Checklist per Phase
Pantau progres harian masing-masing fase melalui **[Papan Monitoring Tahapan (`docs/tasks/README.md`)](./tasks/README.md)** dan checklist detail berikut:
- **Phase R1 (Poin 7):** [`tasks_revisi_phase_1_notif_regional.md`](./tasks/tasks_revisi_phase_1_notif_regional.md)
- **Phase R2 (Poin 4):** [`tasks_revisi_phase_2_survei_dinamis.md`](./tasks/tasks_revisi_phase_2_survei_dinamis.md)
- **Phase R3A (Poin 10 — Baseline Perapian UI):** [`tasks_revisi_phase_3_perapian_ui.md`](./tasks/tasks_revisi_phase_3_perapian_ui.md)
- **Phase R3B (Poin 10 — Perombakan UI/UX Mengacu Referensi):** [`tasks_revisi_phase_3b_redesign_ui_ux.md`](./tasks/tasks_revisi_phase_3b_redesign_ui_ux.md)
- **Phase R4 (Poin 8):** [`tasks_revisi_phase_4_matriks_cabang.md`](./tasks/tasks_revisi_phase_4_matriks_cabang.md)
- **Phase R5 (Poin 1):** [`tasks_revisi_phase_5_harga_wilayah.md`](./tasks/tasks_revisi_phase_5_harga_wilayah.md)
- **Phase R6 (Poin 2):** [`tasks_revisi_phase_6_histori_harga.md`](./tasks/tasks_revisi_phase_6_histori_harga.md)

---

## 5. Risiko, Ketergantungan & Tindak Lanjut

1. **Template & Data Excel Tim Control (Poin 1):** UI harga per wilayah dapat disiapkan langsung, namun script inject/seeding menunggu struktur kolom dan file final dari tim Control.
2. **Referensi Visual Opsional (Poin 10):** Jika tersedia 1–2 screenshot halaman favorit dari Sparta Energy / Vendor Partnership, dapat dilampirkan sebagai acuan kalibrasi *spacing*; jika tidak, tim langsung mengacu pada prinsip perapian kepadatan di atas agar jadwal 2 minggu tidak terhambat.
3. **Ketetapan Target SLA Manajemen (Poin 5):** Sebelum memasuki Fase 2 (Dashboard), perlu ditetapkan kesepakatan durasi SLA masing-masing tahap beserta aturan hari kerja/libur agar perhitungan *bottleneck* konsisten.
