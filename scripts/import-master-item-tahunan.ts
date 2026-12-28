/**
 * Script Idempoten Importer 50 Item Tahunan (MasterItem & MasterHargaCabang)
 * Sumber: HARGA SATUAN - Sheet7 (1).csv (50 item dengan resep AHSP terisi)
 *
 * Format Resmi Sistem:
 * - kodeItem   : SIP-XXX
 * - kodeVarian : A
 * - kodeMaster : SIP-XXX-A-<KategoriTanpaSpasi>
 * - deskripsi  : generateDeskripsiOtomatis() dari src/types/pengajuan.ts
 *   (narasi teknis S&B yang tidak memiliki kolom khusus disimpan utuh di informasiTambahan)
 * - Cabang     : BDG, BLR, CKK (mengecualikan cabang UJI-*)
 * - berlakuSejak = 2025-11-01, marginTotalPersen = 15%, statusHarga = AKTIF
 */

import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { generateDeskripsiOtomatis } from "../src/types/pengajuan";

interface SeedItemTahunan {
  kodeItem: string;
  kategori: string;
  namaItem: string;
  ukuran: string;
  merk: string;
  lokasi: string;
  implementasi: string;
  satuan: string;
  hargaAwal: number;
  jenisCor?: string;
  tipe?: string;
  warna?: string;
  permukaan?: string;
  tebal?: string;
  toleransi?: string;
  informasiTambahan?: string;
}

const TARGET_CABANG_KODES = ["BDG", "BLR", "CKK"] as const;
const BERLAKU_SEJAK = new Date("2025-11-01T00:00:00.000Z");
const MARGIN_PERSEN = 15;
const DEFAULT_CSV_PATH =
  "C:\\Users\\UDevran\\Downloads\\HARGA SATUAN - Sheet7 (1).csv";

interface ParsedKomponenAhsp {
  kategori: "UPAH" | "MATERIAL" | "ALAT";
  nama: string;
  satuan: string;
  koefisien: number;
  hargaSatuan: number;
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQ = !inQ;
      }
    } else if (ch === "," && !inQ) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseAngkaId(raw: string): number {
  const clean = raw.replace(/[^0-9,.\-]/g, "").trim();
  if (!clean) return 0;
  if (clean.includes(",") && clean.includes(".")) {
    return Number(clean.replace(/\./g, "").replace(",", ".")) || 0;
  }
  if (clean.includes(",")) {
    return Number(clean.replace(",", ".")) || 0;
  }
  return Number(clean) || 0;
}

function parseAhspByKodeItem(csvPath: string): Map<string, ParsedKomponenAhsp[]> {
  const raw = fs.readFileSync(csvPath, "utf8").replace(/^\uFEFF/, "");
  const lines = raw.split(/\r?\n/);

  const mapByKode = new Map<string, Map<string, ParsedKomponenAhsp>>();
  let curKode = "";
  let curKat: "UPAH" | "MATERIAL" | "ALAT" = "MATERIAL";

  for (const line of lines) {
    const cols = parseCsvLine(line);
    const c0 = (cols[0] ?? "").trim();
    const c1 = (cols[1] ?? "").trim();
    const c2 = (cols[2] ?? "").trim();

    if (/^\d+$/.test(c0) && /^[A-Z]+-\d+/i.test(c1)) {
      curKode = c2 ? c1.toUpperCase() : "";
      curKat = "MATERIAL";
      continue;
    }
    if (!curKode) continue;

    const katRaw = (cols[8] ?? "").trim().toUpperCase();
    if (katRaw === "TENAGA KERJA") curKat = "UPAH";
    else if (katRaw === "BAHAN") curKat = "MATERIAL";
    else if (katRaw === "PERALATAN") curKat = "ALAT";

    const namaRaw = (cols[10] ?? "").replace(/\s+/g, " ").trim();
    const satuanRaw = (cols[11] ?? "").trim().toUpperCase();
    const koefRaw = (cols[12] ?? "").trim();
    const hargaRaw = (cols[13] ?? "").trim();

    if (!namaRaw || namaRaw === "KOMPONEN" || namaRaw === "#N/A") continue;
    const koef = parseAngkaId(koefRaw);
    if (!(koef > 0)) continue;

    const harga = parseAngkaId(hargaRaw);
    const satuan =
      satuanRaw && satuanRaw !== "#N/A"
        ? satuanRaw.slice(0, 20)
        : curKat === "UPAH"
          ? "OH"
          : "UNIT";

    let inner = mapByKode.get(curKode);
    if (!inner) {
      inner = new Map<string, ParsedKomponenAhsp>();
      mapByKode.set(curKode, inner);
    }

    const dedupeKey = `${curKat}::${namaRaw.toUpperCase()}`;
    const existing = inner.get(dedupeKey);
    if (existing) {
      existing.koefisien = Math.round((existing.koefisien + koef) * 10000) / 10000;
      if (existing.hargaSatuan <= 0 && harga > 0) existing.hargaSatuan = harga;
    } else {
      inner.set(dedupeKey, {
        kategori: curKat,
        nama: namaRaw.slice(0, 200),
        satuan,
        koefisien: Math.round(koef * 10000) / 10000,
        hargaSatuan: harga > 0 ? harga : curKat === "UPAH" ? 175000 : 0,
      });
    }
  }

  const result = new Map<string, ParsedKomponenAhsp[]>();
  for (const [kode, inner] of mapByKode) {
    result.set(kode, Array.from(inner.values()));
  }
  return result;
}

function defaultHargaUpah(nama: string): number {
  const up = nama.toUpperCase();
  if (up.includes("MANDOR")) return 275000;
  if (up.includes("KEPALA TUKANG")) return 225000;
  if (up.includes("TUKANG")) return 195000;
  return 155000;
}

const ITEMS_TAHUNAN: SeedItemTahunan[] = [
  // I. Pekerjaan Persiapan
  { kodeItem: "SIP-001", kategori: "Pekerjaan Persiapan", namaItem: "Pembersihan Lokasi", ukuran: "Standar", merk: "Umum", lokasi: "Area Proyek", implementasi: "Persiapan", satuan: "M2", hargaAwal: 25000 },
  { kodeItem: "SIP-002", kategori: "Pekerjaan Persiapan", namaItem: "Pembuatan Bedeng / Direksi Keet", ukuran: "Standar", merk: "Umum", lokasi: "Area Proyek", implementasi: "Persiapan", satuan: "M2", hargaAwal: 1500000 },
  { kodeItem: "SIP-003", kategori: "Pekerjaan Persiapan", namaItem: "Pekerjaan Pengukuran & Bouwplank", ukuran: "Standar", merk: "Umum", lokasi: "Area Proyek", implementasi: "Persiapan", satuan: "M1", hargaAwal: 85000 },
  { kodeItem: "SIP-004", kategori: "Pekerjaan Persiapan", namaItem: "Pagar Proyek", ukuran: "H 1.8 m", merk: "SNI", lokasi: "Eksterior", implementasi: "Pagar", satuan: "M1", hargaAwal: 350000, informasiTambahan: "seng + rangka" },

  // II. Pekerjaan Tanah
  { kodeItem: "SIP-011", kategori: "Pekerjaan Tanah", namaItem: "Galian Tanah", ukuran: "Standar", merk: "Umum", lokasi: "Area Proyek", implementasi: "Tanah", satuan: "M3", hargaAwal: 120000 },
  { kodeItem: "SIP-012", kategori: "Pekerjaan Tanah", namaItem: "Urug Tanah Kembali", ukuran: "Standar", merk: "Umum", lokasi: "Area Proyek", implementasi: "Tanah", satuan: "M3", hargaAwal: 85000 },
  { kodeItem: "SIP-013", kategori: "Pekerjaan Tanah", namaItem: "Urug Bekas / Puing Bongkaran", ukuran: "Standar", merk: "Umum", lokasi: "Area Proyek", implementasi: "Tanah", satuan: "M3", hargaAwal: 95000, informasiTambahan: "menggunakan bekas/puing bongkaran" },
  { kodeItem: "SIP-014", kategori: "Pekerjaan Tanah", namaItem: "Urug Sirtu", ukuran: "Sesuai Elevasi", merk: "Lokal", lokasi: "Area Proyek", implementasi: "Tanah", satuan: "M3", hargaAwal: 320000, informasiTambahan: "dari elevasi jalan + pemadatan" },
  { kodeItem: "SIP-015", kategori: "Pekerjaan Tanah", namaItem: "Urugan Tanah Padas", ukuran: "Sesuai Elevasi", merk: "Lokal", lokasi: "Area Proyek", implementasi: "Tanah", satuan: "M3", hargaAwal: 280000, informasiTambahan: "dari elevasi jalan + pemadatan" },
  { kodeItem: "SIP-016", kategori: "Pekerjaan Tanah", namaItem: "Urugan Tanah Urug", ukuran: "Sesuai Elevasi", merk: "Lokal", lokasi: "Area Proyek", implementasi: "Tanah", satuan: "M3", hargaAwal: 240000, informasiTambahan: "dari elevasi jalan + pemadatan, H urugan sesuai gambar" },

  // III. Pekerjaan Pondasi & Beton
  { kodeItem: "SIP-017", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Pondasi Batu Kali", jenisCor: "Campuran 1 PC : 6 PS", ukuran: "Standar", merk: "Lokal", lokasi: "Struktur Bawah", implementasi: "Pondasi", satuan: "M3", hargaAwal: 1050000 },
  { kodeItem: "SIP-019", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Pondasi Plat Setempat", jenisCor: "Campuran 1:2:3", ukuran: "Standar", merk: "SNI", lokasi: "Struktur Bawah", implementasi: "Pondasi", satuan: "M3", hargaAwal: 4200000 },
  { kodeItem: "SIP-020", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Pondasi Rolaq Bata", jenisCor: "Campuran 1 PC : 6 PS", ukuran: "Standar", merk: "Lokal", lokasi: "Struktur Bawah", implementasi: "Pondasi", satuan: "M3", hargaAwal: 950000 },
  { kodeItem: "SIP-022", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Sloof Beton", jenisCor: "Campuran 1:2:3", ukuran: "15x20 cm", merk: "SNI", toleransi: "Min 9,6 mm / 5,6 mm", lokasi: "Struktur Bawah", implementasi: "Sloof", satuan: "M3", hargaAwal: 4500000, informasiTambahan: "tul. 4 Ø10 mm, sengkang Ø6 mm - 150 mm, Lihat gambar" },
  { kodeItem: "SIP-068", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Kolom Beton Pedestal", jenisCor: "Campuran 1:2:3", ukuran: "20x20 cm", merk: "SNI", toleransi: "Min 9,6 mm / 5,6 mm", lokasi: "Struktur Bawah", implementasi: "Kolom Pedestal", satuan: "M3", hargaAwal: 4800000, informasiTambahan: "tul. 8 Ø10 mm, sengkang Ø6 mm - 150 mm" },
  { kodeItem: "SIP-023", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Kolom Beton", jenisCor: "Campuran 1:2:3", ukuran: "25x25 cm", merk: "SNI", toleransi: "Min 9,6 mm / 5,6 mm", lokasi: "Struktur", implementasi: "Kolom", satuan: "M3", hargaAwal: 4900000, informasiTambahan: "tul. 8 Ø10 mm, sengkang Ø6 mm - 150 mm" },
  { kodeItem: "SIP-024", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Kolom Beton", jenisCor: "Campuran 1:2:3", ukuran: "20x20 cm", merk: "SNI", toleransi: "Min 9,6 mm / 5,6 mm", lokasi: "Struktur", implementasi: "Kolom", satuan: "M3", hargaAwal: 4750000, informasiTambahan: "tul. 8 Ø10 mm, sengkang Ø6 mm - 150 mm" },
  { kodeItem: "SIP-025", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Kolom Beton", jenisCor: "Campuran 1:2:3", ukuran: "15x30 cm", merk: "SNI", toleransi: "Min 9,6 mm / 5,6 mm", lokasi: "Struktur", implementasi: "Kolom", satuan: "M3", hargaAwal: 4850000, informasiTambahan: "tul. 8 Ø10 mm, sengkang Ø6 mm - 150 mm" },
  { kodeItem: "SIP-026", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Balok Beton Struktur Dak Teras", jenisCor: "Campuran 1:2:3", ukuran: "20x30 cm", merk: "SNI", toleransi: "Min 11,6 mm / 7,6 mm", lokasi: "Dak Teras", implementasi: "Balok", satuan: "M3", hargaAwal: 5200000, informasiTambahan: "tul. 8 Ø12 mm, sengkang Ø8 mm - 150 mm, Lihat gambar" },
  { kodeItem: "SIP-027", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Balok Beton Struktur Dak", jenisCor: "Campuran 1:2:3", ukuran: "15x25 cm", merk: "SNI", toleransi: "Min 9,6 mm / 7,6 mm", lokasi: "Dak", implementasi: "Balok", satuan: "M3", hargaAwal: 4950000, informasiTambahan: "tul. 6 Ø10 mm, sengkang Ø8 mm - 150 mm, Lihat gambar" },
  { kodeItem: "SIP-028", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Ring Balk (Rb)", jenisCor: "Campuran 1:2:3", ukuran: "10x15 cm", merk: "SNI", toleransi: "Min 7,6 mm / 5,6 mm", lokasi: "Struktur", implementasi: "Ring Balk", satuan: "M1", hargaAwal: 165000, informasiTambahan: "tulangan 4 Ø8 mm, sengkang Ø6 mm - 150 mm, Lihat gambar" },
  { kodeItem: "SIP-029", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Kolom Praktis (Kp)", jenisCor: "Campuran 1:2:3", ukuran: "10x15 cm", merk: "SNI", toleransi: "Min 7,6 mm / 5,6 mm", lokasi: "Struktur", implementasi: "Kolom Praktis", satuan: "M1", hargaAwal: 155000, informasiTambahan: "tulangan 4 Ø8 mm, sengkang Ø6 mm - 150 mm, Lihat gambar" },
  { kodeItem: "SIP-030", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Cor Dak Beton", jenisCor: "Campuran 1:2:3", ukuran: "12 cm", merk: "SNI", tebal: "12 cm", toleransi: "Min 7,6 mm", lokasi: "Dak", implementasi: "Dak Beton", satuan: "M2", hargaAwal: 580000, informasiTambahan: "tul. Ø8 mm 2 lapis jarak 150 mm + dilapisi plastik, Lihat gambar" },
  { kodeItem: "SIP-031", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Plat Deker Beton", jenisCor: "Campuran 1:2:3", ukuran: "Sesuai Gambar", merk: "SNI", toleransi: "Min 11,6 mm", lokasi: "Saluran / Eksterior", implementasi: "Plat Deker", satuan: "M3", hargaAwal: 4600000, informasiTambahan: "tul. Ø12 mm 2 lapis jarak 150 mm, pengecoran terpisah per segmen tidak dicor langsung di atas saluran tanpa bekisting bawah saluran, Lihat gambar" },
  { kodeItem: "SIP-032", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Cor Beton Dudukan Brangkas", jenisCor: "Campuran 1:2:3", ukuran: "1x1x0,2 m", merk: "SNI", tebal: "10 cm", lokasi: "Ruang Brangkas", implementasi: "Lantai", satuan: "Unit", hargaAwal: 2400000, informasiTambahan: "tulangan besi Ø10 mm jarak 15 cm double + selimut brangkas tebal 10 cm tulangan Ø8 mm jarak 15 cm single, sesuai gambar terupdate" },
  { kodeItem: "SIP-034", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Cor Plat Lantai", jenisCor: "Wiremesh M6", ukuran: "8 cm", merk: "SNI", tebal: "8 cm", toleransi: "Min 5,5 mm", lokasi: "Lantai", implementasi: "Lantai", satuan: "M2", hargaAwal: 265000, informasiTambahan: "untuk tanah urugan di atas 60 cm" },
  { kodeItem: "SIP-033", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Cor Beton Dudukan Brangkas Lantai 2", jenisCor: "Campuran 1:2:3", ukuran: "60x66x10 cm", merk: "SNI", tebal: "10 cm", lokasi: "Dak Beton / Lantai 2", implementasi: "Lantai", satuan: "Unit", hargaAwal: 1850000, informasiTambahan: "tulangan besi Ø10 mm jarak 15 cm double + selimut brangkas tebal 10 cm tulangan Ø8 mm jarak 15 cm single, sesuai gambar terupdate" },
  { kodeItem: "SIP-208", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Cor Beton Tanpa Tulangan", jenisCor: "Campuran 1:2:3", ukuran: "Standar", merk: "SNI", lokasi: "Umum", implementasi: "Lantai", satuan: "M3", hargaAwal: 1350000, informasiTambahan: "tanpa tulangan" },

  // IV. Pekerjaan Pasangan
  { kodeItem: "SIP-035", kategori: "Pekerjaan Pasangan", namaItem: "Pasangan Dinding Bata", jenisCor: "Campuran 1 PC : 6 PS", ukuran: "Standar", merk: "Lokal", lokasi: "Dinding", implementasi: "Dinding", satuan: "M2", hargaAwal: 175000 },
  { kodeItem: "SIP-036", kategori: "Pekerjaan Pasangan", namaItem: "Pasangan Bata Ringan", ukuran: "10 cm", merk: "Lokal", tebal: "10 cm", lokasi: "Dinding", implementasi: "Dinding", satuan: "M2", hargaAwal: 195000 },
  { kodeItem: "SIP-037", kategori: "Pekerjaan Pasangan", namaItem: "Plester + Aci Dinding Bata", jenisCor: "Campuran 1 PC : 6 PS", ukuran: "Standar", merk: "SNI", lokasi: "Dinding", implementasi: "Dinding", satuan: "M2", hargaAwal: 125000 },
  { kodeItem: "SIP-038", kategori: "Pekerjaan Pasangan", namaItem: "Plester Tanpa Aci", ukuran: "Standar", merk: "SNI", lokasi: "Dinding Sopi-sopi Dalam", implementasi: "Dinding", satuan: "M2", hargaAwal: 85000 },
  { kodeItem: "SIP-039", kategori: "Pekerjaan Pasangan", namaItem: "Partisi Gypsum Dua Sisi", ukuran: "Metal Stud 73x27 mm", merk: "Aplus / Knauf", tebal: "9 mm", toleransi: "Min t 0,37 mm", lokasi: "Interior", implementasi: "Partisi", satuan: "M2", hargaAwal: 245000, informasiTambahan: "rangka metal stud 73x27 mm t: 0,4 mm kombinasi U runner 75x30 mm t: 0,4 mm" },
  { kodeItem: "SIP-040", kategori: "Pekerjaan Pasangan", namaItem: "Partisi Gypsum Satu Sisi", ukuran: "Metal Stud 73x27 mm", merk: "Aplus / Knauf", tebal: "9 mm", toleransi: "Min t 0,37 mm", lokasi: "Interior", implementasi: "Partisi", satuan: "M2", hargaAwal: 185000, informasiTambahan: "rangka metal stud 73x27 mm t: 0,4 mm kombinasi U runner 75x30 mm t: 0,4 mm" },
  { kodeItem: "SIP-041", kategori: "Pekerjaan Pasangan", namaItem: "Plafond Gypsum", ukuran: "Hollow 40x40x0,3 mm", merk: "Aplus / Knauf", tebal: "9 mm", toleransi: "Min 35x35x0,27 mm & 35x15x0,27 mm", lokasi: "Plafon Interior", implementasi: "Plafon", satuan: "M2", hargaAwal: 175000, informasiTambahan: "rangka hollow galvalume Kencana kombinasi 40x20x0,3 mm + kawat penggantung BWG 12 2,7 mm" },
  { kodeItem: "SIP-042", kategori: "Pekerjaan Pasangan", namaItem: "Plafond GRC", ukuran: "Hollow 40x40x0,3 mm", merk: "Kencana", tebal: "4 mm", toleransi: "Min 35x35x0,27 mm & 35x15x0,27 mm", lokasi: "Plafon", implementasi: "Plafon", satuan: "M2", hargaAwal: 185000, informasiTambahan: "rangka hollow galvalume Kencana kombinasi 40x20x0,3 mm + kawat penggantung BWG 12 2,7 mm" },
  { kodeItem: "SIP-638", kategori: "Pekerjaan Pasangan", namaItem: "Plafond PVC", ukuran: "Hollow 40x40x0,3 mm", merk: "Taco Superfon", tipe: "SP-010", toleransi: "Min 35x35x0,27 mm & 35x15x0,27 mm", lokasi: "Teras Dalam & Teras Luar", implementasi: "Plafon", satuan: "M2", hargaAwal: 265000, informasiTambahan: "List Plafond PVC Taco + rangka hollow kombinasi 40x20x0,3 mm + kawat penggantung BWG 12 2,7 mm" },
  { kodeItem: "SIP-269", kategori: "Pekerjaan Pasangan", namaItem: "Plafond Gypsum Tile", ukuran: "60x120 cm", merk: "Jayaboard", tipe: "JayaDeko Natura", tebal: "9 mm", lokasi: "Plafon Interior", implementasi: "Plafon", satuan: "M2", hargaAwal: 225000, informasiTambahan: "rangka & aksesoris ex. Jayaboard" },
  { kodeItem: "SIP-045", kategori: "Pekerjaan Pasangan", namaItem: "Pasang Paving Block", ukuran: "20x10x6 cm", merk: "Lokal", tebal: "6 cm", lokasi: "Area Parkir", implementasi: "Lantai", satuan: "M2", hargaAwal: 165000, informasiTambahan: "press mesin" },
  { kodeItem: "SIP-046", kategori: "Pekerjaan Pasangan", namaItem: "Pasang Paving Block", ukuran: "20x10x8 cm", merk: "Lokal", tebal: "8 cm", lokasi: "Area Parkir", implementasi: "Lantai", satuan: "M2", hargaAwal: 195000, informasiTambahan: "press mesin" },
  { kodeItem: "SIP-047", kategori: "Pekerjaan Pasangan", namaItem: "Pemasangan Pipa Drain Inbow", ukuran: '3/4"', merk: "Wavin", lokasi: "Dinding / AC", implementasi: "Plumbing", satuan: "Titik", hargaAwal: 325000, informasiTambahan: "inbow + perbaikan bobokan pipa refrigerant AC + perbaikan bekas bobokan listrik dan CCTV" },
  { kodeItem: "SIP-048", kategori: "Pekerjaan Pasangan", namaItem: "Peresapan AC", ukuran: "40x40x60 cm", merk: "Lokal", lokasi: "Eksterior", implementasi: "Drainase", satuan: "Unit", hargaAwal: 450000, informasiTambahan: "tutup cor beton" },
  { kodeItem: "SIP-051", kategori: "Pekerjaan Pasangan", namaItem: "Pasangan Kanstin Beton", ukuran: "15x20x40 cm", merk: "Lokal", warna: "Hitam Kuning", lokasi: "Area Parkir", implementasi: "Parkir", satuan: "M1", hargaAwal: 145000, informasiTambahan: "finishing cat hitam kuning" },
  { kodeItem: "SIP-053", kategori: "Pekerjaan Pasangan", namaItem: "Glassblock / Rooster Sirip", ukuran: "Standar", merk: "Lokal", lokasi: "Dinding", implementasi: "Dinding", satuan: "Unit", hargaAwal: 65000 },

  // V. Pekerjaan Besi
  { kodeItem: "SIP-054", kategori: "Pekerjaan Besi", namaItem: "WF 200x100x5,5x8 mm", ukuran: "200x100x5,5x8 mm", merk: "SNI", toleransi: "Min 195x95x5,2x7,7 mm", lokasi: "Struktur Besi", implementasi: "Struktur", satuan: "KG", hargaAwal: 34000, informasiTambahan: "include zinchromate" },
  { kodeItem: "SIP-055", kategori: "Pekerjaan Besi", namaItem: "WF 150x75x5x7 mm", ukuran: "150x75x5x7 mm", merk: "SNI", toleransi: "Min 145x70x4,7x6,7 mm", lokasi: "Struktur Besi", implementasi: "Struktur", satuan: "KG", hargaAwal: 34000, informasiTambahan: "include zinchromate" },
  { kodeItem: "SIP-056", kategori: "Pekerjaan Besi", namaItem: "CNP 125x50x20x2,3 mm", ukuran: "125x50x20x2,3 mm", merk: "SNI", toleransi: "Min 120x45x13x2 mm", lokasi: "Struktur Besi", implementasi: "Struktur", satuan: "KG", hargaAwal: 32000, informasiTambahan: "include zinchromate" },
  { kodeItem: "SIP-057", kategori: "Pekerjaan Besi", namaItem: "CNP 100x50x20x2,3 mm", ukuran: "100x50x20x2,3 mm", merk: "SNI", toleransi: "Min 95x45x13x2 mm", lokasi: "Struktur Besi", implementasi: "Struktur", satuan: "KG", hargaAwal: 32000, informasiTambahan: "include zinchromate" },
  { kodeItem: "SIP-058", kategori: "Pekerjaan Besi", namaItem: "CNP 75x45x15x1,6 mm", ukuran: "75x45x15x1,6 mm", merk: "SNI", toleransi: "Min 70x40x5x1,3 mm", lokasi: "Struktur Besi", implementasi: "Struktur", satuan: "KG", hargaAwal: 31000, informasiTambahan: "include zinchromate" },
  { kodeItem: "SIP-059", kategori: "Pekerjaan Besi", namaItem: "Hollow Besi Hitam 40x40x1,2 mm", ukuran: "40x40x1,2 mm", merk: "SNI", toleransi: "Min 35x35x1,08 mm", lokasi: "Struktur Besi", implementasi: "Struktur", satuan: "M1", hargaAwal: 95000, informasiTambahan: "include zinchromate" },
];

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const fileArgIdx = args.indexOf("--file");
  const csvPath =
    fileArgIdx >= 0 && args[fileArgIdx + 1]
      ? path.resolve(process.cwd(), args[fileArgIdx + 1])
      : DEFAULT_CSV_PATH;
  if (!fs.existsSync(csvPath)) {
    throw new Error(`File CSV sumber AHSP tidak ditemukan: ${csvPath}`);
  }
  const ahspByKode = parseAhspByKodeItem(csvPath);

  const envPath = path.resolve(process.cwd(), ".env");
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath, override: true });
  } else {
    dotenv.config();
  }

  const dbUrl = (process.env.DATABASE_URL || "").trim();
  if (!dbUrl) {
    throw new Error(`DATABASE_URL kosong. Periksa ${envPath}.`);
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: dbUrl }),
  });

  try {
    const divisiBld = await prisma.divisi.findUnique({
      where: { kodeDivisi: "DIV-BLD" },
      select: { id: true, kodeDivisi: true, namaDivisi: true },
    });
    if (!divisiBld) {
      throw new Error('Divisi "DIV-BLD" tidak ditemukan di database.');
    }

    const targetCabangs = await prisma.cabang.findMany({
      where: { kodeCabang: { in: [...TARGET_CABANG_KODES] }, isActive: true },
      select: { id: true, kodeCabang: true, namaCabang: true },
      orderBy: { kodeCabang: "asc" },
    });
    if (targetCabangs.length !== TARGET_CABANG_KODES.length) {
      const found = targetCabangs.map((c) => c.kodeCabang).join(", ");
      throw new Error(`Tidak semua cabang target (${TARGET_CABANG_KODES.join(", ")}) ditemukan. Ditemukan: ${found}`);
    }

    const oldSipCount = await prisma.masterItem.count({
      where: { kodeItem: { startsWith: "SIP-" } },
    });
    const oldBaselineCount = await prisma.pengajuanHarga.count({
      where: { nomorTiket: { startsWith: "BASE-2025-" } },
    });
    const pembuatUser =
      (await prisma.user.findFirst({
        where: { role: "SB_SPECIALIST", isActive: true },
        select: { id: true, email: true },
      })) ??
      (await prisma.user.findFirst({
        where: { isActive: true },
        select: { id: true, email: true },
      }));
    if (!pembuatUser) {
      throw new Error("Tidak ada user aktif untuk pembuat tiket baseline.");
    }

    const totalKomponenParsed = ITEMS_TAHUNAN.reduce(
      (acc, it) => acc + (ahspByKode.get(it.kodeItem)?.length ?? 0),
      0
    );

    console.log("=== LAPORAN IMPORT 50 ITEM TAHUNAN (FORMAT RESMI + BASELINE AHSP) ===");
    console.log(`Mode             : ${dryRun ? "DRY-RUN (Tanpa Tulis DB)" : "APPLY (Simpan DB)"}`);
    console.log(`CSV Sumber AHSP  : ${csvPath}`);
    console.log(`Divisi Target    : ${divisiBld.kodeDivisi} (${divisiBld.namaDivisi})`);
    console.log(`Cabang Target    : ${targetCabangs.map((c) => `${c.kodeCabang} (${c.namaCabang})`).join(", ")}`);
    console.log(`Jumlah Item CSV  : ${ITEMS_TAHUNAN.length} (Total baris AHSP parsed: ${totalKomponenParsed})`);
    console.log(`Item SIP Lama    : ${oldSipCount} (akan diganti)`);
    console.log(`Baseline Lama    : ${oldBaselineCount} (akan diganti)`);
    console.log(`Target Harga     : ${ITEMS_TAHUNAN.length * targetCabangs.length} baris MasterHargaCabang (berlakuSejak 2025-11-01, margin 15%)`);

    if (dryRun) {
      return;
    }

    const existingKoefs = await prisma.masterKoefisien.findMany({
      where: { divisiId: divisiBld.id, isActive: true },
      select: {
        id: true,
        kategoriKomponen: true,
        namaKomponen: true,
        itemMaterial: true,
        satuan: true,
        hargaAcuanDefault: true,
      },
    });
    const koefMap = new Map<string, { id: string; namaKomponen: string; satuan: string; hargaAcuanDefault: number }>();
    for (const k of existingKoefs) {
      const entry = {
        id: k.id,
        namaKomponen: k.namaKomponen,
        satuan: k.satuan,
        hargaAcuanDefault: Number(k.hargaAcuanDefault ?? 0),
      };
      koefMap.set(`${k.kategoriKomponen}::${k.namaKomponen.trim().toUpperCase()}`, entry);
      if (k.itemMaterial?.trim()) {
        const keyItem = `${k.kategoriKomponen}::${k.itemMaterial.trim().toUpperCase()}`;
        if (!koefMap.has(keyItem)) koefMap.set(keyItem, entry);
      }
    }

    let autoCreatedKoef = 0;
    const resolveKoefId = async (comp: ParsedKomponenAhsp) => {
      const key = `${comp.kategori}::${comp.nama.toUpperCase()}`;
      const found = koefMap.get(key);
      if (found) return found;

      const normNeedle = comp.nama
        .toUpperCase()
        .replace(/\bEX\.\s*/g, "")
        .replace(/[()]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      for (const [k, val] of koefMap) {
        if (!k.startsWith(`${comp.kategori}::`)) continue;
        const normCand = k
          .slice(comp.kategori.length + 2)
          .replace(/\bEX\.\s*/g, "")
          .replace(/[()]/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        if (normCand === normNeedle) return val;
      }

      const hargaDefault =
        comp.kategori === "UPAH"
          ? comp.hargaSatuan > 0
            ? comp.hargaSatuan
            : defaultHargaUpah(comp.nama)
          : null;

      const created = await prisma.masterKoefisien.create({
        data: {
          divisiId: divisiBld.id,
          kategoriKomponen: comp.kategori,
          namaKomponen: comp.nama,
          satuan: comp.satuan,
          nilaiKoefisienDefault: comp.koefisien > 0 ? comp.koefisien : 1,
          hargaAcuanDefault: hargaDefault,
          wajibSurveiToko: comp.kategori !== "UPAH",
          isActive: true,
        },
        select: { id: true, namaKomponen: true, satuan: true, hargaAcuanDefault: true },
      });
      const entry = {
        id: created.id,
        namaKomponen: created.namaKomponen,
        satuan: created.satuan,
        hargaAcuanDefault: Number(created.hargaAcuanDefault ?? 0),
      };
      koefMap.set(key, entry);
      autoCreatedKoef++;
      return entry;
    };

    const resolvedAhspByKode = new Map<
      string,
      Array<{
        masterKoefisienId: string;
        kategoriKomponen: "UPAH" | "MATERIAL" | "ALAT";
        namaKomponen: string;
        satuan: string;
        nilaiKoefisien: number;
        hargaAcuanSatuan: number;
      }>
    >();

    for (const item of ITEMS_TAHUNAN) {
      const parsed = ahspByKode.get(item.kodeItem) ?? [];
      const resolvedRows = [];
      for (const comp of parsed) {
        const k = await resolveKoefId(comp);
        const hargaUpah =
          comp.kategori === "UPAH"
            ? k.hargaAcuanDefault > 0
              ? k.hargaAcuanDefault
              : defaultHargaUpah(comp.nama)
            : 0;
        resolvedRows.push({
          masterKoefisienId: k.id,
          kategoriKomponen: comp.kategori,
          namaKomponen: k.namaKomponen,
          satuan: comp.satuan || k.satuan,
          nilaiKoefisien: comp.koefisien,
          hargaAcuanSatuan: hargaUpah,
        });
      }
      resolvedAhspByKode.set(item.kodeItem, resolvedRows);
    }

    await prisma.$transaction(async (tx) => {
      await tx.pengajuanHarga.deleteMany({
        where: { nomorTiket: { startsWith: "BASE-2025-" } },
      });
      await tx.masterItem.deleteMany({
        where: { kodeItem: { startsWith: "SIP-" } },
      });

      const createdItems = await Promise.all(
        ITEMS_TAHUNAN.map((item) => {
          const kodeVarian = "A";
          const cleanKatToken = item.kategori.replace(/\s+/g, "");
          const kodeMaster = `${item.kodeItem}-${kodeVarian}-${cleanKatToken}`;

          const deskripsiOtomatis = generateDeskripsiOtomatis({
            item: item.namaItem,
            jenisCor: item.jenisCor,
            ukuran: item.ukuran,
            merk: item.merk,
            warna: item.warna ?? "",
            tipe: item.tipe ?? "",
            tebal: item.tebal,
            permukaan: item.permukaan ?? "",
            toleransi: item.toleransi,
            lokasi: item.lokasi,
            implementasi: item.implementasi,
            informasiTambahan: item.informasiTambahan,
          });

          return tx.masterItem.create({
            data: {
              divisiId: divisiBld.id,
              kodeItem: item.kodeItem,
              kodeVarian,
              kodeMaster,
              kategori: item.kategori,
              jenisCor: item.jenisCor ?? null,
              namaItem: item.namaItem,
              ukuran: item.ukuran,
              merk: item.merk,
              tipe: item.tipe ?? null,
              warna: item.warna ?? null,
              permukaan: item.permukaan ?? null,
              tebal: item.tebal ?? null,
              toleransi: item.toleransi ?? null,
              lokasi: item.lokasi,
              satuan: item.satuan,
              deskripsiOtomatis,
            },
            select: { id: true, kodeItem: true, kodeMaster: true },
          });
        })
      );

      const hargaMap = new Map(ITEMS_TAHUNAN.map((i) => [i.kodeItem, i.hargaAwal]));

      for (const c of targetCabangs) {
        const baselineRows = await Promise.all(
          createdItems.map((m) => {
            const hargaAwal = hargaMap.get(m.kodeItem)!;
            return tx.pengajuanHarga.create({
              data: {
                nomorTiket: `BASE-2025-${c.kodeCabang}-${m.kodeItem}`,
                kodePaket: `PKT-BASE-${c.kodeCabang}-20251101`,
                divisiId: divisiBld.id,
                cabangId: c.id,
                masterItemId: m.id,
                pembuatUserId: pembuatUser.id,
                cakupanHarga: "INDUK_CABANG",
                status: "RELEASED",
                tanggalPengajuan: BERLAKU_SEJAK,
                marginAwalPersen: MARGIN_PERSEN,
                marginSNBPersen: MARGIN_PERSEN,
                hargaDitetapkanSNB: hargaAwal,
                catatanReview: "Baseline AHSP Tahunan 2025 dari Sheet7",
              },
              select: { id: true, masterItemId: true },
            });
          })
        );

        const tiketByMasterId = new Map(baselineRows.map((b) => [b.masterItemId!, b.id]));
        const rincianBatch: Array<{
          pengajuanHargaId: string;
          masterKoefisienId: string;
          namaKomponen: string;
          kategoriKomponen: string;
          satuan: string;
          nilaiKoefisien: number;
          hargaAcuanSatuan: number;
          marginPersen: number;
          subtotal: number;
        }> = [];

        for (const m of createdItems) {
          const tiketId = tiketByMasterId.get(m.id)!;
          const ahspRows = resolvedAhspByKode.get(m.kodeItem) ?? [];
          for (const r of ahspRows) {
            const subtotal =
              r.kategoriKomponen === "UPAH"
                ? Math.round(r.nilaiKoefisien * r.hargaAcuanSatuan)
                : 0;
            rincianBatch.push({
              pengajuanHargaId: tiketId,
              masterKoefisienId: r.masterKoefisienId,
              namaKomponen: r.namaKomponen,
              kategoriKomponen: r.kategoriKomponen,
              satuan: r.satuan,
              nilaiKoefisien: r.nilaiKoefisien,
              hargaAcuanSatuan: r.hargaAcuanSatuan,
              marginPersen: MARGIN_PERSEN,
              subtotal,
            });
          }
        }

        if (rincianBatch.length > 0) {
          await tx.rincianAhspPengajuan.createMany({ data: rincianBatch });
        }

        await tx.masterHargaCabang.createMany({
          data: createdItems.map((m) => ({
            masterItemId: m.id,
            cabangId: c.id,
            divisiId: divisiBld.id,
            pengajuanTerakhirId: tiketByMasterId.get(m.id)!,
            hargaFinalInduk: hargaMap.get(m.kodeItem)!,
            marginTotalPersen: MARGIN_PERSEN,
            statusHarga: "AKTIF" as const,
            berlakuSejak: BERLAKU_SEJAK,
          })),
        });
      }
    }, { timeout: 120000 });

    const [totalSipItem, totalHargaSip, totalLinked, totalBaselineRincian, perCabang, ujiHargaCount] = await Promise.all([
      prisma.masterItem.count({ where: { kodeItem: { startsWith: "SIP-" } } }),
      prisma.masterHargaCabang.count({
        where: { masterItem: { kodeItem: { startsWith: "SIP-" } } },
      }),
      prisma.masterHargaCabang.count({
        where: {
          masterItem: { kodeItem: { startsWith: "SIP-" } },
          pengajuanTerakhirId: { not: null },
        },
      }),
      prisma.rincianAhspPengajuan.count({
        where: { pengajuanHarga: { nomorTiket: { startsWith: "BASE-2025-" } } },
      }),
      prisma.masterHargaCabang.groupBy({
        by: ["cabangId"],
        where: { masterItem: { kodeItem: { startsWith: "SIP-" } } },
        _count: { _all: true },
      }),
      prisma.masterHargaCabang.count({
        where: {
          masterItem: { kodeItem: { startsWith: "SIP-" } },
          cabang: { kodeCabang: { startsWith: "UJI-" } },
        },
      }),
    ]);

    const cabangNameById = new Map(targetCabangs.map((c) => [c.id, c.kodeCabang]));
    console.log("\n=== HASIL AKHIR DATABASE ===");
    console.log(`MasterItem SIP-*            : ${totalSipItem}`);
    console.log(`MasterKoefisien Baru (auto) : ${autoCreatedKoef}`);
    console.log(`MasterHargaCabang SIP-*     : ${totalHargaSip} (terhubung baseline: ${totalLinked})`);
    console.log(`Total Rincian AHSP Baseline : ${totalBaselineRincian}`);
    for (const row of perCabang) {
      console.log(`  - ${cabangNameById.get(row.cabangId) ?? row.cabangId}: ${row._count._all}`);
    }
    console.log(`Baris di cabang UJI-*       : ${ujiHargaCount}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Gagal menjalankan import item tahunan:", err);
  process.exit(1);
});
