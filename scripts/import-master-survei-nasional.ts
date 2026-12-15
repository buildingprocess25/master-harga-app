/**
 * Script Idempoten Importer Master Survei Material Nasional (855 Item ke MasterKoefisien)
 * ---------------------------------------------------------------------------
 * Format CSV Sumber:
 *   NO,KODING,KATEGORI,SUB KATEGORI,ITEM MATERIAL,MEREK,SPESIFIKASI,SATUAN PEMBELIAN,WILAYAH
 *
 * Contoh Penggunaan:
 *   pnpm exec tsx scripts/import-master-survei-nasional.ts --file "C:\Users\UDevran\Downloads\MASTER  SURVEY MATERIAL NASIONAL - FINAL.csv" --dry-run
 *   pnpm exec tsx scripts/import-master-survei-nasional.ts --file "C:\Users\UDevran\Downloads\MASTER  SURVEY MATERIAL NASIONAL - FINAL.csv"
 */

import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { rakitNamaKomponenMaterial } from "../src/lib/koefisien-util";

interface CliArgs {
  filePath: string;
  dryRun: boolean;
  envFile: string;
  keepOld: boolean;
}

interface ParsedRow {
  nomorBaris: number;
  id: string;
  koding: string;
  kategoriKomponen: "MATERIAL" | "ALAT";
  kategoriMaterial: string | null;
  subKategori: string | null;
  itemMaterial: string;
  merek: string | null;
  spesifikasi: string | null;
  cakupanWilayah: string;
  namaKomponen: string;
  satuan: string;
}

function parseArgs(argv: string[]): CliArgs {
  let filePath = "";
  let dryRun = false;
  let envFile = ".env";
  let keepOld = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--keep-old") {
      keepOld = true;
    } else if (arg === "--file" && argv[i + 1]) {
      filePath = argv[++i];
    } else if (arg === "--env" && argv[i + 1]) {
      envFile = argv[++i];
    }
  }

  if (!filePath) {
    throw new Error(
      'Parameter --file wajib diisi. Contoh: --file "C:\\path\\to\\MASTER SURVEY MATERIAL NASIONAL - FINAL.csv"'
    );
  }

  return { filePath, dryRun, envFile, keepOld };
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function cleanSpace(val: string): string {
  return val.replace(/\s+/g, " ").trim();
}

function parseMasterSurveiCsv(rawText: string) {
  const cleanText = rawText.replace(/^\uFEFF/, "");
  const lines = cleanText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error("File CSV kosong atau tidak memiliki baris data.");
  }

  const header = parseCsvLine(lines[0]).map((h) => h.toUpperCase());
  const idxKoding = header.indexOf("KODING");
  const idxKategori = header.indexOf("KATEGORI");
  const idxSubKategori = header.indexOf("SUB KATEGORI");
  const idxItem = header.indexOf("ITEM MATERIAL");
  const idxMerek = header.indexOf("MEREK");
  const idxSpek = header.indexOf("SPESIFIKASI");
  const idxSatuan = header.indexOf("SATUAN PEMBELIAN");
  const idxWilayah = header.indexOf("WILAYAH");

  if (idxKoding < 0 || idxKategori < 0 || idxItem < 0 || idxSatuan < 0) {
    throw new Error(
      "Header CSV tidak lengkap (wajib ada KODING, KATEGORI, ITEM MATERIAL, SATUAN PEMBELIAN)."
    );
  }

  const validRows: ParsedRow[] = [];
  const errors: Array<{ nomorBaris: number; pesan: string }> = [];
  const seenIds = new Set<string>();

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const nomorBaris = i + 1;

    const koding = cleanSpace(cols[idxKoding] ?? "").toUpperCase();
    const kategoriRaw = cleanSpace(cols[idxKategori] ?? "").toUpperCase();
    const subKategoriRaw = idxSubKategori >= 0 ? cleanSpace(cols[idxSubKategori] ?? "").toUpperCase() : "";
    const itemMaterial = cleanSpace(cols[idxItem] ?? "");
    const merekRaw = idxMerek >= 0 ? cleanSpace(cols[idxMerek] ?? "") : "";
    const spekRaw = idxSpek >= 0 ? cleanSpace(cols[idxSpek] ?? "") : "";
    const satuanRaw = cleanSpace(cols[idxSatuan] ?? "").toUpperCase();
    const wilayahRaw = idxWilayah >= 0 ? cleanSpace(cols[idxWilayah] ?? "").toUpperCase() : "";

    const merek = merekRaw && merekRaw !== "-" ? merekRaw : null;
    const spesifikasi = spekRaw && spekRaw !== "-" ? spekRaw : null;
    const kategoriMaterial = kategoriRaw && kategoriRaw !== "-" ? kategoriRaw : null;
    const subKategori = subKategoriRaw && subKategoriRaw !== "-" ? subKategoriRaw : null;
    const cakupanWilayah = wilayahRaw && wilayahRaw !== "-" ? wilayahRaw : "UMUM";

    if (!koding || !itemMaterial) {
      errors.push({
        nomorBaris,
        pesan: "Kolom KODING atau ITEM MATERIAL kosong.",
      });
      continue;
    }

    const id = `ms-${koding.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
    if (seenIds.has(id)) {
      errors.push({
        nomorBaris,
        pesan: `Duplikat KODING/ID "${koding}" (${id}).`,
      });
      continue;
    }
    seenIds.add(id);

    const kategoriKomponen: "MATERIAL" | "ALAT" =
      kategoriRaw === "ALAT BANTU" || kategoriRaw === "ALAT SANITARY"
        ? "ALAT"
        : "MATERIAL";

    const namaKomponen = rakitNamaKomponenMaterial({
      itemMaterial,
      merek,
      spesifikasi,
    });

    const satuan = (satuanRaw || "UNIT").slice(0, 20);

    validRows.push({
      nomorBaris,
      id,
      koding,
      kategoriKomponen,
      kategoriMaterial,
      subKategori,
      itemMaterial,
      merek,
      spesifikasi,
      cakupanWilayah,
      namaKomponen,
      satuan,
    });
  }

  return { validRows, errors, totalBaris: lines.length - 1 };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const envPath = path.resolve(process.cwd(), args.envFile);
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath, override: true });
  } else {
    dotenv.config();
  }

  const dbUrl = (process.env.DATABASE_URL || "").trim();
  if (!dbUrl) {
    throw new Error(`DATABASE_URL kosong. Periksa file ${envPath}.`);
  }

  const resolvedFile = path.resolve(process.cwd(), args.filePath);
  if (!fs.existsSync(resolvedFile)) {
    throw new Error(`File CSV tidak ditemukan: ${resolvedFile}`);
  }

  const rawText = fs.readFileSync(resolvedFile, "utf8");
  const { validRows, errors, totalBaris } = parseMasterSurveiCsv(rawText);

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: dbUrl }),
  });

  try {
    const divisiBld = await prisma.divisi.findUnique({
      where: { kodeDivisi: "DIV-BLD" },
      select: { id: true, kodeDivisi: true, namaDivisi: true },
    });
    if (!divisiBld) {
      throw new Error('Divisi dengan kodeDivisi "DIV-BLD" tidak ditemukan di database.');
    }

    const materialCount = validRows.filter((r) => r.kategoriKomponen === "MATERIAL").length;
    const alatCount = validRows.filter((r) => r.kategoriKomponen === "ALAT").length;

    const existingRows = await prisma.masterKoefisien.findMany({
      select: { id: true, kategoriKomponen: true, isActive: true },
    });
    const existingIds = new Set(existingRows.map((e) => e.id));
    const importedIds = new Set(validRows.map((r) => r.id));

    const willCreate = validRows.filter((r) => !existingIds.has(r.id)).length;
    const willUpdate = validRows.length - willCreate;
    const willDeactivate = args.keepOld
      ? 0
      : existingRows.filter(
          (e) =>
            (e.kategoriKomponen === "MATERIAL" || e.kategoriKomponen === "ALAT") &&
            e.isActive &&
            !importedIds.has(e.id)
        ).length;

    if (!args.dryRun && errors.length === 0) {
      const CHUNK_SIZE = 100;
      for (let start = 0; start < validRows.length; start += CHUNK_SIZE) {
        const chunk = validRows.slice(start, start + CHUNK_SIZE);
        await prisma.$transaction(
          chunk.map((row) =>
            prisma.masterKoefisien.upsert({
              where: { id: row.id },
              create: {
                id: row.id,
                divisiId: divisiBld.id,
                kategoriKomponen: row.kategoriKomponen,
                koding: row.koding,
                kategoriMaterial: row.kategoriMaterial,
                subKategori: row.subKategori,
                itemMaterial: row.itemMaterial,
                merek: row.merek,
                spesifikasi: row.spesifikasi,
                cakupanWilayah: row.cakupanWilayah,
                namaKomponen: row.namaKomponen,
                satuan: row.satuan,
                nilaiKoefisienDefault: 1,
                hargaAcuanDefault: null,
                wajibSurveiToko: true,
                isActive: true,
              },
              update: {
                divisiId: divisiBld.id,
                kategoriKomponen: row.kategoriKomponen,
                koding: row.koding,
                kategoriMaterial: row.kategoriMaterial,
                subKategori: row.subKategori,
                itemMaterial: row.itemMaterial,
                merek: row.merek,
                spesifikasi: row.spesifikasi,
                cakupanWilayah: row.cakupanWilayah,
                namaKomponen: row.namaKomponen,
                satuan: row.satuan,
                wajibSurveiToko: true,
                isActive: true,
              },
            })
          )
        );
      }

      if (!args.keepOld) {
        await prisma.masterKoefisien.updateMany({
          where: {
            kategoriKomponen: { in: ["MATERIAL", "ALAT"] },
            isActive: true,
            id: { notIn: validRows.map((r) => r.id) },
          },
          data: { isActive: false },
        });
      }
    }

    const activeStats = await prisma.masterKoefisien.groupBy({
      by: ["kategoriKomponen", "isActive"],
      _count: { _all: true },
    });

    console.log("=== LAPORAN IMPORT MASTER SURVEI NASIONAL ===");
    console.log(`Mode             : ${args.dryRun ? "DRY-RUN (Tanpa Tulis DB)" : "APPLY (Simpan DB)"}`);
    console.log(`File             : ${resolvedFile}`);
    console.log(`Target Divisi    : ${divisiBld.kodeDivisi} (${divisiBld.namaDivisi})`);
    console.log(`Total Baris CSV  : ${totalBaris}`);
    console.log(`Baris Valid      : ${validRows.length} (MATERIAL: ${materialCount}, ALAT: ${alatCount})`);
    console.log(`Baris Error      : ${errors.length}`);
    console.log(`Akan Dibuat      : ${willCreate}`);
    console.log(`Akan Diperbarui  : ${willUpdate}`);
    console.log(`Dummy Dinonaktif : ${willDeactivate}`);
    console.log(`Status DB Saat Ini:`);
    for (const s of activeStats) {
      console.log(
        `  - ${s.kategoriKomponen} (isActive=${s.isActive}): ${s._count._all}`
      );
    }

    if (errors.length > 0) {
      console.log("\nDaftar Error:");
      for (const err of errors.slice(0, 20)) {
        console.log(`  - Baris ${err.nomorBaris}: ${err.pesan}`);
      }
      process.exitCode = 1;
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Gagal menjalankan import Master Survei Nasional:", err);
  process.exit(1);
});
