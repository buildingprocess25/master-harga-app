/**
 * Script Idempoten Importer 50 Item Tahunan (MasterItem & MasterHargaCabang)
 * Sumber: HARGA SATUAN - Sheet7 (1).csv (hanya 50 item yang memiliki resep AHSP terisi)
 *
 * Aturan yang dikonfirmasi user:
 * - Format kode: kodeItem = SIP-XXX, kodeVarian = "A", kodeMaster = "SIP-XXX-A" (DIV-BLD)
 * - Mengganti data dummy SIP-* lama (PengajuanHarga.masterItemId onDelete: SetNull)
 * - Hanya aktif di 3 cabang produksi: BDG, BLR, CKK (mengecualikan cabang UJI-*)
 * - berlakuSejak = 2025-11-01, marginTotalPersen = 15, statusHarga = AKTIF
 *
 * Penggunaan:
 *   pnpm exec tsx scripts/import-master-item-tahunan.ts --dry-run
 *   pnpm exec tsx scripts/import-master-item-tahunan.ts
 */

import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { buatDeskripsiOtomatis } from "../src/lib/utils";

interface SeedItemTahunan {
  kodeItem: string;
  kategori: string;
  namaItem: string;
  ukuran: string;
  merk: string;
  lokasi: string;
  satuan: string;
  hargaAwal: number;
  jenisCor?: string;
  tipe?: string;
  warna?: string;
  permukaan?: string;
  tebal?: string;
  toleransi?: string;
}

const TARGET_CABANG_KODES = ["BDG", "BLR", "CKK"] as const;
const BERLAKU_SEJAK = new Date("2025-11-01T00:00:00.000Z");
const MARGIN_PERSEN = 15;

const ITEMS_TAHUNAN: SeedItemTahunan[] = [
  { kodeItem: "SIP-001", kategori: "Pekerjaan Persiapan", namaItem: "Pembersihan lokasi", ukuran: "Standar", merk: "Umum", lokasi: "Area Proyek", satuan: "M2", hargaAwal: 25000 },
  { kodeItem: "SIP-002", kategori: "Pekerjaan Persiapan", namaItem: "Pembuatan bedeng / direksi keet", ukuran: "Standar", merk: "Umum", lokasi: "Area Proyek", satuan: "M2", hargaAwal: 1500000 },
  { kodeItem: "SIP-003", kategori: "Pekerjaan Persiapan", namaItem: "Pekerjaan pengukuran & bowplank", ukuran: "Standar", merk: "Umum", lokasi: "Area Proyek", satuan: "M1", hargaAwal: 85000 },
  { kodeItem: "SIP-004", kategori: "Pekerjaan Persiapan", namaItem: "Pagar proyek (seng + rangka) H : 1.8 m", ukuran: "H 1.8 m", merk: "SNI", lokasi: "Eksterior", satuan: "M1", hargaAwal: 350000 },
  { kodeItem: "SIP-011", kategori: "Pekerjaan Tanah", namaItem: "Galian tanah", ukuran: "Standar", merk: "Umum", lokasi: "Area Proyek", satuan: "M3", hargaAwal: 120000 },
  { kodeItem: "SIP-012", kategori: "Pekerjaan Tanah", namaItem: "Urug tanah kembali", ukuran: "Standar", merk: "Umum", lokasi: "Area Proyek", satuan: "M3", hargaAwal: 85000 },
  { kodeItem: "SIP-013", kategori: "Pekerjaan Tanah", namaItem: "Urug menggunakan bekas/puing bongkaran", ukuran: "Standar", merk: "Umum", lokasi: "Area Proyek", satuan: "M3", hargaAwal: 95000 },
  { kodeItem: "SIP-014", kategori: "Pekerjaan Tanah", namaItem: "Urug sirtu dari elevasi jalan + pemadatan", ukuran: "Standar", merk: "Lokal", lokasi: "Area Proyek", satuan: "M3", hargaAwal: 320000 },
  { kodeItem: "SIP-015", kategori: "Pekerjaan Tanah", namaItem: "Urugan tanah padas dari elevasi jalan + pemadatan", ukuran: "Standar", merk: "Lokal", lokasi: "Area Proyek", satuan: "M3", hargaAwal: 280000 },
  { kodeItem: "SIP-016", kategori: "Pekerjaan Tanah", namaItem: "Urugan tanah urug dari elevasi jalan + pemadatan", ukuran: "Standar", merk: "Lokal", lokasi: "Area Proyek", satuan: "M3", hargaAwal: 240000 },
  { kodeItem: "SIP-017", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Pondasi batu kali, 1 pc : 6 ps", ukuran: "1 pc : 6 ps", merk: "Lokal", lokasi: "Struktur Bawah", satuan: "M3", hargaAwal: 1050000, jenisCor: "Site Mix" },
  { kodeItem: "SIP-019", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Pondasi plat setempat", ukuran: "Standar", merk: "SNI", lokasi: "Struktur Bawah", satuan: "M3", hargaAwal: 4200000, jenisCor: "Site Mix" },
  { kodeItem: "SIP-020", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Pondasi rolaq bata, 1 pc : 6 ps", ukuran: "1 pc : 6 ps", merk: "Lokal", lokasi: "Struktur Bawah", satuan: "M3", hargaAwal: 950000, jenisCor: "Site Mix" },
  { kodeItem: "SIP-022", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Sloof beton 15x20 cm campuran 1:2:3 tul. 4 Ø10 mm, sengkang Ø6-150 mm", ukuran: "15x20 cm", merk: "SNI", lokasi: "Struktur Bawah", satuan: "M3", hargaAwal: 4500000, jenisCor: "Site Mix", toleransi: "min 9,6 mm / 5,6 mm" },
  { kodeItem: "SIP-068", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Kolom beton 20x20 cm campuran 1:2:3, tul 8 Ø10 mm (kolom pedestal)", ukuran: "20x20 cm", merk: "SNI", lokasi: "Struktur", satuan: "M3", hargaAwal: 4800000, jenisCor: "Site Mix", toleransi: "min 9,6 mm / 5,6 mm" },
  { kodeItem: "SIP-023", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Kolom beton 25x25 cm campuran 1:2:3, tul 8 Ø10 mm, sengkang Ø6-150 mm", ukuran: "25x25 cm", merk: "SNI", lokasi: "Struktur", satuan: "M3", hargaAwal: 4900000, jenisCor: "Site Mix", toleransi: "min 9,6 mm / 5,6 mm" },
  { kodeItem: "SIP-024", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Kolom beton 20x20 cm campuran 1:2:3, tul 8 Ø10 mm, sengkang Ø6-150 mm", ukuran: "20x20 cm", merk: "SNI", lokasi: "Struktur", satuan: "M3", hargaAwal: 4750000, jenisCor: "Site Mix", toleransi: "min 9,6 mm / 5,6 mm" },
  { kodeItem: "SIP-025", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Kolom beton 15x30 cm campuran 1:2:3, tul 8 Ø10 mm, sengkang Ø6-150 mm", ukuran: "15x30 cm", merk: "SNI", lokasi: "Struktur", satuan: "M3", hargaAwal: 4850000, jenisCor: "Site Mix", toleransi: "min 9,6 mm / 5,6 mm" },
  { kodeItem: "SIP-026", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Balok beton 20x30 cm struktur dak teras campuran 1:2:3, tul 8 Ø12 mm", ukuran: "20x30 cm", merk: "SNI", lokasi: "Dak Teras", satuan: "M3", hargaAwal: 5200000, jenisCor: "Site Mix", toleransi: "min 11,6 mm / 7,6 mm" },
  { kodeItem: "SIP-027", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Balok beton 15x25 cm struktur dak campuran 1:2:3, tul 6 Ø10 mm", ukuran: "15x25 cm", merk: "SNI", lokasi: "Dak", satuan: "M3", hargaAwal: 4950000, jenisCor: "Site Mix", toleransi: "min 9,6 mm / 7,6 mm" },
  { kodeItem: "SIP-028", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Ring balk 10x15 cm campuran 1:2:3, tulangan 4 Ø8 mm (Rb)", ukuran: "10x15 cm", merk: "SNI", lokasi: "Struktur", satuan: "M1", hargaAwal: 165000, jenisCor: "Site Mix", toleransi: "min 7,6 mm / 5,6 mm" },
  { kodeItem: "SIP-029", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Kolom praktis 10x15 cm campuran 1:2:3, tulangan 4 Ø8 mm (Kp)", ukuran: "10x15 cm", merk: "SNI", lokasi: "Struktur", satuan: "M1", hargaAwal: 155000, jenisCor: "Site Mix", toleransi: "min 7,6 mm / 5,6 mm" },
  { kodeItem: "SIP-030", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Cor dak beton tebal 12 cm campuran 1:2:3, tul Ø8 mm 2 lapis + plastik", ukuran: "T 12 cm", merk: "SNI", lokasi: "Dak", satuan: "M2", hargaAwal: 580000, jenisCor: "Site Mix", tebal: "12 cm", toleransi: "min 7,6 mm" },
  { kodeItem: "SIP-031", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Plat deker beton campuran 1:2:3, tul Ø12 mm 2 lapis (per segmen)", ukuran: "Standar", merk: "SNI", lokasi: "Saluran / Eksterior", satuan: "M3", hargaAwal: 4600000, jenisCor: "Site Mix", toleransi: "min 11,6 mm" },
  { kodeItem: "SIP-032", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Cor beton 1:2:3 dudukan brangkas 1x1x0,2 m + selimut brangkas 10 cm", ukuran: "1x1x0,2 m", merk: "SNI", lokasi: "Ruang Brangkas", satuan: "Unit", hargaAwal: 2400000, jenisCor: "Site Mix", tebal: "10 cm" },
  { kodeItem: "SIP-034", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Cor plat lantai tebal 8 cm, wiremesh M6 (tanah urugan > 60 cm)", ukuran: "T 8 cm", merk: "SNI", lokasi: "Lantai", satuan: "M2", hargaAwal: 265000, jenisCor: "Site Mix", tebal: "8 cm", toleransi: "min 5,5 mm" },
  { kodeItem: "SIP-033", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Cor beton 1:2:3 dudukan brangkas 60x66x10 cm (dak/lantai 2)", ukuran: "60x66x10 cm", merk: "SNI", lokasi: "Dak / Lantai 2", satuan: "Unit", hargaAwal: 1850000, jenisCor: "Site Mix", tebal: "10 cm" },
  { kodeItem: "SIP-208", kategori: "Pekerjaan Pondasi & Beton", namaItem: "Cor beton campuran 1:2:3 tanpa tulangan", ukuran: "1:2:3", merk: "SNI", lokasi: "Umum", satuan: "M3", hargaAwal: 1350000, jenisCor: "Site Mix" },
  { kodeItem: "SIP-035", kategori: "Pekerjaan Pasangan", namaItem: "Pasangan dinding bata, 1 pc : 6 ps", ukuran: "1 pc : 6 ps", merk: "Lokal", lokasi: "Dinding", satuan: "M2", hargaAwal: 175000 },
  { kodeItem: "SIP-036", kategori: "Pekerjaan Pasangan", namaItem: "Pasangan bata ringan merk Lokal tebal 10 cm", ukuran: "T 10 cm", merk: "Lokal", lokasi: "Dinding", satuan: "M2", hargaAwal: 195000, tebal: "10 cm" },
  { kodeItem: "SIP-037", kategori: "Pekerjaan Pasangan", namaItem: "Plester + aci untuk pasangan dinding bata 1 pc : 6 ps", ukuran: "1 pc : 6 ps", merk: "SNI", lokasi: "Dinding", satuan: "M2", hargaAwal: 125000 },
  { kodeItem: "SIP-038", kategori: "Pekerjaan Pasangan", namaItem: "Plester tanpa aci untuk dinding sopi-sopi dalam", ukuran: "Standar", merk: "SNI", lokasi: "Dinding Sopi-sopi", satuan: "M2", hargaAwal: 85000 },
  { kodeItem: "SIP-039", kategori: "Pekerjaan Pasangan", namaItem: "Partisi gypsum 9 mm dua sisi Aplus/Knauf + rangka metal stud", ukuran: "9 mm (2 sisi)", merk: "Aplus / Knauf", lokasi: "Interior", satuan: "M2", hargaAwal: 245000, tebal: "9 mm", toleransi: "min 0,37 mm" },
  { kodeItem: "SIP-040", kategori: "Pekerjaan Pasangan", namaItem: "Partisi gypsum 9 mm satu sisi Aplus/Knauf + rangka metal stud", ukuran: "9 mm (1 sisi)", merk: "Aplus / Knauf", lokasi: "Interior", satuan: "M2", hargaAwal: 185000, tebal: "9 mm", toleransi: "min 0,37 mm" },
  { kodeItem: "SIP-041", kategori: "Pekerjaan Pasangan", namaItem: "Plafond gypsum 9mm Aplus/Knauf + rangka hollow galvalume Kencana", ukuran: "9 mm", merk: "Aplus / Knauf", lokasi: "Plafon Interior", satuan: "M2", hargaAwal: 175000, tebal: "9 mm", toleransi: "min 35x35x0,27 mm" },
  { kodeItem: "SIP-042", kategori: "Pekerjaan Pasangan", namaItem: "Plafond GRC 4mm + rangka hollow galvalume Kencana", ukuran: "4 mm", merk: "Kencana", lokasi: "Plafon", satuan: "M2", hargaAwal: 185000, tebal: "4 mm", toleransi: "min 35x35x0,27 mm" },
  { kodeItem: "SIP-638", kategori: "Pekerjaan Pasangan", namaItem: "Plafond PVC Taco Superfon SP-010 + List + Rangka Hollow", ukuran: "40x40 / 40x20", merk: "Taco Superfon", lokasi: "Teras Dalam & Luar", satuan: "M2", hargaAwal: 265000, tipe: "SP-010", toleransi: "min 35x35x0,27 mm" },
  { kodeItem: "SIP-269", kategori: "Pekerjaan Pasangan", namaItem: "Plafond gypsum tile 9mm Jayaboard JayaDeko Natura 60x120 cm", ukuran: "60x120 cm (9mm)", merk: "Jayaboard", lokasi: "Plafon Interior", satuan: "M2", hargaAwal: 225000, tipe: "JayaDeko Natura", tebal: "9 mm" },
  { kodeItem: "SIP-045", kategori: "Pekerjaan Pasangan", namaItem: "Pasang paving block area parkir ukuran 20x10x6 cm*press mesin", ukuran: "20x10x6 cm", merk: "Lokal", lokasi: "Area Parkir", satuan: "M2", hargaAwal: 165000, tebal: "6 cm" },
  { kodeItem: "SIP-046", kategori: "Pekerjaan Pasangan", namaItem: "Pasang paving block area parkir ukuran 20x10x8 cm*press mesin", ukuran: "20x10x8 cm", merk: "Lokal", lokasi: "Area Parkir", satuan: "M2", hargaAwal: 195000, tebal: "8 cm" },
  { kodeItem: "SIP-047", kategori: "Pekerjaan Pasangan", namaItem: "Pemasangan pipa drain 3/4\" Wavin inbow + perbaikan bobokan", ukuran: "3/4\"", merk: "Wavin", lokasi: "Dinding / AC", satuan: "Titik", hargaAwal: 325000 },
  { kodeItem: "SIP-048", kategori: "Pekerjaan Pasangan", namaItem: "Peresapan AC uk 40x40x60 cm + tutup cor beton", ukuran: "40x40x60 cm", merk: "Lokal", lokasi: "Eksterior", satuan: "Unit", hargaAwal: 450000 },
  { kodeItem: "SIP-051", kategori: "Pekerjaan Pasangan", namaItem: "Pasangan kanstin beton 15x20x40 cm area parkir finishing cat hitam kuning", ukuran: "15x20x40 cm", merk: "Lokal", lokasi: "Area Parkir", satuan: "M1", hargaAwal: 145000, warna: "Hitam Kuning" },
  { kodeItem: "SIP-053", kategori: "Pekerjaan Pasangan", namaItem: "Glassblock / Rooster Sirip", ukuran: "Standar", merk: "Lokal", lokasi: "Dinding", satuan: "Unit", hargaAwal: 65000 },
  { kodeItem: "SIP-054", kategori: "Pekerjaan Besi", namaItem: "WF 200x100x5,5x8 mm include zinchromate", ukuran: "200x100x5,5x8 mm", merk: "SNI", lokasi: "Struktur Besi", satuan: "KG", hargaAwal: 34000, toleransi: "min 195x95x5,2x7,7 mm" },
  { kodeItem: "SIP-055", kategori: "Pekerjaan Besi", namaItem: "WF 150x75x5x7 mm include zinchromate", ukuran: "150x75x5x7 mm", merk: "SNI", lokasi: "Struktur Besi", satuan: "KG", hargaAwal: 34000, toleransi: "min 145x70x4,7x6,7 mm" },
  { kodeItem: "SIP-056", kategori: "Pekerjaan Besi", namaItem: "CNP 125x50x20x2,3 mm include zinchromate", ukuran: "125x50x20x2,3 mm", merk: "SNI", lokasi: "Struktur Besi", satuan: "KG", hargaAwal: 32000, toleransi: "min 120x45x13x2 mm" },
  { kodeItem: "SIP-057", kategori: "Pekerjaan Besi", namaItem: "CNP 100x50x20x2,3 mm include zinchromate", ukuran: "100x50x20x2,3 mm", merk: "SNI", lokasi: "Struktur Besi", satuan: "KG", hargaAwal: 32000, toleransi: "min 95x45x13x2 mm" },
  { kodeItem: "SIP-058", kategori: "Pekerjaan Besi", namaItem: "CNP 75x45x15x1.6 mm include zinchromate", ukuran: "75x45x15x1.6 mm", merk: "SNI", lokasi: "Struktur Besi", satuan: "KG", hargaAwal: 31000, toleransi: "min 70x40x5x1,3 mm" },
  { kodeItem: "SIP-059", kategori: "Pekerjaan Besi", namaItem: "Hollow besi hitam 40x40x1.2 mm include zinchromate", ukuran: "40x40x1.2 mm", merk: "SNI", lokasi: "Struktur Besi", satuan: "M1", hargaAwal: 95000, toleransi: "min 35x35x1,08 mm" },
];

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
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

    console.log("=== LAPORAN IMPORT 50 ITEM TAHUNAN (MASTER ITEM & MASTER HARGA) ===");
    console.log(`Mode             : ${dryRun ? "DRY-RUN (Tanpa Tulis DB)" : "APPLY (Simpan DB)"}`);
    console.log(`Divisi Target    : ${divisiBld.kodeDivisi} (${divisiBld.namaDivisi})`);
    console.log(`Cabang Target    : ${targetCabangs.map((c) => `${c.kodeCabang} (${c.namaCabang})`).join(", ")}`);
    console.log(`Jumlah Item CSV  : ${ITEMS_TAHUNAN.length}`);
    console.log(`Item SIP Lama    : ${oldSipCount} (akan diganti)`);
    console.log(`Target Harga     : ${ITEMS_TAHUNAN.length * targetCabangs.length} baris MasterHargaCabang (berlakuSejak 2025-11-01, margin 15%)`);

    if (dryRun) {
      return;
    }

    await prisma.$transaction(async (tx) => {
      // 1. Hapus data dummy SIP-* lama (PengajuanHarga.masterItemId menggunakan onDelete: SetNull)
      await tx.masterItem.deleteMany({
        where: { kodeItem: { startsWith: "SIP-" } },
      });

      // 2. Buat 50 MasterItem baru (kodeVarian = "A", kodeMaster = "SIP-XXX-A")
      const createdItems = await Promise.all(
        ITEMS_TAHUNAN.map((item) => {
          const kodeVarian = "A";
          const kodeMaster = `${item.kodeItem}-${kodeVarian}`;
          const spec = {
            kategori: item.kategori,
            jenisCor: item.jenisCor ?? "Standar",
            namaItem: item.namaItem,
            ukuran: item.ukuran,
            merk: item.merk,
            tipe: item.tipe ?? "Standar",
            warna: item.warna ?? "Standar",
            permukaan: item.permukaan ?? "Standar",
            tebal: item.tebal ?? "Standar",
            toleransi: item.toleransi ?? "Standar SNI",
            lokasi: item.lokasi,
            satuan: item.satuan,
          };

          return tx.masterItem.create({
            data: {
              divisiId: divisiBld.id,
              kodeItem: item.kodeItem,
              kodeVarian,
              kodeMaster,
              ...spec,
              deskripsiOtomatis: buatDeskripsiOtomatis(spec),
            },
            select: { id: true, kodeItem: true, kodeMaster: true },
          });
        })
      );

      const hargaMap = new Map(ITEMS_TAHUNAN.map((i) => [i.kodeItem, i.hargaAwal]));

      // 3. Aktifkan MasterHargaCabang untuk 3 cabang produksi (BDG, BLR, CKK) saja
      const hargaData = createdItems.flatMap((m) =>
        targetCabangs.map((c) => ({
          masterItemId: m.id,
          cabangId: c.id,
          divisiId: divisiBld.id,
          hargaFinalInduk: hargaMap.get(m.kodeItem)!,
          marginTotalPersen: MARGIN_PERSEN,
          statusHarga: "AKTIF" as const,
          berlakuSejak: BERLAKU_SEJAK,
        }))
      );

      await tx.masterHargaCabang.createMany({
        data: hargaData,
      });
    }, { timeout: 60000 });

    const [totalSipItem, totalHargaSip, perCabang, ujiHargaCount] = await Promise.all([
      prisma.masterItem.count({ where: { kodeItem: { startsWith: "SIP-" } } }),
      prisma.masterHargaCabang.count({
        where: { masterItem: { kodeItem: { startsWith: "SIP-" } } },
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
    console.log(`MasterItem SIP-*       : ${totalSipItem}`);
    console.log(`MasterHargaCabang SIP-*: ${totalHargaSip}`);
    for (const row of perCabang) {
      console.log(`  - ${cabangNameById.get(row.cabangId) ?? row.cabangId}: ${row._count._all}`);
    }
    console.log(`Baris di cabang UJI-*  : ${ujiHargaCount}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Gagal menjalankan import item tahunan:", err);
  process.exit(1);
});
