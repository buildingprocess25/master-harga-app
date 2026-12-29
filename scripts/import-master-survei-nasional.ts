/**
 * Script Idempoten Importer Master Survei Material Nasional (.xlsx)
 * ---------------------------------------------------------------------------
 * Membaca sheet "HARGA SURVEY NASIONAL" dari file .xlsx (pure-Node ZIP/XML,
 * tanpa dependency eksternal), menstandarisasi item ke format MasterKoefisien,
 * menambahkan/memastikan 46 cabang nasional pada tabel Cabang, serta mengisi
 * harga acuan per cabang pada MasterHargaKoefisienCabang.
 *
 * Contoh Penggunaan:
 *   pnpm exec tsx scripts/import-master-survei-nasional.ts ^
 *     --file "C:\Users\UDevran\Downloads\MASTER  SURVEY MATERIAL NASIONAL.xlsx" ^
 *     --enrich-final "C:\Users\UDevran\Downloads\MASTER  SURVEY MATERIAL NASIONAL - FINAL.csv" ^
 *     --reset --dry-run
 *
 *   pnpm exec tsx scripts/import-master-survei-nasional.ts ^
 *     --file "C:\Users\UDevran\Downloads\MASTER  SURVEY MATERIAL NASIONAL.xlsx" ^
 *     --enrich-final "C:\Users\UDevran\Downloads\MASTER  SURVEY MATERIAL NASIONAL - FINAL.csv" ^
 *     --reset
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { rakitNamaKomponenMaterial } from "../src/lib/koefisien-util";

interface CliArgs {
  filePath: string;
  sheetName: string;
  enrichFinalPath: string | null;
  reset: boolean;
  dryRun: boolean;
  envFile: string;
}

interface BranchMeta {
  kodeCabang: string;
  namaCabang: string;
  regional: string;
  preserveExisting: boolean;
}

interface FinalEnrichRow {
  koding: string;
  kategoriMaterial: string | null;
  subKategori: string | null;
  itemMaterial: string;
  merek: string | null;
  spesifikasi: string | null;
  satuan: string | null;
}

interface BranchColumn {
  colIdx: number;
  headerRaw: string;
  meta: BranchMeta;
}

interface ParsedItemRow {
  rowNum: number;
  id: string;
  koding: string;
  kategoriKomponen: "MATERIAL" | "ALAT";
  kategoriMaterial: string | null;
  subKategori: string | null;
  itemMaterial: string;
  merek: string | null;
  spesifikasi: string | null;
  namaKomponen: string;
  satuan: string;
  enrichedFromFinal: boolean;
  prices: Array<{ kodeCabang: string; harga: number }>;
}

const BRANCH_MAP: Record<string, BranchMeta> = {
  // Existing DB branches — preserve existing namaCabang & regional
  BALARAJA: {
    kodeCabang: "BLR",
    namaCabang: "Cabang Balaraja",
    regional: "Jabodetabek 2",
    preserveExisting: true,
  },
  CIKOKOL: {
    kodeCabang: "CKK",
    namaCabang: "Cabang Cikokol",
    regional: "Jabodetabek 1",
    preserveExisting: true,
  },
  "BANDUNG RAYA": {
    kodeCabang: "BDG",
    namaCabang: "Cabang Bandung 1",
    regional: "Jawa Barat",
    preserveExisting: true,
  },

  // 43 national branches from Excel
  SERANG: { kodeCabang: "SRG", namaCabang: "Cabang Serang", regional: "Banten", preserveExisting: false },
  PARUNG: { kodeCabang: "PRG", namaCabang: "Cabang Parung", regional: "Jabodetabek 2", preserveExisting: false },
  CILEUNGSI: { kodeCabang: "CLG", namaCabang: "Cabang Cileungsi", regional: "Jabodetabek 2", preserveExisting: false },
  BOGOR: { kodeCabang: "BGR", namaCabang: "Cabang Bogor", regional: "Jawa Barat", preserveExisting: false },
  BEKASI: { kodeCabang: "BKS", namaCabang: "Cabang Bekasi", regional: "Jabodetabek 1", preserveExisting: false },
  KARAWANG: { kodeCabang: "KRW", namaCabang: "Cabang Karawang", regional: "Jawa Barat", preserveExisting: false },
  CIANJUR: { kodeCabang: "CJR", namaCabang: "Cabang Cianjur", regional: "Jawa Barat", preserveExisting: false },
  CILACAP: { kodeCabang: "CLP", namaCabang: "Cabang Cilacap", regional: "Jawa Tengah", preserveExisting: false },
  PLUMBON: { kodeCabang: "PLB", namaCabang: "Cabang Plumbon", regional: "Jawa Barat", preserveExisting: false },
  TEGAL: { kodeCabang: "TGL", namaCabang: "Cabang Tegal", regional: "Jawa Tengah", preserveExisting: false },
  SEMARANG: { kodeCabang: "SMG", namaCabang: "Cabang Semarang", regional: "Jawa Tengah", preserveExisting: false },
  KLATEN: { kodeCabang: "KLT", namaCabang: "Cabang Klaten", regional: "Jawa Tengah", preserveExisting: false },
  REMBANG: { kodeCabang: "RMB", namaCabang: "Cabang Rembang", regional: "Jawa Tengah", preserveExisting: false },
  MADIUN: { kodeCabang: "MDU", namaCabang: "Cabang Madiun", regional: "Jawa Timur", preserveExisting: false },
  MALANG: { kodeCabang: "MLG", namaCabang: "Cabang Malang", regional: "Jawa Timur", preserveExisting: false },
  JEMBER: { kodeCabang: "JBR", namaCabang: "Cabang Jember", regional: "Jawa Timur", preserveExisting: false },
  "SIDOARJO JAWA": { kodeCabang: "SDA-JWA", namaCabang: "Cabang Sidoarjo Jawa", regional: "Jawa Timur", preserveExisting: false },
  "SIDOARJO NTT": { kodeCabang: "SDA-NTT", namaCabang: "Cabang Sidoarjo NTT", regional: "Bali & Nusa Tenggara", preserveExisting: false },
  "SIDOARJO BPN/SMD": { kodeCabang: "SDA-BPN", namaCabang: "Cabang Sidoarjo BPN/SMD", regional: "Kalimantan", preserveExisting: false },
  "SIDOARJO MANOKWARI": { kodeCabang: "SDA-MNK", namaCabang: "Cabang Sidoarjo Manokwari", regional: "Indonesia Timur", preserveExisting: false },
  "SIDOARJO SORONG": { kodeCabang: "SDA-SRG", namaCabang: "Cabang Sidoarjo Sorong", regional: "Indonesia Timur", preserveExisting: false },
  "SIDOARJO PASER": { kodeCabang: "SDA-PSR", namaCabang: "Cabang Sidoarjo Paser", regional: "Kalimantan", preserveExisting: false },
  MAKASSAR: { kodeCabang: "MKS", namaCabang: "Cabang Makassar", regional: "Sulawesi", preserveExisting: false },
  LUWU: { kodeCabang: "LWU", namaCabang: "Cabang Luwu", regional: "Sulawesi", preserveExisting: false },
  GORONTALO: { kodeCabang: "GTO", namaCabang: "Cabang Gorontalo", regional: "Sulawesi", preserveExisting: false },
  MANADO: { kodeCabang: "MND", namaCabang: "Cabang Manado", regional: "Sulawesi", preserveExisting: false },
  BANJARMASIN: { kodeCabang: "BJM", namaCabang: "Cabang Banjarmasin", regional: "Kalimantan", preserveExisting: false },
  PALANGKARAYA: { kodeCabang: "PLK", namaCabang: "Cabang Palangkaraya", regional: "Kalimantan", preserveExisting: false },
  PONTIANAK: { kodeCabang: "PTK", namaCabang: "Cabang Pontianak", regional: "Kalimantan", preserveExisting: false },
  "PONTIANAK- KAPUAS HULU": { kodeCabang: "PTK-KPH", namaCabang: "Cabang Pontianak Kapuas Hulu", regional: "Kalimantan", preserveExisting: false },
  BATAM: { kodeCabang: "BTM", namaCabang: "Cabang Batam", regional: "Sumatera", preserveExisting: false },
  MEDAN: { kodeCabang: "MDN", namaCabang: "Cabang Medan", regional: "Sumatera", preserveExisting: false },
  "MEDAN ACEH": { kodeCabang: "MDN-ACH", namaCabang: "Cabang Medan Aceh", regional: "Sumatera", preserveExisting: false },
  PEKANBARU: { kodeCabang: "PKU", namaCabang: "Cabang Pekanbaru", regional: "Sumatera", preserveExisting: false },
  JAMBI: { kodeCabang: "JBI", namaCabang: "Cabang Jambi", regional: "Sumatera", preserveExisting: false },
  PALEMBANG: { kodeCabang: "PLG", namaCabang: "Cabang Palembang", regional: "Sumatera", preserveExisting: false },
  BENGKULU: { kodeCabang: "BKL", namaCabang: "Cabang Bengkulu", regional: "Sumatera", preserveExisting: false },
  BANGKA: { kodeCabang: "BGK", namaCabang: "Cabang Bangka", regional: "Sumatera", preserveExisting: false },
  BELITUNG: { kodeCabang: "BLT", namaCabang: "Cabang Belitung", regional: "Sumatera", preserveExisting: false },
  "LAMPUNG RAYA": { kodeCabang: "LPG", namaCabang: "Cabang Lampung Raya", regional: "Sumatera", preserveExisting: false },
  BALI: { kodeCabang: "BLI", namaCabang: "Cabang Bali", regional: "Bali & Nusa Tenggara", preserveExisting: false },
  LOMBOK: { kodeCabang: "LBK", namaCabang: "Cabang Lombok", regional: "Bali & Nusa Tenggara", preserveExisting: false },
  SUMBAWA: { kodeCabang: "SBW", namaCabang: "Cabang Sumbawa", regional: "Bali & Nusa Tenggara", preserveExisting: false },
};

const KNOWN_BRANDS = [
  "JAYABOARD",
  "SCHNEIDER",
  "PANASONIC",
  "MOWILEX",
  "PHILIPS",
  "DEKSON",
  "NIPPON",
  "BROCO",
  "DULUX",
  "HAGER",
  "SEVEN",
  "MARKS",
  "ROMAN",
  "TOTO",
  "SIKA",
  "LOKAL",
  "SNI",
  "MU",
];

function parseArgs(argv: string[]): CliArgs {
  let filePath = "";
  let sheetName = "HARGA SURVEY NASIONAL";
  let enrichFinalPath: string | null = null;
  let reset = false;
  let dryRun = false;
  let envFile = ".env";

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--reset") {
      reset = true;
    } else if (arg === "--file" && argv[i + 1]) {
      filePath = argv[++i];
    } else if (arg === "--sheet" && argv[i + 1]) {
      sheetName = argv[++i];
    } else if (arg === "--enrich-final" && argv[i + 1]) {
      enrichFinalPath = argv[++i];
    } else if (arg === "--env" && argv[i + 1]) {
      envFile = argv[++i];
    }
  }

  if (!filePath) {
    throw new Error(
      'Parameter --file wajib diisi. Contoh: --file "C:\\path\\to\\MASTER  SURVEY MATERIAL NASIONAL.xlsx"'
    );
  }

  return { filePath, sheetName, enrichFinalPath, reset, dryRun, envFile };
}

function cleanSpace(val: string): string {
  return val.replace(/\s+/g, " ").trim();
}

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

function colLettersToIndex(letters: string): number {
  let n = 0;
  for (let i = 0; i < letters.length; i++) {
    n = n * 26 + (letters.charCodeAt(i) - 64);
  }
  return n - 1;
}

// ---------------------------------------------------------------------------
// Pure-Node ZIP reader (zero external dependencies)
// ---------------------------------------------------------------------------
interface ZipEntry {
  method: number;
  compressedSize: number;
  localHeaderOffset: number;
}

function readZipEntries(buf: Buffer): Map<string, ZipEntry> {
  // Locate End of Central Directory (EOCD) signature 0x06054b50
  const minOffset = Math.max(0, buf.length - 65557);
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= minOffset; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error("File .xlsx tidak valid: signature EOCD ZIP tidak ditemukan.");
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  let cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const entries = new Map<string, ZipEntry>();

  for (let i = 0; i < totalEntries; i++) {
    if (buf.readUInt32LE(cdOffset) !== 0x02014b50) {
      throw new Error("File .xlsx tidak valid: Central Directory rusak.");
    }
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
  if (buf.readUInt32LE(lh) !== 0x04034b50) {
    throw new Error(`Header lokal ZIP rusak untuk entry "${name}".`);
  }
  const fileNameLen = buf.readUInt16LE(lh + 26);
  const extraLen = buf.readUInt16LE(lh + 28);
  const dataStart = lh + 30 + fileNameLen + extraLen;
  const compressed = buf.subarray(dataStart, dataStart + entry.compressedSize);

  if (entry.method === 0) {
    return compressed.toString("utf8");
  }
  if (entry.method === 8) {
    return zlib.inflateRawSync(compressed).toString("utf8");
  }
  throw new Error(`Metode kompresi ZIP tidak didukung (${entry.method}) untuk "${name}".`);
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
  while ((m = tRe.exec(xml)) !== null) {
    parts.push(decodeXmlEntities(m[1]));
  }
  return parts.join("");
}

function readXlsxSheetRows(
  xlsxPath: string,
  targetSheetName: string
): Array<{ rowNum: number; cells: Map<number, string> }> {
  const buf = fs.readFileSync(xlsxPath);
  const entries = readZipEntries(buf);

  const workbookXml = extractZipFile(buf, entries, "xl/workbook.xml");
  if (!workbookXml) {
    throw new Error("xl/workbook.xml tidak ditemukan di dalam file .xlsx.");
  }

  const relsXml = extractZipFile(buf, entries, "xl/_rels/workbook.xml.rels") ?? "";
  const relMap = new Map<string, string>();
  const relRe = /<Relationship\s+([^>]*?)\/>/g;
  let rm: RegExpExecArray | null;
  while ((rm = relRe.exec(relsXml)) !== null) {
    const id = extractAttr(rm[1], "Id");
    const target = extractAttr(rm[1], "Target");
    if (id && target) {
      relMap.set(id, target.replace(/^\/+/, ""));
    }
  }

  // Find target sheet XML path
  let sheetPath: string | null = null;
  let firstSheetPath: string | null = null;
  const sheetRe = /<sheet\s+([^>]*?)\/>/g;
  let sm: RegExpExecArray | null;
  const wanted = cleanSpace(targetSheetName).toUpperCase();
  while ((sm = sheetRe.exec(workbookXml)) !== null) {
    const name = cleanSpace(extractAttr(sm[1], "name") ?? "").toUpperCase();
    const rId = extractAttr(sm[1], "r:id");
    const target = rId ? relMap.get(rId) : null;
    if (!target) continue;
    const normalizedPath = target.startsWith("xl/") ? target : `xl/${target}`;
    if (!firstSheetPath) firstSheetPath = normalizedPath;
    if (name === wanted) {
      sheetPath = normalizedPath;
      break;
    }
  }

  const chosenPath = sheetPath ?? firstSheetPath ?? "xl/worksheets/sheet1.xml";
  if (!sheetPath) {
    throw new Error(`Sheet "${targetSheetName}" tidak ditemukan di file .xlsx.`);
  }

  // Shared strings
  const sharedStrings: string[] = [];
  const ssXml = extractZipFile(buf, entries, "xl/sharedStrings.xml");
  if (ssXml) {
    const siRe = /<si>([\s\S]*?)<\/si>/g;
    let sim: RegExpExecArray | null;
    while ((sim = siRe.exec(ssXml)) !== null) {
      sharedStrings.push(extractTextFromXml(sim[1]));
    }
  }

  const sheetXml = extractZipFile(buf, entries, chosenPath);
  if (!sheetXml) {
    throw new Error(`Worksheet XML "${chosenPath}" tidak ditemukan.`);
  }

  const rows: Array<{ rowNum: number; cells: Map<number, string> }> = [];
  const rowRe = /<row\s+([^>]*?)>([\s\S]*?)<\/row>/g;
  let rowMatch: RegExpExecArray | null;
  while ((rowMatch = rowRe.exec(sheetXml)) !== null) {
    const rowNum = parseInt(extractAttr(rowMatch[1], "r") ?? "0", 10);
    const rowBody = rowMatch[2];
    const cells = new Map<number, string>();

    const cellRe = /<c\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cellMatch: RegExpExecArray | null;
    while ((cellMatch = cellRe.exec(rowBody)) !== null) {
      const attrs = cellMatch[1];
      const inner = cellMatch[2] ?? "";
      const ref = extractAttr(attrs, "r") ?? "";
      const refMatch = /^([A-Z]+)/.exec(ref);
      if (!refMatch) continue;

      const colIdx = colLettersToIndex(refMatch[1]);
      const cellType = extractAttr(attrs, "t");
      if (cellType === "e") continue; // Ignore Excel error cells (#N/A, #DIV/0!, etc.)

      let val = "";
      if (cellType === "inlineStr") {
        val = extractTextFromXml(inner);
      } else {
        const vm = /<v>([\s\S]*?)<\/v>/.exec(inner);
        if (vm) {
          const rawV = decodeXmlEntities(vm[1]);
          if (cellType === "s") {
            const idx = parseInt(rawV, 10);
            val = sharedStrings[idx] ?? "";
          } else {
            val = rawV;
          }
        }
      }

      cells.set(colIdx, cleanSpace(val));
    }

    rows.push({ rowNum, cells });
  }

  return rows;
}

// ---------------------------------------------------------------------------
// FINAL.csv Enrichment Loader
// ---------------------------------------------------------------------------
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

function loadFinalEnrichMap(filePath: string | null): Map<string, FinalEnrichRow> {
  const map = new Map<string, FinalEnrichRow>();
  if (!filePath) return map;

  const resolved = path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`File --enrich-final tidak ditemukan: ${resolved}`);
  }

  const rawText = fs.readFileSync(resolved, "utf8").replace(/^\uFEFF/, "");
  const lines = rawText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return map;

  const header = parseCsvLine(lines[0]).map((h) => cleanSpace(h).toUpperCase());
  const idxKoding = header.indexOf("KODING");
  const idxKategori = header.indexOf("KATEGORI");
  const idxSubKategori = header.indexOf("SUB KATEGORI");
  const idxItem = header.indexOf("ITEM MATERIAL");
  const idxMerek = header.indexOf("MEREK");
  const idxSpek = header.indexOf("SPESIFIKASI");
  const idxSatuan = header.indexOf("SATUAN PEMBELIAN");

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const koding = cleanSpace(cols[idxKoding] ?? "").toUpperCase();
    const itemMaterial = cleanSpace(cols[idxItem] ?? "");
    if (!koding || !itemMaterial) continue;

    const katRaw = idxKategori >= 0 ? cleanSpace(cols[idxKategori] ?? "").toUpperCase() : "";
    const subRaw = idxSubKategori >= 0 ? cleanSpace(cols[idxSubKategori] ?? "").toUpperCase() : "";
    const merekRaw = idxMerek >= 0 ? cleanSpace(cols[idxMerek] ?? "") : "";
    const spekRaw = idxSpek >= 0 ? cleanSpace(cols[idxSpek] ?? "") : "";
    const satRaw = idxSatuan >= 0 ? cleanSpace(cols[idxSatuan] ?? "").toUpperCase() : "";

    map.set(koding, {
      koding,
      kategoriMaterial: katRaw && katRaw !== "-" ? katRaw : null,
      subKategori: subRaw && subRaw !== "-" ? subRaw : null,
      itemMaterial,
      merek: merekRaw && merekRaw !== "-" ? merekRaw : null,
      spesifikasi: spekRaw && spekRaw !== "-" ? spekRaw : null,
      satuan: satRaw && satRaw !== "-" ? satRaw : null,
    });
  }

  return map;
}

// ---------------------------------------------------------------------------
// Standardization helpers for unmatched items
// ---------------------------------------------------------------------------
function standardizeUnmatchedItem(rawItem: string): {
  itemMaterial: string;
  merek: string | null;
  spesifikasi: string | null;
} {
  let working = cleanSpace(rawItem);
  const specParts: string[] = [];
  let merek: string | null = null;

  // 1. Extract parenthetical specs "(...)"
  working = working.replace(/\(([^)]+)\)/g, (_, inside: string) => {
    const cleaned = cleanSpace(inside);
    if (cleaned) specParts.push(cleaned);
    return " ";
  });
  working = cleanSpace(working);

  // 2. Extract "EX <BRAND>" pattern (e.g. "EX DEKSON" or "20EX DEKSON")
  const exMatch = /EX\s+([A-Z0-9]+)\b/i.exec(working);
  if (exMatch) {
    merek = exMatch[1].toUpperCase();
    working = cleanSpace(working.replace(exMatch[0], " "));
  }

  // 3. Extract known brands if not yet found
  if (!merek) {
    for (const brand of KNOWN_BRANDS) {
      const re = new RegExp(`\\b${brand}\\b`, "i");
      if (re.test(working)) {
        merek = brand;
        working = cleanSpace(working.replace(re, " "));
        break;
      }
    }
  }

  // 4. Extract common dimension / thickness / rating / model suffixes
  const specPatterns: RegExp[] = [
    /\bPT\s*\d+(?:\s*,\s*PT\s*\d+)*/gi,
    /\bUK\.?\s*[\d.,]+\s*[Xx]\s*[\d.,]+(?:\s*(?:CM|MM|M))?/gi,
    /\bTEBAL\s*[\d.,]+\s*(?:CM|MM|M)?/gi,
    /\bT\s*[.=]\s*[\d.,]+\s*(?:CM|MM|M)?/gi,
    /\bTIPE\s+[A-Z0-9\-/]+/gi,
    /Ø\s*[\d.,]+\s*(?:MM|CM|M|"|INCH)?(?:\s*[Xx]\s*[\d.,]+\s*(?:MM|CM|M))?/gi,
    /\b\d+\s*PH\s*\d+\s*A\b/gi,
    /\b\d+\s*A\b/gi,
    /\b\d+\s*W\b/gi,
    /\b\d+[.,]?\d*\s*[Xx]\s*\d+[.,]?\d*(?:\s*(?:CM|MM|M))?\b/gi,
    /\b\d+\/\d+\b/gi,
    /\b\d+[.,]?\d*\s*"/g,
  ];

  for (const re of specPatterns) {
    working = working.replace(re, (match) => {
      const cleaned = cleanSpace(match).replace(/\s*,\s*/g, ", ").replace(/(\d),\s+(\d)/g, "$1,$2");
      if (cleaned) specParts.push(cleaned);
      return " ";
    });
    working = cleanSpace(working);
  }

  // Tidy trailing separators
  working = cleanSpace(working.replace(/^[,.\-:/]+|[,.\-:/]+$/g, "").replace(/\s*,\s*$/g, ""));

  // Fallback: never allow empty itemMaterial
  const itemMaterial = working.length > 0 ? working : cleanSpace(rawItem);
  const spesifikasi = specParts.length > 0 ? cleanSpace(specParts.join(", ").replace(/\s*,\s*/g, ", ").replace(/(\d),\s+(\d)/g, "$1,$2")) : null;

  return { itemMaterial, merek, spesifikasi };
}

const SPEC_MODIFIER_SUFFIXES = [
  "SESUAI EXISTING",
  "HEAVY DUTY",
  "ANTI KARAT",
  "PRESS",
  "STAINLESS",
  "GALVANIS",
  "PVC",
  "BETON",
  "KAYU",
  "BESI",
  "ALUMUNIUM",
  "ALUMINIUM",
  "KACA",
  "PLASTIK",
  "KARET",
  "KERAMIK",
  "GRANIT",
  "DOFF",
  "GLOSSY",
  "MATTE",
  "PUTIH",
  "HITAM",
  "ABU",
  "MERAH",
  "BIRU",
  "HIJAU",
  "KUNING",
  "POLOS",
  "BERULIR",
  "OUTDOOR",
  "INDOOR",
  "WATERPROOF",
  "LENGKAP",
  "BESAR",
  "KECIL",
  "SEDANG",
  "TIPIS",
  "TEBAL",
  "BULAT",
  "KOTAK",
  "OVAL",
  "SIKU",
  "DATAR",
  "LENGKUNG",
];

function pastikanSpesifikasiTerisi(input: {
  itemMaterial: string;
  merek: string | null;
  spesifikasi: string | null;
}): { itemMaterial: string; spesifikasi: string } {
  const existingSpek = cleanSpace(input.spesifikasi ?? "").replace(/\s*,\s*/g, ", ").replace(/(\d),\s+(\d)/g, "$1,$2");
  const item = cleanSpace(input.itemMaterial);

  if (existingSpek.length > 0) {
    return { itemMaterial: item, spesifikasi: existingSpek };
  }

  // Rule 1: Earliest numeric/dimension/ratio/model/parenthesis token after at least 1 leading word
  const splitPatterns: RegExp[] = [
    /\bPT\s*\d+/i,
    /\d+\s*:\s*\d+/,
    /Ø\s*[\d.,]+/i,
    /\bUK\.?\s*[\d.,]+/i,
    /\bT\s*[.=]\s*[\d.,]+/i,
    /\bTIPE\s+/i,
    /\bTYPE\s+/i,
    /\b\d+\s*[Xx]\s*\d+\b/i,
    /\b\d+[.,]?\d*\s*(?:MM|CM|M|KG|GR|G|L|LT|LTR|W|WATT|V|VA|A|AMP|PH|INCH|")/i,
    /\([^)]+\)/,
  ];

  let earliestIdx = -1;
  for (const re of splitPatterns) {
    const m = re.exec(item);
    if (m && m.index > 0) {
      if (earliestIdx === -1 || m.index < earliestIdx) {
        earliestIdx = m.index;
      }
    }
  }

  if (earliestIdx > 0) {
    const prefix = cleanSpace(item.slice(0, earliestIdx).replace(/[\s\-/,:]+$/g, ""));
    const suffix = cleanSpace(
      item
        .slice(earliestIdx)
        .replace(/^[\s\-/,:]+/g, "")
        .replace(/\s*,\s*/g, ", ")
        .replace(/(\d),\s+(\d)/g, "$1,$2")
    );
    if (prefix.length > 0 && suffix.length > 0) {
      return { itemMaterial: prefix, spesifikasi: suffix };
    }
  }

  // Rule 2: Trailing descriptor/material/grade keywords when item has >= 2 words
  const words = item.split(" ").filter(Boolean);
  if (words.length >= 2) {
    for (const mod of SPEC_MODIFIER_SUFFIXES) {
      const modUpper = mod.toUpperCase();
      const itemUpper = item.toUpperCase();
      if (itemUpper.endsWith(` ${modUpper}`)) {
        const prefix = cleanSpace(item.slice(0, item.length - mod.length).replace(/[\s\-/,:]+$/g, ""));
        if (prefix.length > 0) {
          return { itemMaterial: prefix, spesifikasi: mod };
        }
      }
    }
  }

  // Rule 3: Fallback so spesifikasi is never empty
  return { itemMaterial: item, spesifikasi: "STANDAR" };
}

function normalizeSatuan(raw: string): string {
  const cleaned = cleanSpace(raw).toUpperCase();
  if (!cleaned || cleaned === "-") return "UNIT";
  if (cleaned === "HE") return "HR"; // Common typo for "SEWA BABY ROLLER"
  return cleaned.slice(0, 20);
}

function parsePrice(raw: string): number | null {
  const cleaned = raw.replace(/Rp/gi, "").replace(/,/g, "").replace(/\s+/g, "").trim();
  if (!cleaned || cleaned === "-" || cleaned.startsWith("#")) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num);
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
    throw new Error(`File .xlsx tidak ditemukan: ${resolvedFile}`);
  }

  const enrichMap = loadFinalEnrichMap(args.enrichFinalPath);
  const sheetRows = readXlsxSheetRows(resolvedFile, args.sheetName);
  if (sheetRows.length < 3) {
    throw new Error(`Sheet "${args.sheetName}" memiliki baris kurang dari 3.`);
  }

  // Row 1 = "HARGA", Row 2 = branch names
  const hdr1 = sheetRows[0].cells;
  const hdr2 = sheetRows[1].cells;
  const maxCol = Math.max(...Array.from(hdr1.keys()), ...Array.from(hdr2.keys()));

  const branchColumns: BranchColumn[] = [];
  const unmappedBranches: string[] = [];
  const seenBranchCodes = new Set<string>();

  for (let col = 0; col <= maxCol; col++) {
    const h1 = cleanSpace(hdr1.get(col) ?? "").toUpperCase();
    const h2 = cleanSpace(hdr2.get(col) ?? "").toUpperCase();
    if (h1 !== "HARGA" || !h2) continue;

    const meta = BRANCH_MAP[h2];
    if (!meta) {
      unmappedBranches.push(`Col ${col}: ${h2}`);
      continue;
    }
    if (seenBranchCodes.has(meta.kodeCabang)) {
      throw new Error(`Duplikat mapping kodeCabang "${meta.kodeCabang}" pada kolom "${h2}".`);
    }
    seenBranchCodes.add(meta.kodeCabang);
    branchColumns.push({ colIdx: col, headerRaw: h2, meta });
  }

  if (unmappedBranches.length > 0) {
    throw new Error(`Ada kolom HARGA cabang yang belum di-mapping:\n  ${unmappedBranches.join("\n  ")}`);
  }

  const validItems: ParsedItemRow[] = [];
  const errors: Array<{ rowNum: number; pesan: string }> = [];
  const skippedEmpty: Array<{ rowNum: number; koding: string }> = [];
  const seenIds = new Set<string>();
  let totalPriceRows = 0;
  let enrichedCount = 0;

  for (let i = 2; i < sheetRows.length; i++) {
    const { rowNum, cells } = sheetRows[i];
    const koding = cleanSpace(cells.get(2) ?? "").toUpperCase();
    const katExcel = cleanSpace(cells.get(3) ?? "").toUpperCase();
    const itemExcel = cleanSpace(cells.get(4) ?? "");
    const satExcel = cleanSpace(cells.get(5) ?? "");

    if (!koding && !itemExcel) continue;
    if (!itemExcel) {
      skippedEmpty.push({ rowNum, koding });
      continue;
    }
    if (!koding) {
      errors.push({ rowNum, pesan: "Kolom KODING kosong." });
      continue;
    }

    const id = `ms-${koding.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
    if (seenIds.has(id)) {
      errors.push({ rowNum, pesan: `Duplikat KODING/ID "${koding}" (${id}).` });
      continue;
    }
    seenIds.add(id);

    const enriched = enrichMap.get(koding);
    let kategoriMaterial: string | null;
    let subKategori: string | null;
    let itemMaterial: string;
    let merek: string | null;
    let spesifikasi: string | null;
    let satuan: string;
    let enrichedFromFinal = false;

    if (enriched) {
      enrichedFromFinal = true;
      enrichedCount += 1;
      kategoriMaterial = enriched.kategoriMaterial ?? (katExcel || null);
      subKategori = enriched.subKategori;
      itemMaterial = enriched.itemMaterial;
      merek = enriched.merek;
      spesifikasi = enriched.spesifikasi;
      satuan = normalizeSatuan(satExcel || enriched.satuan || "UNIT");
    } else {
      const std = standardizeUnmatchedItem(itemExcel);
      kategoriMaterial = katExcel && katExcel !== "-" ? katExcel : null;
      subKategori = null;
      itemMaterial = std.itemMaterial;
      merek = std.merek;
      spesifikasi = std.spesifikasi;
      satuan = normalizeSatuan(satExcel);
    }

    // Pastikan spesifikasi tidak pernah kosong untuk semua item
    const ensured = pastikanSpesifikasiTerisi({
      itemMaterial,
      merek,
      spesifikasi,
    });
    itemMaterial = ensured.itemMaterial;
    spesifikasi = ensured.spesifikasi;

    const kategoriKomponen: "MATERIAL" | "ALAT" =
      kategoriMaterial === "ALAT BANTU" || kategoriMaterial === "ALAT SANITARY"
        ? "ALAT"
        : "MATERIAL";

    const namaKomponen = rakitNamaKomponenMaterial({
      itemMaterial,
      merek,
      spesifikasi,
    });

    const prices: Array<{ kodeCabang: string; harga: number }> = [];
    for (const bc of branchColumns) {
      const rawPrice = cells.get(bc.colIdx) ?? "";
      const harga = parsePrice(rawPrice);
      if (harga !== null) {
        prices.push({ kodeCabang: bc.meta.kodeCabang, harga });
        totalPriceRows += 1;
      }
    }

    validItems.push({
      rowNum,
      id,
      koding,
      kategoriKomponen,
      kategoriMaterial,
      subKategori,
      itemMaterial,
      merek,
      spesifikasi,
      namaKomponen,
      satuan,
      enrichedFromFinal,
      prices,
    });
  }

  const materialCount = validItems.filter((r) => r.kategoriKomponen === "MATERIAL").length;
  const alatCount = validItems.filter((r) => r.kategoriKomponen === "ALAT").length;

  console.log("=== LAPORAN IMPORT MASTER SURVEI NASIONAL (.xlsx) ===");
  console.log(`Mode             : ${args.dryRun ? "DRY-RUN (Tanpa Tulis DB)" : "APPLY (Simpan DB)"}`);
  console.log(`Reset Data Lama  : ${args.reset ? "YA (Hard-delete MATERIAL/ALAT)" : "TIDAK"}`);
  console.log(`File Sumber      : ${resolvedFile}`);
  console.log(`Sheet            : ${args.sheetName}`);
  console.log(`Enrich FINAL.csv : ${args.enrichFinalPath ? `${enrichMap.size} kode dimuat` : "Tidak digunakan"}`);
  console.log(`Cabang Terpetakan: ${branchColumns.length}`);
  console.log(`Item Valid       : ${validItems.length} (MATERIAL: ${materialCount}, ALAT: ${alatCount})`);
  console.log(`Ter-enrich FINAL : ${enrichedCount} | Fallback Standarisasi: ${validItems.length - enrichedCount}`);
  console.log(`Baris Harga Valid: ${totalPriceRows}`);
  console.log(`Baris Dilewati   : ${skippedEmpty.length}${skippedEmpty.length > 0 ? ` (${skippedEmpty.map((s) => `${s.koding}@${s.rowNum}`).join(", ")})` : ""}`);
  console.log(`Baris Error      : ${errors.length}`);

  console.log("\nContoh 5 Data Pertama Hasil Standarisasi:");
  for (const row of validItems.slice(0, 5)) {
    const blr = row.prices.find((p) => p.kodeCabang === "BLR")?.harga ?? null;
    const ckk = row.prices.find((p) => p.kodeCabang === "CKK")?.harga ?? null;
    const bdg = row.prices.find((p) => p.kodeCabang === "BDG")?.harga ?? null;
    console.log(
      `  [${row.koding}] (${row.kategoriKomponen}) ${row.namaKomponen} | ${row.satuan} | sub=${row.subKategori ?? "-"} | merek=${row.merek ?? "-"} | spek=${row.spesifikasi ?? "-"} | harga(BLR=${blr}, CKK=${ckk}, BDG=${bdg})`
    );
  }

  console.log("\nContoh 5 Data Unmatched (Fallback Standarisasi):");
  for (const row of validItems.filter((r) => !r.enrichedFromFinal).slice(0, 5)) {
    console.log(
      `  [${row.koding}] (${row.kategoriKomponen}) ${row.namaKomponen} | ${row.satuan} | merek=${row.merek ?? "-"} | spek=${row.spesifikasi ?? "-"}`
    );
  }

  if (errors.length > 0) {
    console.log("\nDaftar Error:");
    for (const err of errors.slice(0, 20)) {
      console.log(`  - Baris ${err.rowNum}: ${err.pesan}`);
    }
    process.exitCode = 1;
    return;
  }

  if (args.dryRun) {
    return;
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
      throw new Error('Divisi dengan kodeDivisi "DIV-BLD" tidak ditemukan di database.');
    }

    // 1. Hard-delete old MATERIAL/ALAT Master Survei records only (preserve UPAH & BONGKARAN)
    if (args.reset) {
      console.log("\n[1/4] Menghapus data lama MATERIAL & ALAT (UPAH/BONGKARAN aman)...");
      const delRincian = await prisma.rincianAhspPengajuan.deleteMany({
        where: { masterKoefisien: { kategoriKomponen: { in: ["MATERIAL", "ALAT"] } } },
      });
      const delKoef = await prisma.masterKoefisien.deleteMany({
        where: { kategoriKomponen: { in: ["MATERIAL", "ALAT"] } },
      });
      console.log(
        `  -> Terhapus: ${delRincian.count} rincian_ahsp_pengajuan, ${delKoef.count} master_koefisien (cascade harga & riwayat).`
      );
    }

    // 2. Ensure / upsert all 46 national branches
    console.log(`[2/4] Memastikan ${branchColumns.length} cabang nasional di tabel cabang...`);
    const cabangIdByCode = new Map<string, string>();
    const existingBranches = await prisma.cabang.findMany({
      select: { id: true, kodeCabang: true },
    });
    for (const eb of existingBranches) {
      cabangIdByCode.set(eb.kodeCabang, eb.id);
    }

    for (const bc of branchColumns) {
      const m = bc.meta;
      if (m.preserveExisting && cabangIdByCode.has(m.kodeCabang)) {
        continue;
      }
      const saved = await prisma.cabang.upsert({
        where: { kodeCabang: m.kodeCabang },
        create: {
          kodeCabang: m.kodeCabang,
          namaCabang: m.namaCabang,
          regional: m.regional,
          isActive: true,
        },
        update: m.preserveExisting
          ? {}
          : {
              namaCabang: m.namaCabang,
              regional: m.regional,
              isActive: true,
            },
        select: { id: true, kodeCabang: true },
      });
      cabangIdByCode.set(saved.kodeCabang, saved.id);
    }
    console.log(`  -> Cabang nasional siap: ${branchColumns.length} cabang.`);

    // 3. Insert / upsert MasterKoefisien
    console.log(`[3/4] Menyimpan ${validItems.length} item ke master_koefisien...`);
    if (args.reset) {
      const KOEF_CHUNK = 200;
      for (let start = 0; start < validItems.length; start += KOEF_CHUNK) {
        const chunk = validItems.slice(start, start + KOEF_CHUNK);
        await prisma.masterKoefisien.createMany({
          data: chunk.map((row) => ({
            id: row.id,
            divisiId: divisiBld.id,
            kategoriKomponen: row.kategoriKomponen,
            koding: row.koding,
            kategoriMaterial: row.kategoriMaterial,
            subKategori: row.subKategori,
            itemMaterial: row.itemMaterial,
            merek: row.merek,
            spesifikasi: row.spesifikasi,
            cakupanWilayah: null,
            namaKomponen: row.namaKomponen,
            satuan: row.satuan,
            nilaiKoefisienDefault: 1,
            hargaAcuanDefault: null,
            wajibSurveiToko: true,
            isActive: true,
          })),
          skipDuplicates: true,
        });
      }
    } else {
      const KOEF_CHUNK = 50;
      for (let start = 0; start < validItems.length; start += KOEF_CHUNK) {
        const chunk = validItems.slice(start, start + KOEF_CHUNK);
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
                cakupanWilayah: null,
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
                cakupanWilayah: null,
                namaKomponen: row.namaKomponen,
                satuan: row.satuan,
                wajibSurveiToko: true,
                isActive: true,
              },
            })
          )
        );
      }
    }

    // 4. Bulk-insert MasterHargaKoefisienCabang
    const now = new Date();
    const priceRecords: Array<{
      masterKoefisienId: string;
      cabangId: string;
      hargaAcuan: number;
      berlakuSejak: Date;
    }> = [];
    for (const row of validItems) {
      for (const p of row.prices) {
        const cabangId = cabangIdByCode.get(p.kodeCabang);
        if (!cabangId) continue;
        priceRecords.push({
          masterKoefisienId: row.id,
          cabangId,
          hargaAcuan: p.harga,
          berlakuSejak: now,
        });
      }
    }

    console.log(`[4/4] Menyimpan ${priceRecords.length} harga cabang ke master_harga_koefisien_cabang...`);
    const PRICE_CHUNK = 1000;
    let insertedPrices = 0;
    for (let start = 0; start < priceRecords.length; start += PRICE_CHUNK) {
      const chunk = priceRecords.slice(start, start + PRICE_CHUNK);
      const res = await prisma.masterHargaKoefisienCabang.createMany({
        data: chunk,
        skipDuplicates: true,
      });
      insertedPrices += res.count;
    }
    console.log(`  -> Berhasil disisipkan: ${insertedPrices} baris harga cabang.`);

    // Final summary
    const [activeStats, totalCabang, totalHargaKoef] = await Promise.all([
      prisma.masterKoefisien.groupBy({
        by: ["kategoriKomponen", "isActive"],
        _count: { _all: true },
      }),
      prisma.cabang.count(),
      prisma.masterHargaKoefisienCabang.count(),
    ]);

    console.log("\n=== RINGKASAN DATABASE SETELAH IMPORT ===");
    console.log(`Total Cabang                 : ${totalCabang}`);
    console.log(`Total Harga Koefisien Cabang : ${totalHargaKoef}`);
    for (const s of activeStats) {
      console.log(`  - ${s.kategoriKomponen} (isActive=${s.isActive}): ${s._count._all}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Gagal menjalankan import Master Survei Nasional:", err);
  process.exit(1);
});
