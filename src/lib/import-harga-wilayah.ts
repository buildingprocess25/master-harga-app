/**
 * Helper murni (tanpa koneksi database) untuk parsing & validasi kontrak CSV
 * import harga khusus wilayah dari tim Control (Phase R5).
 */

export const KOLOM_TEMPLATE_HARGA_WILAYAH = [
  "kode_cabang",
  "nama_wilayah",
  "kode_item",
  "kode_divisi",
  "harga_wilayah",
  "berlaku_sejak",
  "catatan",
] as const;

export interface BarisImportHargaWilayah {
  nomorBaris: number;
  kodeCabang: string;
  namaWilayah: string;
  kodeItem?: string;
  kodeMaster?: string;
  kodeDivisi: string;
  hargaWilayah: number;
  berlakuSejak: string;
  catatan: string;
}

export interface ErrorBarisImport {
  nomorBaris: number;
  pesan: string;
}

export interface HasilParseCsvWilayah {
  delimiter: ";" | ",";
  validRows: BarisImportHargaWilayah[];
  errors: ErrorBarisImport[];
}

/** Mengubah teks harga format Indonesia/internasional ("Rp 225.000", "225.000,50", "225000") menjadi angka > 0. */
export function parseAngkaHarga(raw: string): number | null {
  const cleaned = raw
    .trim()
    .replace(/^rp\.?\s*/i, "")
    .replace(/\s+/g, "");
  if (!cleaned) return null;

  let normalized = cleaned;
  const hasComma = normalized.includes(",");
  const hasDot = normalized.includes(".");

  if (hasComma && hasDot) {
    // Contoh: "225.000,50" -> hapus titik ribuan, ganti koma desimal ke titik
    if (normalized.lastIndexOf(",") > normalized.lastIndexOf(".")) {
      normalized = normalized.replace(/\./g, "").replace(",", ".");
    } else {
      // Contoh: "225,000.50"
      normalized = normalized.replace(/,/g, "");
    }
  } else if (hasComma) {
    const parts = normalized.split(",");
    if (parts.length === 2 && parts[1].length <= 2) {
      normalized = `${parts[0]}.${parts[1]}`;
    } else {
      normalized = normalized.replace(/,/g, "");
    }
  } else if (hasDot) {
    const dotGroups = normalized.split(".");
    const isThousandsPattern =
      dotGroups.length > 2 ||
      (dotGroups.length === 2 && dotGroups[1].length === 3);
    if (isThousandsPattern) {
      normalized = normalized.replace(/\./g, "");
    }
  }

  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  const num = Number(normalized);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 100) / 100;
}

/** Validasi dan normalisasi tanggal `YYYY-MM-DD`, `DD/MM/YYYY`, atau `DD-MM-YYYY`. */
export function parseTanggalImport(
  raw: string,
  fallbackIsoDate = new Date().toISOString().slice(0, 10)
): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return fallbackIsoDate;

  let year: number;
  let month: number;
  let day: number;

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  const dmyMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(trimmed);

  if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
  } else if (dmyMatch) {
    day = Number(dmyMatch[1]);
    month = Number(dmyMatch[2]);
    year = Number(dmyMatch[3]);
  } else {
    return null;
  }

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dateObj = new Date(Date.UTC(year, month - 1, day));
  if (
    dateObj.getUTCFullYear() !== year ||
    dateObj.getUTCMonth() !== month - 1 ||
    dateObj.getUTCDate() !== day
  ) {
    return null;
  }

  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Membuat kode wilayah deterministik yang aman dipakai untuk upsert berulang. */
export function buatKodeWilayahStabil(
  kodeCabang: string,
  namaWilayah: string
): string {
  const cabSlug = kodeCabang
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "");
  const wilSlug = namaWilayah
    .trim()
    .toUpperCase()
    .replace(/^WILAYAH\s+/i, "")
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const base = `WIL-${cabSlug || "CAB"}-${wilSlug || "UMUM"}`;
  return base.slice(0, 40);
}

/** Menghitung selisih rupiah dan persentase harga wilayah terhadap harga induk cabang. */
export function hitungSelisihWilayah(
  hargaWilayah: number,
  hargaInduk: number
): { selisihRp: number; selisihPersen: number } {
  const selisihRp = Math.round((hargaWilayah - hargaInduk) * 100) / 100;
  const selisihPersen =
    hargaInduk > 0
      ? Math.round(((hargaWilayah - hargaInduk) / hargaInduk) * 10000) / 100
      : 0;
  return { selisihRp, selisihPersen };
}

function parseCsvRecords(content: string, delimiter: ";" | ","): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];

    if (inQuotes) {
      if (ch === '"') {
        if (content[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && content[i + 1] === "\n") i += 1;
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }

  return rows;
}

/** Mem-parsing & memvalidasi CSV template Control untuk harga per wilayah. */
export function parseCsvHargaWilayah(
  csvContent: string,
  options?: { defaultDate?: string }
): HasilParseCsvWilayah {
  const cleanContent = csvContent.replace(/^\uFEFF/, "");
  const firstLine = cleanContent.split(/\r?\n/, 1)[0] ?? "";
  const semiCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const delimiter: ";" | "," = semiCount >= commaCount ? ";" : ",";

  const rawRows = parseCsvRecords(cleanContent, delimiter);
  const validRows: BarisImportHargaWilayah[] = [];
  const errors: ErrorBarisImport[] = [];

  if (rawRows.length === 0 || rawRows[0].every((c) => !c)) {
    return {
      delimiter,
      validRows,
      errors: [{ nomorBaris: 1, pesan: "File CSV kosong atau header tidak ditemukan." }],
    };
  }

  const headers = rawRows[0].map((h) =>
    h.trim().toLowerCase().replace(/[\s-]+/g, "_")
  );
  const headerIdx = new Map<string, number>();
  headers.forEach((h, i) => {
    if (h && !headerIdx.has(h)) headerIdx.set(h, i);
  });

  const missingBase = (
    ["kode_cabang", "nama_wilayah", "kode_divisi", "harga_wilayah"] as const
  ).filter((col) => !headerIdx.has(col));

  const hasKodeItemCol = headerIdx.has("kode_item") || headerIdx.has("kode_master");
  if (missingBase.length > 0 || !hasKodeItemCol) {
    const missingCols = [
      ...missingBase,
      ...(!hasKodeItemCol ? ["kode_item (atau kode_master)"] : []),
    ];
    return {
      delimiter,
      validRows,
      errors: [
        {
          nomorBaris: 1,
          pesan: `Kolom wajib belum lengkap: ${missingCols.join(", ")}.`,
        },
      ],
    };
  }

  const ambilKol = (cells: string[], col: string): string => {
    const idx = headerIdx.get(col);
    return idx !== undefined ? (cells[idx] ?? "").trim() : "";
  };

  for (let i = 1; i < rawRows.length; i++) {
    const cells = rawRows[i];
    const nomorBaris = i + 1;
    if (cells.every((c) => !c)) continue;

    const kodeCabang = ambilKol(cells, "kode_cabang").toUpperCase();
    const namaWilayah = ambilKol(cells, "nama_wilayah");
    const kodeItemRaw = ambilKol(cells, "kode_item").toUpperCase();
    const kodeMasterRaw = ambilKol(cells, "kode_master").toUpperCase();
    const kodeDivisi = ambilKol(cells, "kode_divisi").toUpperCase();
    const hargaRaw = ambilKol(cells, "harga_wilayah");
    const tanggalRaw = ambilKol(cells, "berlaku_sejak");
    const catatan = ambilKol(cells, "catatan");

    if (!kodeCabang) {
      errors.push({ nomorBaris, pesan: "Kolom kode_cabang kosong." });
      continue;
    }
    if (!namaWilayah) {
      errors.push({ nomorBaris, pesan: "Kolom nama_wilayah kosong." });
      continue;
    }
    if (!kodeItemRaw && !kodeMasterRaw) {
      errors.push({
        nomorBaris,
        pesan: "Isi kode_item atau kode_master.",
      });
      continue;
    }
    if (!kodeDivisi) {
      errors.push({ nomorBaris, pesan: "Kolom kode_divisi kosong." });
      continue;
    }

    const hargaWilayah = parseAngkaHarga(hargaRaw);
    if (hargaWilayah === null) {
      errors.push({
        nomorBaris,
        pesan: `Format harga_wilayah tidak valid ("${hargaRaw}").`,
      });
      continue;
    }

    const berlakuSejak = parseTanggalImport(tanggalRaw, options?.defaultDate);
    if (!berlakuSejak) {
      errors.push({
        nomorBaris,
        pesan: `Format berlaku_sejak tidak valid ("${tanggalRaw}"). Gunakan YYYY-MM-DD atau DD/MM/YYYY.`,
      });
      continue;
    }

    validRows.push({
      nomorBaris,
      kodeCabang,
      namaWilayah,
      ...(kodeItemRaw ? { kodeItem: kodeItemRaw } : {}),
      ...(kodeMasterRaw ? { kodeMaster: kodeMasterRaw } : {}),
      kodeDivisi,
      hargaWilayah,
      berlakuSejak,
      catatan,
    });
  }

  return { delimiter, validRows, errors };
}
