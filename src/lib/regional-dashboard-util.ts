export const STATUS_PENOLAKAN_KONTRAKTOR = [
  "USULAN_KONTRAKTOR",
  "DITOLAK_KONTRAKTOR",
] as const;

/**
 * Menentukan apakah status tiket merupakan penolakan / usulan banding kontraktor
 * yang perlu segera diketahui Regional Manager (termasuk yang masuk ke evaluasi S&B).
 */
export function isPenolakanKontraktor(status?: string | null): boolean {
  return status === "USULAN_KONTRAKTOR" || status === "DITOLAK_KONTRAKTOR";
}

/**
 * Mengelompokkan tiket pada dashboard Regional Manager menjadi empat kategori:
 * menunggu persetujuan layer regional, penolakan/banding kontraktor, penawaran kuorum berjalan, dan riwayat final.
 */
export function kelompokkanTiketRegional<T extends { status?: string | null }>(
  items: T[]
): {
  approval: T[];
  ditolakKontraktor: T[];
  kuorumAktif: T[];
  riwayat: T[];
  masukSnbCount: number;
  gagalKuorumCount: number;
} {
  const approval: T[] = [];
  const ditolakKontraktor: T[] = [];
  const kuorumAktif: T[] = [];
  const riwayat: T[] = [];
  let masukSnbCount = 0;
  let gagalKuorumCount = 0;

  for (const item of items) {
    if (item.status === "PENDING_REGIONAL_MGR") {
      approval.push(item);
    } else if (item.status === "USULAN_KONTRAKTOR") {
      ditolakKontraktor.push(item);
      masukSnbCount += 1;
    } else if (item.status === "DITOLAK_KONTRAKTOR") {
      ditolakKontraktor.push(item);
      gagalKuorumCount += 1;
    } else if (item.status === "PENDING_KONTRAKTOR") {
      kuorumAktif.push(item);
    } else if (item.status === "RELEASED" || item.status === "DITOLAK") {
      riwayat.push(item);
    }
  }

  return {
    approval,
    ditolakKontraktor,
    kuorumAktif,
    riwayat,
    masukSnbCount,
    gagalKuorumCount,
  };
}

/**
 * Menyusun ringkasan singkat jumlah tiket penolakan kontraktor berdasarkan sub-statusnya.
 */
export function ringkasStatusPenolakan(
  masukSnbCount: number,
  gagalKuorumCount: number
): string {
  const parts: string[] = [];
  if (masukSnbCount > 0) {
    parts.push(`${masukSnbCount} masuk evaluasi S&B`);
  }
  if (gagalKuorumCount > 0) {
    parts.push(`${gagalKuorumCount} gagal kuorum`);
  }
  return parts.join(" · ");
}
