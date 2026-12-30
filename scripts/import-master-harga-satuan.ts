/**
 * Script Idempoten Importer Master Harga Satuan (.xlsx -> Jalur Survei Tahunan)
 * ---------------------------------------------------------------------------
 * Membaca file "HARGA SATUAN.xlsx" (sheet pertama "Salinan dari Sheet8"),
 * menyaring item yang sudah siap (nama, satuan, >=1 KOEFISIEN FINAL > 0, dan
 * >=1 divisi memiliki harga), menyinkronkan komponen ke MasterKoefisien
 * eksisting (TIDAK membuat MasterKoefisien baru), lalu meng-inject:
 *   - MasterItem (kodeVarian "A", kodeMaster "SIP-XXX-A-<Kategori>")
 *   - PengajuanHarga baseline (status "RELEASED", cakupanHarga "INDUK_CABANG")
 *   - RincianAhspPengajuan (per cabang memakai MasterHargaKoefisienCabang,
 *     fallback harga kolom Excel jika kosong di DB)
 *   - MasterHargaCabang (aktif di 46 cabang nasional, kecualikan UJI-*,
 *     berlakuSejak = 2025-11-01 agar langsung muncul di Survei Tahunan
 *     dengan harga survei cabang eksisting siap diajukan ke approval)
 *
 * Contoh Penggunaan:
 *   pnpm exec tsx scripts/import-master-harga-satuan.ts --reset --dry-run
 *   pnpm exec tsx scripts/import-master-harga-satuan.ts --reset
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const DEFAULT_XLSX_PATH = "C:\\Users\\UDevran\\Downloads\\HARGA SATUAN.xlsx";
const BERLAKU_SEJAK = new Date("2025-11-01T00:00:00.000Z");

const MARGIN_BY_KATEGORI: Record<"UPAH" | "MATERIAL" | "ALAT", number> = {
  UPAH: 5,
  MATERIAL: 8,
  ALAT: 15,
};

interface CliArgs {
  filePath: string;
  reset: boolean;
  dryRun: boolean;
  envFile: string;
}

interface ParsedComp {
  kategori: "UPAH" | "MATERIAL" | "ALAT";
  namaExcel: string;
  koefisienFinal: number;
  hargaExcel: number | null;
}

interface ParsedItemBlock {
  rowNum: number;
  kodeItem: string;
  jenisPekerjaan: string;
  namaItem: string;
  satuan: string;
  activeDivisiCodes: Array<"DIV-BLD" | "DIV-MNT" | "DIV-ENG">;
  comps: ParsedComp[];
}

interface DbKoefRow {
  id: string;
  koding: string | null;
  kategoriKomponen: string;
  namaKomponen: string;
  itemMaterial: string | null;
  satuan: string;
  hargaAcuanDefault: number | null;
  hargaByCabang: Map<string, number>;
}

const EXPLICIT_ALIAS_ID_MAP: Record<string, string> = {
  // Material aliases
  "ENGSEL EX LOKAL": "ms-la155",
  "ENGSEL": "ms-la155",
  "BENSIN": "ms-la251",
  "SEWA STAMPER": "ms-al367",
  "SEWA MOLEN": "ms-al368",
  "KASO 5/7 ALBASIA ATAU SENGON": "ms-la262",
  "KASO 4/6 ALBASIA ATAU SENGON": "ms-ba63",
  "KASO 5/10": "ms-ba64",
  "BATU KALI": "ms-ag4",
  "BATU BELAH": "ms-ag4",
  "BATU PECAH 10 : 15 / BATU BELAH (BATU KARANG)": "ms-ag4",
  "SEMEN EX. TIGA RODA (50 KG)": "ms-ag286",
  "PASIR PASANG": "ms-ag8",
  "PASIR BETON": "ms-ag7",
  "PASIR URUG": "ms-ag9",
  "TANAH SIRTU": "ms-ag13",
  "TANAH URUG": "ms-ag15",
  "TANAH PADAS": "ms-ag285",
  "TANAH PADAS / KAPUR": "ms-ag285",
  "BATU KERIKIL / SPLIT 2/3 EX. LOKAL": "ms-ag14",
  "KAWAT BETON/ BENDRAT EX. SNI": "ms-ba89",
  "BESI BETON EX. SNI (Ø 12 (0.892 KG/M1))": "ms-ba315",
  "TRIPLEK EX. LOKAL (4 MM)": "ms-ba127",
  "MULTIPLEK EX. LOKAL (9 MM)": "ms-ba125",
  "PAKU EX. SNI (4 S/D 7 CM)": "ms-ba111",
  "PAKU EX. SNI (1 S/D 3 CM)": "ms-ba106",
  "PAKU EX. SNI (8 S/D 12 CM)": "ms-ba112",
  "PAKU PAYUNG / PAKU SENG EX. SNI ()": "ms-ba113",
  "ATAP SENG GELOMBANG KECIL EX. SNI (80X180)": "ms-la220",
  // Upah aliases
  "MANDOR": "cmy71oztj0000bk3tviyxbc4c",
  "TUKANG KAYU": "cmwd0r1o7000bzk3tkcf2rhsv",
  "TUKANG BATU": "cmy71ozvd0001bk3tzs72n9pq",
  "TUKANG BESI": "cmwd0bhsh0003zk3tdywgqfi5",
  "TUKANG CAT": "cmxok49ks0005fo3trpinztwx",
  "TUKANG GALI": "cmwczlmda0001zk3tmk14vpxc",
  "PEKERJA": "cmwd0r8h6000dzk3t7hbuxq8d",
  "KEPALA TUKANG": "koef-uph-02",
};

function parseArgs(argv: string[]): CliArgs {
  let filePath = DEFAULT_XLSX_PATH;
  let reset = false;
  let dryRun = false;
  let envFile = ".env";

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") dryRun = true;
    else if (arg === "--reset") reset = true;
    else if (arg === "--file" && argv[i + 1]) filePath = argv[++i];
    else if (arg === "--env" && argv[i + 1]) envFile = argv[++i];
  }

  return { filePath, reset, dryRun, envFile };
}

function cleanSpace(val: string): string {
  return val.replace(/\s+/g, " ").trim();
}

function bersihkanNamaItem(raw: string): string {
  return cleanSpace(raw.replace(/\s*\([^)]*lampirkan[^)]*\)/gi, ""));
}

function normKey(val: string): string {
  return cleanSpace(val)
    .toUpperCase()
    .replace(/\bEX\.?\s*/g, "")
    .replace(/[()[\]{}.,;:'"]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parsePositiveNum(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/Rp/gi, "").replace(/,/g, "").replace(/%/g, "").trim();
  if (!cleaned || cleaned === "-" || cleaned.startsWith("#")) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? n : null;
}

// ---------------------------------------------------------------------------
// Pure-Node ZIP/XLSX reader (zero external dependencies)
// ---------------------------------------------------------------------------
function decodeXmlEntities(str: string): string {
  return str
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

interface ZipEntry {
  method: number;
  compressedSize: number;
  localHeaderOffset: number;
}

function readZipEntries(buf: Buffer): Map<string, ZipEntry> {
  const minOffset = Math.max(0, buf.length - 65557);
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= minOffset; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error("Signature EOCD ZIP tidak ditemukan di file .xlsx.");

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  let cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const entries = new Map<string, ZipEntry>();

  for (let i = 0; i < totalEntries; i++) {
    if (buf.readUInt32LE(cdOffset) !== 0x02014b50) throw new Error("Central Directory ZIP rusak.");
    const method = buf.readUInt16LE(cdOffset + 10);
    const compressedSize = buf.readUInt32LE(cdOffset + 20);
    const fileNameLen = buf.readUInt16LE(cdOffset + 28);
    const extraLen = buf.readUInt16LE(cdOffset + 30);
    const commentLen = buf.readUInt16LE(cdOffset + 32);
    const localHeaderOffset = buf.readUInt32LE(cdOffset + 42);
    const name = buf.subarray(cdOffset + 46, cdOffset + 46 + fileNameLen).toString("utf8");
    entries.set(name, { method, compressedSize, localHeaderOffset });
    cdOffset += 46 + fileNameLen + extraLen + commentLen;
  }
  return entries;
}

function extractZipFile(buf: Buffer, entries: Map<string, ZipEntry>, name: string): string | null {
  const entry = entries.get(name);
  if (!entry) return null;
  const lh = entry.localHeaderOffset;
  if (buf.readUInt32LE(lh) !== 0x04034b50) throw new Error(`Header lokal ZIP rusak untuk "${name}".`);
  const fileNameLen = buf.readUInt16LE(lh + 26);
  const extraLen = buf.readUInt16LE(lh + 28);
  const dataStart = lh + 30 + fileNameLen + extraLen;
  const compressed = buf.subarray(dataStart, dataStart + entry.compressedSize);
  if (entry.method === 0) return compressed.toString("utf8");
  if (entry.method === 8) return zlib.inflateRawSync(compressed).toString("utf8");
  throw new Error(`Metode kompresi ZIP tidak didukung (${entry.method}).`);
}

function extractAttr(tag: string, attrName: string): string | null {
  const re = new RegExp(`\\b${attrName}="([^"]*)"`);
  const m = re.exec(tag);
  return m ? decodeXmlEntities(m[1]) : null;
}

function extractTextFromXml(xml: string): string {
  const parts: string[] = [];
  const tRe = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
  let m: RegExpExecArray | null;
  while ((m = tRe.exec(xml)) !== null) parts.push(decodeXmlEntities(m[1]));
  return parts.join("");
}

function readFirstSheetRows(xlsxPath: string): Array<{ rowNum: number; cells: Record<string, string> }> {
  const buf = fs.readFileSync(xlsxPath);
  const entries = readZipEntries(buf);

  const sharedStrings: string[] = [];
  const ssXml = extractZipFile(buf, entries, "xl/sharedStrings.xml");
  if (ssXml) {
    const siRe = /<si>([\s\S]*?)<\/si>/g;
    let sim: RegExpExecArray | null;
    while ((sim = siRe.exec(ssXml)) !== null) sharedStrings.push(extractTextFromXml(sim[1]));
  }

  const sheetXml = extractZipFile(buf, entries, "xl/worksheets/sheet1.xml");
  if (!sheetXml) throw new Error("xl/worksheets/sheet1.xml tidak ditemukan.");

  const rows: Array<{ rowNum: number; cells: Record<string, string> }> = [];
  const rowRe = /<row\s+([^>]*?)>([\s\S]*?)<\/row>/g;
  let rowMatch: RegExpExecArray | null;
  while ((rowMatch = rowRe.exec(sheetXml)) !== null) {
    const rowNum = parseInt(extractAttr(rowMatch[1], "r") ?? "0", 10);
    const rowBody = rowMatch[2];
    const cells: Record<string, string> = {};

    const cellRe = /<c\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cm: RegExpExecArray | null;
    while ((cm = cellRe.exec(rowBody)) !== null) {
      const attrs = cm[1];
      const inner = cm[2] ?? "";
      const ref = extractAttr(attrs, "r") ?? "";
      const rm = /^([A-Z]+)/.exec(ref);
      if (!rm) continue;
      const cellType = extractAttr(attrs, "t");
      if (cellType === "e") continue;

      let val = "";
      if (cellType === "inlineStr") {
        val = extractTextFromXml(inner);
      } else {
        const vm = /<v>([\s\S]*?)<\/v>/.exec(inner);
        if (vm) {
          const rawV = decodeXmlEntities(vm[1]);
          val = cellType === "s" ? sharedStrings[parseInt(rawV, 10)] ?? "" : rawV;
        }
      }
      const cleaned = cleanSpace(val);
      if (cleaned) cells[rm[1]] = cleaned;
    }
    rows.push({ rowNum, cells });
  }
  return rows;
}

interface RawItemBlock {
  rowNum: number;
  kodeItem: string;
  jenisPekerjaan: string;
  namaItem: string;
  satuan: string;
  divs: { "DIV-BLD": boolean; "DIV-MNT": boolean; "DIV-ENG": boolean };
  comps: ParsedComp[];
}

function parseReadyItemBlocks(rows: Array<{ rowNum: number; cells: Record<string, string> }>): ParsedItemBlock[] {
  const codeRe = /^(SIP|ME|MTC|ENG|BLD|DC)[-\s]?\d+/i;
  let currentJenis = "";
  let cur: RawItemBlock | null = null;
  let curKat: "UPAH" | "MATERIAL" | "ALAT" | null = null;
  const allBlocks: RawItemBlock[] = [];

  for (const { rowNum, cells } of rows) {
    const a = cells.A ?? "";
    const b = cells.B ?? "";
    const c = cells.C ?? "";
    const d = cells.D ?? "";

    if (d.toUpperCase() === "SATUAN" && c && !codeRe.test(b)) {
      currentJenis = cleanSpace(c).toUpperCase();
      continue;
    }

    if (codeRe.test(b)) {
      if (cur) allBlocks.push(cur);
      cur = {
        rowNum,
        kodeItem: cleanSpace(b).toUpperCase(),
        jenisPekerjaan: currentJenis || "PEKERJAAN SIPIL",
        namaItem: bersihkanNamaItem(c),
        satuan: cleanSpace(d).toUpperCase(),
        divs: { "DIV-BLD": false, "DIV-MNT": false, "DIV-ENG": false },
        comps: [],
      };
      curKat = null;
      continue;
    }

    if (!cur) continue;

    if (a.toUpperCase() === "TOTAL") {
      allBlocks.push(cur);
      cur = null;
      curKat = null;
      continue;
    }

    if (parsePositiveNum(cells.AD)) cur.divs["DIV-BLD"] = true;
    if (parsePositiveNum(cells.AE)) cur.divs["DIV-MNT"] = true;
    if (parsePositiveNum(cells.AF)) cur.divs["DIV-ENG"] = true;

    const sKat = (cells.S ?? "").toUpperCase();
    if (sKat.includes("TENAGA")) curKat = "UPAH";
    else if (sKat.includes("BAHAN")) curKat = "MATERIAL";
    else if (sKat.includes("PERALATAN") || sKat.includes("ALAT")) curKat = "ALAT";

    const komp = cleanSpace(cells.U ?? "");
    const kf = parsePositiveNum(cells.Y);
    if (komp && curKat && kf !== null) {
      cur.comps.push({
        kategori: curKat,
        namaExcel: komp,
        koefisienFinal: kf,
        hargaExcel: parsePositiveNum(cells.Z),
      });
    }
  }
  if (cur) allBlocks.push(cur);

  const ready: ParsedItemBlock[] = [];
  for (const blk of allBlocks) {
    if (!blk) continue;
    const activeDivisiCodes: Array<"DIV-BLD" | "DIV-MNT" | "DIV-ENG"> = [];
    if (blk.divs["DIV-BLD"]) activeDivisiCodes.push("DIV-BLD");
    if (blk.divs["DIV-MNT"]) activeDivisiCodes.push("DIV-MNT");
    if (blk.divs["DIV-ENG"]) activeDivisiCodes.push("DIV-ENG");

    if (!blk.namaItem || !blk.satuan || blk.comps.length === 0 || activeDivisiCodes.length === 0) {
      continue;
    }
    ready.push({
      rowNum: blk.rowNum,
      kodeItem: blk.kodeItem,
      jenisPekerjaan: blk.jenisPekerjaan,
      namaItem: blk.namaItem,
      satuan: blk.satuan,
      activeDivisiCodes,
      comps: blk.comps,
    });
  }
  return ready;
}

function matchKoefisien(comp: ParsedComp, koefs: DbKoefRow[], byId: Map<string, DbKoefRow>): DbKoefRow | null {
  const upperRaw = cleanSpace(comp.namaExcel).toUpperCase();
  const aliasId = EXPLICIT_ALIAS_ID_MAP[upperRaw];
  if (aliasId && byId.has(aliasId)) {
    return byId.get(aliasId)!;
  }

  const targetNorm = normKey(comp.namaExcel);
  const candidates =
    comp.kategori === "UPAH"
      ? koefs.filter((k) => k.kategoriKomponen === "UPAH")
      : koefs.filter((k) => k.kategoriKomponen === "MATERIAL" || k.kategoriKomponen === "ALAT");

  // Exact normalized match
  for (const k of candidates) {
    if (normKey(k.namaKomponen) === targetNorm) return k;
    if (k.itemMaterial && normKey(k.itemMaterial) === targetNorm) return k;
  }

  // Token overlap fallback (>= 0.75)
  const targetTokens = new Set(targetNorm.split(" ").filter((t) => t.length >= 2));
  if (targetTokens.size === 0) return null;

  let best: DbKoefRow | null = null;
  let bestScore = 0;
  for (const k of candidates) {
    const kTokens = new Set(normKey(k.namaKomponen).split(" ").filter((t) => t.length >= 2));
    if (kTokens.size === 0) continue;
    let common = 0;
    for (const t of targetTokens) if (kTokens.has(t)) common++;
    const score = common / Math.max(targetTokens.size, 1);
    if (score >= 0.75 && score > bestScore) {
      bestScore = score;
      best = k;
    }
  }
  return best;
}

function buildKodeMaster(kodeItem: string, jenisPekerjaan: string): string {
  const katPascal = jenisPekerjaan
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join("");
  return `${kodeItem}-A-${katPascal}`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const envPath = path.resolve(process.cwd(), args.envFile);
  if (fs.existsSync(envPath)) dotenv.config({ path: envPath, override: true });
  else dotenv.config();

  const dbUrl = (process.env.DATABASE_URL || "").trim();
  if (!dbUrl) throw new Error(`DATABASE_URL kosong. Periksa ${envPath}.`);

  const resolvedFile = path.resolve(process.cwd(), args.filePath);
  if (!fs.existsSync(resolvedFile)) throw new Error(`File tidak ditemukan: ${resolvedFile}`);

  const rows = readFirstSheetRows(resolvedFile);
  const readyItems = parseReadyItemBlocks(rows);

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: dbUrl }),
  });

  try {
    const [cabangList, divisiList, koefRaw, actorUser] = await Promise.all([
      prisma.cabang.findMany({
        where: { isActive: true, NOT: { kodeCabang: { startsWith: "UJI-" } } },
        select: { id: true, kodeCabang: true, namaCabang: true },
        orderBy: { kodeCabang: "asc" },
      }),
      prisma.divisi.findMany({
        where: { kodeDivisi: { in: ["DIV-BLD", "DIV-MNT", "DIV-ENG"] } },
        select: { id: true, kodeDivisi: true, namaDivisi: true },
      }),
      prisma.masterKoefisien.findMany({
        where: { isActive: true },
        select: {
          id: true,
          koding: true,
          kategoriKomponen: true,
          namaKomponen: true,
          itemMaterial: true,
          satuan: true,
          hargaAcuanDefault: true,
          hargaPerCabang: {
            where: { cabang: { isActive: true, NOT: { kodeCabang: { startsWith: "UJI-" } } } },
            select: { cabangId: true, hargaAcuan: true },
          },
        },
      }),
      prisma.user.findFirst({
        where: { role: "SB_SPECIALIST", isActive: true },
        select: { id: true, email: true },
      }),
    ]);

    const fallbackUser =
      actorUser ??
      (await prisma.user.findFirst({
        where: { isActive: true },
        select: { id: true, email: true },
      }));
    if (!fallbackUser) throw new Error("Tidak ada User aktif di database untuk pembuatUserId.");

    const divisiByCode = new Map(divisiList.map((d) => [d.kodeDivisi, d]));
    const koefs: DbKoefRow[] = koefRaw.map((k) => ({
      id: k.id,
      koding: k.koding,
      kategoriKomponen: k.kategoriKomponen,
      namaKomponen: k.namaKomponen,
      itemMaterial: k.itemMaterial,
      satuan: k.satuan,
      hargaAcuanDefault: k.hargaAcuanDefault?.toNumber() ?? null,
      hargaByCabang: new Map(k.hargaPerCabang.map((h) => [h.cabangId, h.hargaAcuan.toNumber()])),
    }));
    const koefById = new Map(koefs.map((k) => [k.id, k]));

    // Match components once per item
    const unmatched: Array<{ kodeItem: string; kategori: string; namaExcel: string }> = [];
    const matchedRecipeByItem = new Map<
      string,
      Array<{ comp: ParsedComp; dbKoef: DbKoefRow }>
    >();

    for (const item of readyItems) {
      const matched: Array<{ comp: ParsedComp; dbKoef: DbKoefRow }> = [];
      for (const comp of item.comps) {
        const hit = matchKoefisien(comp, koefs, koefById);
        if (hit) {
          matched.push({ comp, dbKoef: hit });
        } else {
          unmatched.push({
            kodeItem: item.kodeItem,
            kategori: comp.kategori,
            namaExcel: comp.namaExcel,
          });
        }
      }
      matchedRecipeByItem.set(item.kodeItem, matched);
      if (matched.length === 0) {
        throw new Error(`Item ${item.kodeItem} tidak memiliki satu pun komponen yang cocok di MasterKoefisien.`);
      }
    }

    const totalSlots = readyItems.reduce(
      (sum, it) => sum + it.activeDivisiCodes.length * cabangList.length,
      0
    );

    console.log("=== LAPORAN IMPORT MASTER HARGA SATUAN (.xlsx -> Survei Tahunan) ===");
    console.log(`Mode             : ${args.dryRun ? "DRY-RUN (Tanpa Tulis DB)" : "APPLY (Simpan DB)"}`);
    console.log(`Reset Data Lama  : ${args.reset ? "YA (Hard-delete MasterItem/Harga/Pengajuan)" : "TIDAK"}`);
    console.log(`File Sumber      : ${resolvedFile}`);
    console.log(`Item Siap        : ${readyItems.length}`);
    console.log(`Cabang Nasional  : ${cabangList.length} (UJI-* dikecualikan)`);
    console.log(`Total Slot Harga : ${totalSlots} (item x divisi aktif x cabang)`);
    console.log(`Berlaku Sejak    : ${BERLAKU_SEJAK.toISOString().slice(0, 10)}`);
    console.log(`Pembuat Tiket    : ${fallbackUser.email}`);
    console.log(`Komponen Unmatch : ${unmatched.length}`);
    if (unmatched.length > 0) {
      for (const u of unmatched) {
        console.log(`  - [SKIP] ${u.kodeItem} | ${u.kategori} | ${u.namaExcel}`);
      }
    }

    console.log("\nDaftar 11 Item & Hasil Sinkronisasi Komponen:");
    for (const it of readyItems) {
      const m = matchedRecipeByItem.get(it.kodeItem) ?? [];
      console.log(
        `  [${it.kodeItem}] ${it.namaItem.slice(0, 50)} | ${it.satuan} | ${it.activeDivisiCodes.join(",")} | ${m.length}/${it.comps.length} komp`
      );
    }

    if (args.dryRun) {
      return;
    }

    // 1. Reset old MasterItem / MasterHargaCabang / MasterHargaWilayah / PengajuanHarga
    if (args.reset) {
      console.log("\n[1/5] Menghapus data lama Master Harga & Pengajuan (MasterKoefisien aman)...");
      const delRiwayat = await prisma.riwayatPerubahanHarga.deleteMany({
        where: {
          OR: [
            { masterHargaCabangId: { not: null } },
            { masterHargaWilayahId: { not: null } },
            { pengajuanHargaId: { not: null } },
          ],
        },
      });
      const delWil = await prisma.masterHargaWilayah.deleteMany({});
      const delCab = await prisma.masterHargaCabang.deleteMany({});
      const delPeng = await prisma.pengajuanHarga.deleteMany({});
      const delItem = await prisma.masterItem.deleteMany({});
      console.log(
        `  -> Terhapus: ${delRiwayat.count} riwayat, ${delWil.count} harga_wilayah, ${delCab.count} harga_cabang, ${delPeng.count} pengajuan, ${delItem.count} master_item.`
      );
    }

    // 2. Insert MasterItem
    console.log(`[2/5] Menyimpan ${readyItems.length} item ke master_item...`);
    const masterItemRows = readyItems.map((it) => {
      const primaryDivCode = it.activeDivisiCodes.includes("DIV-BLD")
        ? "DIV-BLD"
        : it.activeDivisiCodes[0];
      const div = divisiByCode.get(primaryDivCode);
      if (!div) throw new Error(`Divisi ${primaryDivCode} tidak ditemukan di DB.`);
      return {
        id: `mi-${it.kodeItem.toLowerCase().replace(/[^a-z0-9]/g, "")}`,
        divisiId: div.id,
        kodeItem: it.kodeItem,
        kodeVarian: "A",
        kodeMaster: buildKodeMaster(it.kodeItem, it.jenisPekerjaan),
        kategori: it.jenisPekerjaan,
        namaItem: it.namaItem,
        ukuran: "-",
        merk: "-",
        lokasi: "-",
        satuan: it.satuan,
        deskripsiOtomatis: it.namaItem,
      };
    });
    await prisma.masterItem.createMany({ data: masterItemRows, skipDuplicates: true });
    const itemIdByKode = new Map(masterItemRows.map((m) => [m.kodeItem, m.id]));

    // 3. Build PengajuanHarga, RincianAhspPengajuan, and MasterHargaCabang in memory
    const pengajuanRows: Array<{
      id: string;
      nomorTiket: string;
      divisiId: string;
      cabangId: string;
      masterItemId: string;
      pembuatUserId: string;
      cakupanHarga: "INDUK_CABANG";
      status: "RELEASED" | "DRAFT";
      isTermasukBongkaran: boolean;
      rataRataSurveiMaterial: number;
      marginAwalPersen: number;
      marginSNBPersen: number;
      hargaDitetapkanSNB: number;
      catatanReview: string;
      tanggalPengajuan: Date;
    }> = [];

    const draftPengajuanRows: typeof pengajuanRows = [];

    const rincianRows: Array<{
      id: string;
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

    const draftRincianRows: typeof rincianRows = [];

    const draftSurveiRows: Array<{
      id: string;
      rincianAhspId: string;
      urutanToko: number;
      namaToko: string;
      alamatToko: string;
      volumeAcuan: number;
      hargaSatuanSurvei: number;
      tanggalSurvei: Date;
      catatanSurvei: string;
    }> = [];

    const now = new Date();

    const hargaCabangRows: Array<{
      id: string;
      masterItemId: string;
      cabangId: string;
      divisiId: string;
      pengajuanTerakhirId: string;
      hargaFinalInduk: number;
      marginTotalPersen: number;
      statusHarga: "AKTIF";
      berlakuSejak: Date;
    }> = [];

    for (const it of readyItems) {
      const masterItemId = itemIdByKode.get(it.kodeItem)!;
      const recipe = matchedRecipeByItem.get(it.kodeItem)!;

      for (const divCode of it.activeDivisiCodes) {
        const div = divisiByCode.get(divCode);
        if (!div) continue;
        const shortDiv = divCode.replace("DIV-", "");

        for (const cab of cabangList) {
          const slug = `${it.kodeItem}-${shortDiv}-${cab.kodeCabang}`
            .toLowerCase()
            .replace(/[^a-z0-9-]/g, "");
          const pengId = `ph-base-${slug}`;
          const draftPengId = `ph-draft-${slug}`;
          const mhcId = `mhc-base-${slug}`;
          const nomorTiket = `BASE-${it.kodeItem}-${shortDiv}-${cab.kodeCabang}`;
          const draftNomorTiket = `DRF-THN-${it.kodeItem}-${shortDiv}-${cab.kodeCabang}`;

          let subUpah = 0;
          let subMat = 0;
          let subAlat = 0;

          for (let idx = 0; idx < recipe.length; idx++) {
            const { comp, dbKoef } = recipe[idx];
            const hargaCabangDb = dbKoef.hargaByCabang.get(cab.id);
            let hargaSatuan = hargaCabangDb ?? (comp.kategori === "UPAH" ? dbKoef.hargaAcuanDefault ?? undefined : undefined);
            if (hargaSatuan === undefined || hargaSatuan <= 0) {
              hargaSatuan = comp.hargaExcel ?? (dbKoef.hargaAcuanDefault ?? 0);
            }
            const hargaBulat = Math.round(hargaSatuan);
            const subtotal = Math.round(comp.koefisienFinal * hargaSatuan * 100) / 100;
            const margin = MARGIN_BY_KATEGORI[comp.kategori];

            if (comp.kategori === "UPAH") subUpah += subtotal;
            else if (comp.kategori === "MATERIAL") subMat += subtotal;
            else subAlat += subtotal;

            rincianRows.push({
              id: `ra-base-${slug}-${idx + 1}`,
              pengajuanHargaId: pengId,
              masterKoefisienId: dbKoef.id,
              namaKomponen: dbKoef.namaKomponen,
              kategoriKomponen: comp.kategori,
              satuan: dbKoef.satuan,
              nilaiKoefisien: comp.koefisienFinal,
              hargaAcuanSatuan: hargaBulat,
              marginPersen: margin,
              subtotal,
            });

            const draftRincianId = `ra-draft-${slug}-${idx + 1}`;
            draftRincianRows.push({
              id: draftRincianId,
              pengajuanHargaId: draftPengId,
              masterKoefisienId: dbKoef.id,
              namaKomponen: dbKoef.namaKomponen,
              kategoriKomponen: comp.kategori,
              satuan: dbKoef.satuan,
              nilaiKoefisien: comp.koefisienFinal,
              hargaAcuanSatuan: hargaBulat,
              marginPersen: margin,
              subtotal,
            });

            if (comp.kategori === "MATERIAL" || comp.kategori === "ALAT") {
              for (const urutan of [1, 2, 3]) {
                draftSurveiRows.push({
                  id: `st-draft-${slug}-${idx + 1}-${urutan}`,
                  rincianAhspId: draftRincianId,
                  urutanToko: urutan,
                  namaToko: `Survei Nasional - Referensi ${urutan}`,
                  alamatToko: "",
                  volumeAcuan: 1,
                  hargaSatuanSurvei: hargaBulat,
                  tanggalSurvei: now,
                  catatanSurvei: "Referensi harga survei cabang eksisting",
                });
              }
            }
          }

          const rawSubtotal = subUpah + subMat + subAlat;
          const totalWithMargin = subUpah * 1.05 + subMat * 1.08 + subAlat * 1.15;
          const hargaFinalInduk = Math.round(totalWithMargin / 100) * 100;
          const marginTotalPersen =
            rawSubtotal > 0
              ? Number((((hargaFinalInduk - rawSubtotal) / rawSubtotal) * 100).toFixed(2))
              : 8;

          pengajuanRows.push({
            id: pengId,
            nomorTiket,
            divisiId: div.id,
            cabangId: cab.id,
            masterItemId,
            pembuatUserId: fallbackUser.id,
            cakupanHarga: "INDUK_CABANG",
            status: "RELEASED",
            isTermasukBongkaran: false,
            rataRataSurveiMaterial: Math.round(rawSubtotal),
            marginAwalPersen: marginTotalPersen,
            marginSNBPersen: marginTotalPersen,
            hargaDitetapkanSNB: hargaFinalInduk,
            catatanReview: "Baseline import dari HARGA SATUAN.xlsx untuk pengajuan ulang Survei Tahunan.",
            tanggalPengajuan: BERLAKU_SEJAK,
          });

          draftPengajuanRows.push({
            id: draftPengId,
            nomorTiket: draftNomorTiket,
            divisiId: div.id,
            cabangId: cab.id,
            masterItemId,
            pembuatUserId: fallbackUser.id,
            cakupanHarga: "INDUK_CABANG",
            status: "DRAFT",
            isTermasukBongkaran: false,
            rataRataSurveiMaterial: Math.round(rawSubtotal),
            marginAwalPersen: marginTotalPersen,
            marginSNBPersen: marginTotalPersen,
            hargaDitetapkanSNB: hargaFinalInduk,
            catatanReview: "Draft survei tahunan siap ajukan (referensi harga survei nasional eksisting).",
            tanggalPengajuan: now,
          });

          hargaCabangRows.push({
            id: mhcId,
            masterItemId,
            cabangId: cab.id,
            divisiId: div.id,
            pengajuanTerakhirId: pengId,
            hargaFinalInduk,
            marginTotalPersen,
            statusHarga: "AKTIF",
            berlakuSejak: BERLAKU_SEJAK,
          });
        }
      }
    }

    // 4. Bulk insert PengajuanHarga (RELEASED + DRAFT), RincianAhspPengajuan, SurveiTokoItem, MasterHargaCabang
    console.log(`[3/6] Menyimpan ${pengajuanRows.length} baseline RELEASED + ${draftPengajuanRows.length} DRAFT pengajuan_harga...`);
    for (let i = 0; i < pengajuanRows.length; i += 300) {
      await prisma.pengajuanHarga.createMany({
        data: pengajuanRows.slice(i, i + 300),
        skipDuplicates: true,
      });
    }
    for (let i = 0; i < draftPengajuanRows.length; i += 300) {
      await prisma.pengajuanHarga.createMany({
        data: draftPengajuanRows.slice(i, i + 300),
        skipDuplicates: true,
      });
    }

    console.log(`[4/6] Menyimpan ${rincianRows.length} baseline + ${draftRincianRows.length} draft rincian_ahsp_pengajuan...`);
    for (let i = 0; i < rincianRows.length; i += 1000) {
      await prisma.rincianAhspPengajuan.createMany({
        data: rincianRows.slice(i, i + 1000),
        skipDuplicates: true,
      });
    }
    for (let i = 0; i < draftRincianRows.length; i += 1000) {
      await prisma.rincianAhspPengajuan.createMany({
        data: draftRincianRows.slice(i, i + 1000),
        skipDuplicates: true,
      });
    }

    console.log(`[5/6] Menyimpan ${draftSurveiRows.length} baris survei_toko_item (referensi 3 toko)...`);
    for (let i = 0; i < draftSurveiRows.length; i += 1000) {
      await prisma.surveiTokoItem.createMany({
        data: draftSurveiRows.slice(i, i + 1000),
        skipDuplicates: true,
      });
    }

    console.log(`[6/6] Menyimpan ${hargaCabangRows.length} baris master_harga_cabang...`);
    for (let i = 0; i < hargaCabangRows.length; i += 500) {
      await prisma.masterHargaCabang.createMany({
        data: hargaCabangRows.slice(i, i + 500),
        skipDuplicates: true,
      });
    }

    const [cItem, cPengReleased, cPengDraft, cRinc, cSurvei, cMhc, cKoef] = await Promise.all([
      prisma.masterItem.count(),
      prisma.pengajuanHarga.count({ where: { status: "RELEASED" } }),
      prisma.pengajuanHarga.count({ where: { status: "DRAFT" } }),
      prisma.rincianAhspPengajuan.count(),
      prisma.surveiTokoItem.count(),
      prisma.masterHargaCabang.count(),
      prisma.masterKoefisien.count(),
    ]);

    console.log("\n=== RINGKASAN DATABASE SETELAH IMPORT ===");
    console.log(`MasterItem                : ${cItem}`);
    console.log(`MasterHargaCabang         : ${cMhc}`);
    console.log(`PengajuanHarga (RELEASED) : ${cPengReleased}`);
    console.log(`PengajuanHarga (DRAFT)    : ${cPengDraft} (Siap Ajukan)`);
    console.log(`RincianAhspPengajuan      : ${cRinc}`);
    console.log(`SurveiTokoItem            : ${cSurvei}`);
    console.log(`MasterKoefisien (aman)    : ${cKoef}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Gagal menjalankan import Master Harga Satuan:", err);
  process.exit(1);
});
