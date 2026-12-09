/**
 * Utilitas murni (tanpa koneksi DB) untuk penentuan harga acuan rilis
 * komponen survei per cabang dan ringkasan rentang harga lintas cabang.
 */

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Menentukan harga acuan final komponen pada saat tiket RELEASED:
 * memprioritaskan `hargaAcuanSatuan` pada Rincian AHSP (mengakomodasi
 * penyesuaian S&B / negosiasi), dan fallback ke rata-rata survei toko bila <= 0.
 */
export function pilihHargaAcuanRilisKomponen(
  hargaAcuanSatuan: number,
  surveiHargaList: number[]
): number {
  const finalRounded = round2(hargaAcuanSatuan);
  if (Number.isFinite(finalRounded) && finalRounded > 0) {
    return finalRounded;
  }

  const validSurvei = surveiHargaList.filter((v) => Number.isFinite(v) && v > 0);
  if (validSurvei.length === 0) return 0;

  const avg = validSurvei.reduce((acc, v) => acc + v, 0) / validSurvei.length;
  return round2(avg);
}

/**
 * Meringkas daftar harga acuan per cabang untuk satu komponen di Master Survei:
 * jumlah cabang rilis beserta harga minimum dan maksimum lintas cabang.
 */
export function ringkasHargaKomponenPerCabang(
  entries: Array<{ cabangId: string; hargaAcuan: number }>
): {
  jumlahCabang: number;
  minHarga: number | null;
  maxHarga: number | null;
} {
  const cabangSet = new Set<string>();
  let minHarga = Number.POSITIVE_INFINITY;
  let maxHarga = Number.NEGATIVE_INFINITY;

  for (const entry of entries) {
    if (!Number.isFinite(entry.hargaAcuan) || entry.hargaAcuan <= 0) continue;
    cabangSet.add(entry.cabangId);
    if (entry.hargaAcuan < minHarga) minHarga = entry.hargaAcuan;
    if (entry.hargaAcuan > maxHarga) maxHarga = entry.hargaAcuan;
  }

  if (cabangSet.size === 0) {
    return { jumlahCabang: 0, minHarga: null, maxHarga: null };
  }

  return {
    jumlahCabang: cabangSet.size,
    minHarga: Number.isFinite(minHarga) ? minHarga : null,
    maxHarga: Number.isFinite(maxHarga) ? maxHarga : null,
  };
}
