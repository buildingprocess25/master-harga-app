/**
 * Utilitas murni (tanpa koneksi DB) untuk menghitung delta perubahan harga,
 * mengklasifikasikan arah tren, serta meringkas riwayat perubahan harga.
 */

export type EntitasRiwayatHargaKey =
  | "MASTER_KOEFISIEN"
  | "HARGA_KOEFISIEN_CABANG"
  | "HARGA_CABANG"
  | "HARGA_WILAYAH";

export type ArahTrendHarga = "NAIK" | "TURUN" | "TETAP" | "BARU";

export interface DeltaPerubahanHarga {
  berubah: boolean;
  hargaSebelum: number | null;
  hargaSesudah: number;
  selisihNominal: number;
  selisihPersen: number;
  arahTrend: ArahTrendHarga;
}

export interface RingkasanRiwayatHarga {
  totalPerubahan: number;
  hargaAwal: number | null;
  hargaSebelumnya: number | null;
  hargaSaatIni: number | null;
  selisihNominalTerakhir: number;
  selisihPersenTerakhir: number;
  arahTrend: ArahTrendHarga;
  terakhirDiubah: string | null;
}

export interface EntriRiwayatHargaItem {
  id: string;
  entitas: EntitasRiwayatHargaKey;
  hargaSebelum: number | null;
  hargaSesudah: number;
  selisihNominal: number;
  selisihPersen: number;
  arahTrend: ArahTrendHarga;
  sumberPerubahan: string;
  catatan: string | null;
  nomorTiket: string | null;
  diubahOlehNama: string | null;
  createdAt: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Menentukan arah tren dari sebuah entri riwayat harga. */
export function tentukanArahTrend(
  hargaSebelum: number | null | undefined,
  selisihNominal: number
): ArahTrendHarga {
  if (hargaSebelum === null || hargaSebelum === undefined) return "BARU";
  if (selisihNominal > 0) return "NAIK";
  if (selisihNominal < 0) return "TURUN";
  return "TETAP";
}

/**
 * Menghitung selisih nominal, persentase, dan arah tren perubahan harga.
 * Jika harga lama dan baru identik (setelah pembulatan 2 desimal), `berubah = false`
 * agar pemanggil dapat melewati penulisan baris riwayat duplikat.
 */
export function hitungDeltaPerubahanHarga(
  hargaSebelum: number | null | undefined,
  hargaSesudah: number
): DeltaPerubahanHarga {
  const sesudah = round2(hargaSesudah);
  if (hargaSebelum === null || hargaSebelum === undefined) {
    return {
      berubah: true,
      hargaSebelum: null,
      hargaSesudah: sesudah,
      selisihNominal: 0,
      selisihPersen: 0,
      arahTrend: "BARU",
    };
  }

  const sebelum = round2(hargaSebelum);
  const selisihNominal = round2(sesudah - sebelum);

  if (selisihNominal === 0) {
    return {
      berubah: false,
      hargaSebelum: sebelum,
      hargaSesudah: sesudah,
      selisihNominal: 0,
      selisihPersen: 0,
      arahTrend: "TETAP",
    };
  }

  const selisihPersen = sebelum <= 0 ? 0 : round2((selisihNominal / sebelum) * 100);
  const arahTrend: ArahTrendHarga = selisihNominal > 0 ? "NAIK" : "TURUN";

  return {
    berubah: true,
    hargaSebelum: sebelum,
    hargaSesudah: sesudah,
    selisihNominal,
    selisihPersen,
    arahTrend,
  };
}

/**
 * Meringkas daftar entri riwayat menjadi ringkasan metrik tren terbaru.
 * Mengurutkan entri secara kronologis menaik tanpa mengubah array masukan.
 */
export function ringkasRiwayatHarga(
  entries: Array<{
    hargaSebelum: number | null;
    hargaSesudah: number;
    selisihNominal: number;
    selisihPersen: number;
    createdAt: string | Date;
  }>
): RingkasanRiwayatHarga {
  if (entries.length === 0) {
    return {
      totalPerubahan: 0,
      hargaAwal: null,
      hargaSebelumnya: null,
      hargaSaatIni: null,
      selisihNominalTerakhir: 0,
      selisihPersenTerakhir: 0,
      arahTrend: "TETAP",
      terakhirDiubah: null,
    };
  }

  const sorted = [...entries].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
  const first = sorted[0];
  const latest = sorted[sorted.length - 1];
  const arahTrend = tentukanArahTrend(latest.hargaSebelum, latest.selisihNominal);

  return {
    totalPerubahan: sorted.length,
    hargaAwal: first.hargaSebelum ?? first.hargaSesudah,
    hargaSebelumnya: latest.hargaSebelum,
    hargaSaatIni: latest.hargaSesudah,
    selisihNominalTerakhir: round2(latest.selisihNominal),
    selisihPersenTerakhir: round2(latest.selisihPersen),
    arahTrend,
    terakhirDiubah: new Date(latest.createdAt).toISOString(),
  };
}

const SUMBER_LABEL_MAP: Record<string, string> = {
  MASTER_SURVEI: "Master Survei",
  MASTER_KOEFISIEN: "Master Koefisien",
  SURVEI_TOKO: "Survei Toko",
  RILIS_KUORUM: "Rilis Kuorum",
  IMPORT_CONTROL: "Import Control",
};

export function labelSumberPerubahan(sumber: string): string {
  return SUMBER_LABEL_MAP[sumber] ?? sumber;
}
