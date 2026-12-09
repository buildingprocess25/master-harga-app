/**
 * Script Idempoten Importer Harga Wilayah Tim Control (Phase R5)
 * ---------------------------------------------------------------------------
 * Format CSV Template (UTF-8, pemisah `;` atau `,`):
 *   kode_cabang;nama_wilayah;kode_item;kode_divisi;harga_wilayah;berlaku_sejak;catatan
 *   (Kolom `kode_master` juga diterima sebagai alternatif `kode_item`.)
 *
 * Contoh Penggunaan:
 *   pnpm run import:harga-wilayah -- --file docs/templates/template-import-harga-wilayah-control.csv --dry-run
 *   pnpm run import:harga-wilayah -- --file data-control.csv
 *   pnpm run import:harga-wilayah -- --file docs/templates/template-import-harga-wilayah-control.csv --dry-run --env .env.test
 */

import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import {
  buatKodeWilayahStabil,
  hitungSelisihWilayah,
  parseCsvHargaWilayah,
  type BarisImportHargaWilayah,
} from "../src/lib/import-harga-wilayah";
import { hitungDeltaPerubahanHarga } from "../src/lib/riwayat-harga-util";

const DIVISI_ALIAS: Record<string, string> = {
  BLD: "DIV-BLD",
  MTC: "DIV-MNT",
  MNT: "DIV-MNT",
  ENG: "DIV-ENG",
  DC: "DIV-DC",
};

interface CliArgs {
  filePath: string;
  dryRun: boolean;
  envPath: string;
}

function parseCliArgs(argv: string[]): CliArgs {
  let filePath = "";
  let dryRun = false;
  let envPath = ".env";

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--") continue;
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--file" && argv[i + 1]) {
      filePath = argv[i + 1];
      i += 1;
    } else if (arg.startsWith("--file=")) {
      filePath = arg.slice("--file=".length);
    } else if (arg === "--env" && argv[i + 1]) {
      envPath = argv[i + 1];
      i += 1;
    } else if (arg.startsWith("--env=")) {
      envPath = arg.slice("--env=".length);
    }
  }

  return { filePath, dryRun, envPath };
}

interface ValidatedMutation {
  baris: BarisImportHargaWilayah;
  cabangId: string;
  namaWilayah: string;
  kodeWilayah: string;
  masterHargaCabangId: string;
  hargaFinalWilayah: number;
  selisihRp: number;
  selisihPersen: number;
  berlakuSejakDate: Date;
  existingWilayahId: string | null;
  existingHargaWilayahId: string | null;
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  if (!args.filePath) {
    console.error(
      "Error: argumen --file <path.csv> wajib diisi.\n" +
        "Contoh: pnpm run import:harga-wilayah -- --file docs/templates/template-import-harga-wilayah-control.csv --dry-run"
    );
    process.exit(1);
  }

  const resolvedCsv = path.resolve(process.cwd(), args.filePath);
  if (!fs.existsSync(resolvedCsv)) {
    console.error(`Error: file CSV tidak ditemukan di ${resolvedCsv}`);
    process.exit(1);
  }

  const resolvedEnv = path.resolve(process.cwd(), args.envPath);
  if (fs.existsSync(resolvedEnv)) {
    dotenv.config({ path: resolvedEnv, override: true });
  } else {
    dotenv.config();
  }

  const databaseUrl = (process.env.DATABASE_URL ?? "").trim();
  if (!databaseUrl) {
    console.error("Error: DATABASE_URL tidak tersedia.");
    process.exit(1);
  }

  const csvRaw = fs.readFileSync(resolvedCsv, "utf-8");
  const parsed = parseCsvHargaWilayah(csvRaw);

  const adapter = new PrismaPg({ connectionString: databaseUrl, max: 3 });
  const prisma = new PrismaClient({ adapter });

  try {
    const [cabangRows, divisiRows, itemRows, hargaCabangRows, wilayahRows, hargaWilayahRows] =
      await Promise.all([
        prisma.cabang.findMany({
          select: { id: true, kodeCabang: true, namaCabang: true },
        }),
        prisma.divisi.findMany({
          where: { isActive: true },
          select: { id: true, kodeDivisi: true, namaDivisi: true },
        }),
        prisma.masterItem.findMany({
          select: { id: true, kodeItem: true, kodeMaster: true, namaItem: true },
        }),
        prisma.masterHargaCabang.findMany({
          where: { statusHarga: "AKTIF" },
          select: {
            id: true,
            masterItemId: true,
            cabangId: true,
            divisiId: true,
            hargaFinalInduk: true,
          },
        }),
        prisma.wilayahCabang.findMany({
          select: { id: true, cabangId: true, kodeWilayah: true, namaWilayah: true },
        }),
        prisma.masterHargaWilayah.findMany({
          select: { id: true, masterHargaCabangId: true, wilayahCabangId: true },
        }),
      ]);

    const cabangByKode = new Map(
      cabangRows.map((c) => [c.kodeCabang.toUpperCase(), c])
    );
    const divisiByKode = new Map(
      divisiRows.map((d) => [d.kodeDivisi.toUpperCase(), d])
    );
    const itemByKodeItem = new Map(
      itemRows.map((m) => [m.kodeItem.toUpperCase(), m])
    );
    const itemByKodeMaster = new Map(
      itemRows.map((m) => [m.kodeMaster.toUpperCase(), m])
    );
    const indukByKey = new Map(
      hargaCabangRows.map((h) => [
        `${h.masterItemId}::${h.cabangId}::${h.divisiId}`,
        h,
      ])
    );
    const wilayahByNamaKey = new Map(
      wilayahRows.map((w) => [
        `${w.cabangId}::${w.namaWilayah.trim().toLowerCase()}`,
        w,
      ])
    );
    const wilayahByKode = new Map(
      wilayahRows.map((w) => [w.kodeWilayah.toUpperCase(), w])
    );
    const hargaWilayahByKey = new Map(
      hargaWilayahRows.map((hw) => [
        `${hw.masterHargaCabangId}::${hw.wilayahCabangId}`,
        hw,
      ])
    );

    const rowErrors = [...parsed.errors];
    const mutations: ValidatedMutation[] = [];

    for (const baris of parsed.validRows) {
      const cabang = cabangByKode.get(baris.kodeCabang);
      if (!cabang) {
        rowErrors.push({
          nomorBaris: baris.nomorBaris,
          pesan: `Cabang "${baris.kodeCabang}" tidak ditemukan.`,
        });
        continue;
      }

      const resolvedDivKode =
        DIVISI_ALIAS[baris.kodeDivisi] ?? baris.kodeDivisi;
      const divisi = divisiByKode.get(resolvedDivKode);
      if (!divisi) {
        rowErrors.push({
          nomorBaris: baris.nomorBaris,
          pesan: `Divisi "${baris.kodeDivisi}" tidak ditemukan.`,
        });
        continue;
      }

      const masterItem =
        (baris.kodeMaster ? itemByKodeMaster.get(baris.kodeMaster) : undefined) ??
        (baris.kodeItem ? itemByKodeItem.get(baris.kodeItem) : undefined);
      if (!masterItem) {
        rowErrors.push({
          nomorBaris: baris.nomorBaris,
          pesan: `Item "${baris.kodeMaster || baris.kodeItem}" tidak ditemukan di MasterItem.`,
        });
        continue;
      }

      const induk = indukByKey.get(
        `${masterItem.id}::${cabang.id}::${divisi.id}`
      );
      if (!induk) {
        rowErrors.push({
          nomorBaris: baris.nomorBaris,
          pesan: `Harga Induk Cabang aktif belum tersedia untuk ${masterItem.kodeItem} di ${cabang.kodeCabang} (${divisi.kodeDivisi}).`,
        });
        continue;
      }

      const hargaInduk = induk.hargaFinalInduk.toNumber();
      const { selisihRp, selisihPersen } = hitungSelisihWilayah(
        baris.hargaWilayah,
        hargaInduk
      );
      const kodeWilayah = buatKodeWilayahStabil(
        cabang.kodeCabang,
        baris.namaWilayah
      );
      const existingWilayah =
        wilayahByNamaKey.get(
          `${cabang.id}::${baris.namaWilayah.trim().toLowerCase()}`
        ) ??
        wilayahByKode.get(kodeWilayah.toUpperCase()) ??
        null;

      const existingHargaWilayah = existingWilayah
        ? hargaWilayahByKey.get(`${induk.id}::${existingWilayah.id}`) ?? null
        : null;

      mutations.push({
        baris,
        cabangId: cabang.id,
        namaWilayah: baris.namaWilayah.trim(),
        kodeWilayah,
        masterHargaCabangId: induk.id,
        hargaFinalWilayah: baris.hargaWilayah,
        selisihRp,
        selisihPersen,
        berlakuSejakDate: new Date(`${baris.berlakuSejak}T00:00:00.000Z`),
        existingWilayahId: existingWilayah?.id ?? null,
        existingHargaWilayahId: existingHargaWilayah?.id ?? null,
      });
    }

    let createdWilayah = 0;
    let createdHarga = 0;
    let updatedHarga = 0;

    if (args.dryRun) {
      const seenNewWilayah = new Set<string>();
      const seenHargaKey = new Set<string>();
      for (const m of mutations) {
        if (!m.existingWilayahId) {
          const wk = `${m.cabangId}::${m.kodeWilayah}`;
          if (!seenNewWilayah.has(wk)) {
            seenNewWilayah.add(wk);
            createdWilayah += 1;
          }
        }
        const hk = `${m.masterHargaCabangId}::${m.existingWilayahId ?? m.kodeWilayah}`;
        if (!m.existingHargaWilayahId && !seenHargaKey.has(hk)) {
          seenHargaKey.add(hk);
          createdHarga += 1;
        } else {
          updatedHarga += 1;
        }
      }
    } else if (mutations.length > 0) {
      await prisma.$transaction(async (tx) => {
        const localWilayahCache = new Map<string, string>();
        for (const m of mutations) {
          const cacheKey = `${m.cabangId}::${m.kodeWilayah}`;
          let wilayahId = m.existingWilayahId ?? localWilayahCache.get(cacheKey);

          if (!wilayahId) {
            const wilayah = await tx.wilayahCabang.upsert({
              where: { kodeWilayah: m.kodeWilayah },
              create: {
                cabangId: m.cabangId,
                kodeWilayah: m.kodeWilayah,
                namaWilayah: m.namaWilayah,
                keteranganLokasi: m.baris.catatan || null,
                isActive: true,
              },
              update: {
                namaWilayah: m.namaWilayah,
                ...(m.baris.catatan ? { keteranganLokasi: m.baris.catatan } : {}),
                isActive: true,
              },
            });
            wilayahId = wilayah.id;
            localWilayahCache.set(cacheKey, wilayahId);
            createdWilayah += 1;
          }

          const existingHw = await tx.masterHargaWilayah.findUnique({
            where: {
              masterHargaCabangId_wilayahCabangId: {
                masterHargaCabangId: m.masterHargaCabangId,
                wilayahCabangId: wilayahId,
              },
            },
            select: { id: true, hargaFinalWilayah: true },
          });

          const hw = await tx.masterHargaWilayah.upsert({
            where: {
              masterHargaCabangId_wilayahCabangId: {
                masterHargaCabangId: m.masterHargaCabangId,
                wilayahCabangId: wilayahId,
              },
            },
            create: {
              masterHargaCabangId: m.masterHargaCabangId,
              wilayahCabangId: wilayahId,
              hargaFinalWilayah: m.hargaFinalWilayah,
              selisihDariIndukRp: m.selisihRp,
              selisihDariIndukPersen: m.selisihPersen,
              statusHarga: "AKTIF",
              berlakuSejak: m.berlakuSejakDate,
            },
            update: {
              hargaFinalWilayah: m.hargaFinalWilayah,
              selisihDariIndukRp: m.selisihRp,
              selisihDariIndukPersen: m.selisihPersen,
              statusHarga: "AKTIF",
              berlakuSejak: m.berlakuSejakDate,
            },
          });

          const delta = hitungDeltaPerubahanHarga(
            existingHw ? existingHw.hargaFinalWilayah.toNumber() : null,
            m.hargaFinalWilayah
          );
          if (delta.berubah) {
            await tx.riwayatPerubahanHarga.create({
              data: {
                entitas: "HARGA_WILAYAH",
                masterHargaWilayahId: hw.id,
                hargaSebelum: delta.hargaSebelum,
                hargaSesudah: delta.hargaSesudah,
                selisihNominal: delta.selisihNominal,
                selisihPersen: delta.selisihPersen,
                sumberPerubahan: "IMPORT_CONTROL",
                catatan: m.baris.catatan || "Import harga wilayah dari Control",
              },
            });
          }

          if (existingHw) {
            updatedHarga += 1;
          } else {
            createdHarga += 1;
          }
        }
      });
    }

    console.log("=== LAPORAN IMPORT HARGA WILAYAH ===");
    console.log(`Mode          : ${args.dryRun ? "DRY-RUN (Tanpa Tulis DB)" : "APPLY (Simpan DB)"}`);
    console.log(`File          : ${args.filePath}`);
    console.log(`Delimiter     : "${parsed.delimiter}"`);
    console.log(`Baris Valid   : ${mutations.length}`);
    console.log(`Baris Error   : ${rowErrors.length}`);
    console.log(`Wilayah Baru  : ${createdWilayah}`);
    console.log(`Created Harga : ${createdHarga}`);
    console.log(`Updated Harga : ${updatedHarga}`);

    if (rowErrors.length > 0) {
      console.log("\nDaftar Error / Dilewati:");
      for (const err of rowErrors) {
        console.log(`  - Baris ${err.nomorBaris}: ${err.pesan}`);
      }
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Gagal menjalankan importer harga wilayah:", err);
  process.exit(1);
});
