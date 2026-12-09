/**
 * Helper murni (tanpa koneksi database) untuk menyusun Tabel Matriks
 * Perbandingan Harga Lintas Cabang & Wilayah (baris = Item Pekerjaan,
 * kolom = Induk Cabang berdampingan dengan Wilayahnya dalam 1 baris header)
 * beserta ekspor CSV siap buka di Microsoft Excel.
 */

export interface WilayahKolom {
  wilayahCabangId: string;
  kodeWilayah: string;
  namaWilayah: string;
  cabangId: string;
  namaCabang: string;
}

export interface CabangKolom {
  id: string;
  kodeCabang: string;
  namaCabang: string;
  regional: string;
  wilayahList?: WilayahKolom[];
}

export type KolomTampilanMatriks =
  | { tipe: "INDUK"; key: string; cabang: CabangKolom }
  | { tipe: "WILAYAH"; key: string; cabang: CabangKolom; wilayah: WilayahKolom };

export interface WilayahRingkasSel {
  id: string;
  wilayahCabangId?: string;
  namaWilayah: string;
  kodeWilayah: string;
  harga: number;
  selisihRp: number;
  selisihPersen: number;
}

export interface SelMatriksCabang {
  hargaCabangId: string;
  cabangId: string;
  harga: number;
  marginPersen?: number;
  berlakuSejak: string;
  nomorTiket: string | null;
  jumlahWilayah: number;
  wilayahList: WilayahRingkasSel[];
}

export interface BarisMatriksItem {
  masterItemId: string;
  kodeItem: string;
  kodeMaster: string;
  kelompokKode: "SIP" | "ME";
  namaItem: string;
  spesifikasi: string;
  kategori: string;
  satuan: string;
  lokasi: string;
  minHarga: number | null;
  maksHarga: number | null;
  selisihPersen: number | null;
  jumlahCabangTerisi: number;
  selByCabang: Record<string, SelMatriksCabang>;
}

export interface InputItemMatriks {
  id: string;
  kodeItem: string;
  kodeMaster: string;
  namaItem: string;
  kategori: string;
  satuan: string;
  lokasi: string;
  jenisCor?: string | null;
  merk?: string | null;
  ukuran?: string | null;
  tipe?: string | null;
  warna?: string | null;
}

export interface InputSlotMatriks {
  hargaCabangId: string;
  masterItemId: string;
  cabangId: string;
  harga: number;
  marginPersen: number;
  berlakuSejak: string;
  nomorTiket: string | null;
  wilayahList: WilayahRingkasSel[];
}

export interface MatriksPerbandinganData {
  columns: CabangKolom[];
  rows: BarisMatriksItem[];
}

/**
 * Menyusun urutan kolom matriks 1-baris: setiap Induk Cabang langsung diikuti
 * oleh kolom-kolom Wilayah aktif miliknya secara bersebelahan.
 */
export function bangunKolomTampilanMatriks(
  columns: CabangKolom[],
  tampilkanWilayah = true
): KolomTampilanMatriks[] {
  const result: KolomTampilanMatriks[] = [];
  for (const cabang of columns) {
    result.push({
      tipe: "INDUK",
      key: `induk:${cabang.id}`,
      cabang,
    });
    if (tampilkanWilayah && cabang.wilayahList && cabang.wilayahList.length > 0) {
      const sortedWil = [...cabang.wilayahList].sort((a, b) =>
        a.namaWilayah.localeCompare(b.namaWilayah, "id-ID")
      );
      for (const wilayah of sortedWil) {
        result.push({
          tipe: "WILAYAH",
          key: `wilayah:${wilayah.wilayahCabangId || wilayah.kodeWilayah}`,
          cabang,
          wilayah,
        });
      }
    }
  }
  return result;
}

/**
 * Mengubah daftar item master + daftar cabang + slot harga aktif per cabang
 * menjadi matriks pivot 2 dimensi lengkap dengan ringkasan disparitas min/maks
 * dan daftar wilayah aktif per cabang.
 */
export function bangunMatriksPerbandingan({
  items,
  columns,
  slots,
  includeMargin = false,
}: {
  items: InputItemMatriks[];
  columns: CabangKolom[];
  slots: InputSlotMatriks[];
  includeMargin?: boolean;
}): MatriksPerbandinganData {
  const sortedBaseColumns = [...columns].sort((a, b) =>
    a.namaCabang.localeCompare(b.namaCabang, "id-ID")
  );
  const validCabangIds = new Set(sortedBaseColumns.map((c) => c.id));

  // Kumpulkan wilayah dari slots sebagai fallback bila caller tidak mengisi col.wilayahList
  const wilayahByCabangFromSlots = new Map<string, Map<string, WilayahKolom>>();
  const cabangNameMap = new Map(sortedBaseColumns.map((c) => [c.id, c.namaCabang]));

  const slotsByItem = new Map<string, InputSlotMatriks[]>();
  for (const s of slots) {
    if (!validCabangIds.has(s.cabangId)) continue;
    const list = slotsByItem.get(s.masterItemId);
    if (list) {
      list.push(s);
    } else {
      slotsByItem.set(s.masterItemId, [s]);
    }

    if (s.wilayahList.length > 0) {
      let mapCab = wilayahByCabangFromSlots.get(s.cabangId);
      if (!mapCab) {
        mapCab = new Map();
        wilayahByCabangFromSlots.set(s.cabangId, mapCab);
      }
      for (const w of s.wilayahList) {
        const wKey = w.wilayahCabangId || w.kodeWilayah;
        if (!mapCab.has(wKey)) {
          mapCab.set(wKey, {
            wilayahCabangId: wKey,
            kodeWilayah: w.kodeWilayah,
            namaWilayah: w.namaWilayah,
            cabangId: s.cabangId,
            namaCabang: cabangNameMap.get(s.cabangId) ?? "",
          });
        }
      }
    }
  }

  const sortedColumns: CabangKolom[] = sortedBaseColumns.map((col) => {
    const rawWilayah =
      col.wilayahList ?? Array.from(wilayahByCabangFromSlots.get(col.id)?.values() ?? []);
    const sortedWilayah = [...rawWilayah].sort((a, b) =>
      a.namaWilayah.localeCompare(b.namaWilayah, "id-ID")
    );
    return {
      ...col,
      wilayahList: sortedWilayah,
    };
  });

  const rows: BarisMatriksItem[] = items.map((item) => {
    const itemSlots = slotsByItem.get(item.id) ?? [];
    const selByCabang: Record<string, SelMatriksCabang> = {};

    let minHarga = Number.POSITIVE_INFINITY;
    let maksHarga = Number.NEGATIVE_INFINITY;
    let jumlahCabangTerisi = 0;

    for (const s of itemSlots) {
      if (selByCabang[s.cabangId]) continue;

      const sel: SelMatriksCabang = {
        hargaCabangId: s.hargaCabangId,
        cabangId: s.cabangId,
        harga: s.harga,
        ...(includeMargin ? { marginPersen: s.marginPersen } : {}),
        berlakuSejak: s.berlakuSejak,
        nomorTiket: s.nomorTiket,
        jumlahWilayah: s.wilayahList.length,
        wilayahList: s.wilayahList,
      };
      selByCabang[s.cabangId] = sel;

      jumlahCabangTerisi += 1;
      if (s.harga < minHarga) minHarga = s.harga;
      if (s.harga > maksHarga) maksHarga = s.harga;
    }

    const resolvedMin =
      jumlahCabangTerisi > 0 && Number.isFinite(minHarga) ? minHarga : null;
    const resolvedMax =
      jumlahCabangTerisi > 0 && Number.isFinite(maksHarga) ? maksHarga : null;

    let selisihPersen: number | null = null;
    if (
      jumlahCabangTerisi >= 2 &&
      resolvedMin !== null &&
      resolvedMax !== null &&
      resolvedMin > 0
    ) {
      selisihPersen =
        Math.round(((resolvedMax - resolvedMin) / resolvedMin) * 1000) / 10;
    }

    const spesifikasi = [
      item.jenisCor,
      item.merk,
      item.ukuran,
      item.tipe,
      item.warna,
    ]
      .filter(Boolean)
      .join(", ");

    return {
      masterItemId: item.id,
      kodeItem: item.kodeItem,
      kodeMaster: item.kodeMaster,
      kelompokKode: item.kodeItem.toUpperCase().startsWith("ME-")
        ? "ME"
        : "SIP",
      namaItem: item.namaItem,
      spesifikasi,
      kategori: item.kategori,
      satuan: item.satuan,
      lokasi: item.lokasi,
      minHarga: resolvedMin,
      maksHarga: resolvedMax,
      selisihPersen,
      jumlahCabangTerisi,
      selByCabang,
    };
  });

  return {
    columns: sortedColumns,
    rows,
  };
}

/** Escape sel CSV dan cegah formula injection pada teks (=, +, -, @). */
function escapeCsvSel(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return String(v).replace(".", ",");
  let s = v;
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Mencocokkan entri wilayah pada sebuah sel berdasarkan ID atau kode wilayah. */
export function cariHargaWilayahDiSel(
  sel: SelMatriksCabang | undefined,
  wilayah: WilayahKolom
): WilayahRingkasSel | undefined {
  if (!sel) return undefined;
  return sel.wilayahList.find(
    (w) =>
      (w.wilayahCabangId && w.wilayahCabangId === wilayah.wilayahCabangId) ||
      w.kodeWilayah === wilayah.kodeWilayah
  );
}

/**
 * Menyusun berkas CSV UTF-8 BOM berpemisah titik koma (`;`) untuk format
 * matriks pivot lintas cabang & wilayah tanpa mengekspor kolom margin.
 */
export function bangunCsvMatriks({
  columns,
  rows,
  tampilkanWilayah = true,
  terpotong = false,
  batasEkspor = 2000,
}: {
  columns: CabangKolom[];
  rows: BarisMatriksItem[];
  tampilkanWilayah?: boolean;
  terpotong?: boolean;
  batasEkspor?: number;
}): string {
  const displayCols = bangunKolomTampilanMatriks(columns, tampilkanWilayah);

  const header = [
    "No",
    "Kode Item",
    "Item Pekerjaan",
    "Spesifikasi",
    "Kategori",
    "Satuan",
    ...displayCols.map((col) =>
      col.tipe === "INDUK"
        ? col.cabang.namaCabang
        : `${col.cabang.namaCabang} - ${col.wilayah.namaWilayah}`
    ),
    "Terendah (Rp)",
    "Tertinggi (Rp)",
    "Selisih (%)",
  ];

  const dataRows: (string | number | null)[][] = rows.map((row, idx) => [
    idx + 1,
    row.kodeItem,
    row.namaItem,
    row.spesifikasi,
    row.kategori,
    row.satuan,
    ...displayCols.map((col) => {
      const sel = row.selByCabang[col.cabang.id];
      if (col.tipe === "INDUK") {
        return sel ? sel.harga : "";
      }
      const wil = cariHargaWilayahDiSel(sel, col.wilayah);
      return wil ? wil.harga : "";
    }),
    row.minHarga ?? "",
    row.maksHarga ?? "",
    row.selisihPersen ?? "",
  ]);

  if (terpotong) {
    dataRows.push([
      `Data dipotong pada ${batasEkspor} item. Persempit filter untuk ekspor lengkap.`,
    ]);
  }

  return (
    "\uFEFF" +
    [header, ...dataRows]
      .map((line) => line.map(escapeCsvSel).join(";"))
      .join("\r\n")
  );
}
