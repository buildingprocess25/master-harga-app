import prisma from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";
import { DomainError, type Tx } from "@/lib/services/transisi-tiket";
import { buildPaginationMeta } from "@/lib/pagination";
import {
  hitungDeltaPerubahanHarga,
  ringkasRiwayatHarga,
  tentukanArahTrend,
  type EntitasRiwayatHargaKey,
  type EntriRiwayatHargaItem,
  type RingkasanRiwayatHarga,
} from "@/lib/riwayat-harga-util";

export interface CatatRiwayatHargaInput {
  entitas: EntitasRiwayatHargaKey;
  masterKoefisienId?: string | null;
  masterHargaKoefisienCabangId?: string | null;
  masterHargaCabangId?: string | null;
  masterHargaWilayahId?: string | null;
  hargaSebelum: number | null;
  hargaSesudah: number;
  sumberPerubahan: string;
  catatan?: string | null;
  pengajuanHargaId?: string | null;
  diubahOlehId?: string | null;
}

/**
 * Mencatat riwayat perubahan harga jika nilai harga benar-benar berubah
 * (atau entri perdana ketika `hargaSebelum === null`).
 */
export async function catatRiwayatPerubahanHarga(
  tx: Tx | typeof prisma,
  input: CatatRiwayatHargaInput
) {
  const delta = hitungDeltaPerubahanHarga(input.hargaSebelum, input.hargaSesudah);
  if (!delta.berubah) {
    return null;
  }

  return tx.riwayatPerubahanHarga.create({
    data: {
      entitas: input.entitas,
      masterKoefisienId: input.masterKoefisienId ?? null,
      masterHargaKoefisienCabangId: input.masterHargaKoefisienCabangId ?? null,
      masterHargaCabangId: input.masterHargaCabangId ?? null,
      masterHargaWilayahId: input.masterHargaWilayahId ?? null,
      hargaSebelum:
        delta.hargaSebelum === null ? null : new Prisma.Decimal(delta.hargaSebelum),
      hargaSesudah: new Prisma.Decimal(delta.hargaSesudah),
      selisihNominal: new Prisma.Decimal(delta.selisihNominal),
      selisihPersen: new Prisma.Decimal(delta.selisihPersen),
      sumberPerubahan: input.sumberPerubahan,
      catatan: input.catatan ?? null,
      pengajuanHargaId: input.pengajuanHargaId ?? null,
      diubahOlehId: input.diubahOlehId ?? null,
    },
  });
}

function kelompokkanRingkasan(
  rows: Array<{
    targetId: string | null;
    hargaSebelum: Prisma.Decimal | null;
    hargaSesudah: Prisma.Decimal;
    selisihNominal: Prisma.Decimal;
    selisihPersen: Prisma.Decimal;
    createdAt: Date;
  }>
): Map<string, RingkasanRiwayatHarga> {
  const grouped = new Map<
    string,
    Array<{
      hargaSebelum: number | null;
      hargaSesudah: number;
      selisihNominal: number;
      selisihPersen: number;
      createdAt: Date;
    }>
  >();

  for (const row of rows) {
    if (!row.targetId) continue;
    let bucket = grouped.get(row.targetId);
    if (!bucket) {
      bucket = [];
      grouped.set(row.targetId, bucket);
    }
    bucket.push({
      hargaSebelum: row.hargaSebelum?.toNumber() ?? null,
      hargaSesudah: row.hargaSesudah.toNumber(),
      selisihNominal: row.selisihNominal.toNumber(),
      selisihPersen: row.selisihPersen.toNumber(),
      createdAt: row.createdAt,
    });
  }

  const result = new Map<string, RingkasanRiwayatHarga>();
  for (const [id, list] of grouped.entries()) {
    result.set(id, ringkasRiwayatHarga(list));
  }
  return result;
}

export async function getRingkasanRiwayatByKoefisienIds(
  ids: string[]
): Promise<Map<string, RingkasanRiwayatHarga>> {
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  if (uniqueIds.length === 0) return new Map();

  const rows = await prisma.riwayatPerubahanHarga.findMany({
    where: {
      entitas: "MASTER_KOEFISIEN",
      masterKoefisienId: { in: uniqueIds },
    },
    orderBy: { createdAt: "asc" },
    select: {
      masterKoefisienId: true,
      hargaSebelum: true,
      hargaSesudah: true,
      selisihNominal: true,
      selisihPersen: true,
      createdAt: true,
    },
  });

  return kelompokkanRingkasan(
    rows.map((r) => ({
      targetId: r.masterKoefisienId,
      hargaSebelum: r.hargaSebelum,
      hargaSesudah: r.hargaSesudah,
      selisihNominal: r.selisihNominal,
      selisihPersen: r.selisihPersen,
      createdAt: r.createdAt,
    }))
  );
}

export async function getRingkasanRiwayatByKoefisienCabangIds(
  ids: string[]
): Promise<Map<string, RingkasanRiwayatHarga>> {
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  if (uniqueIds.length === 0) return new Map();

  const rows = await prisma.riwayatPerubahanHarga.findMany({
    where: {
      entitas: "HARGA_KOEFISIEN_CABANG",
      masterHargaKoefisienCabangId: { in: uniqueIds },
    },
    orderBy: { createdAt: "asc" },
    select: {
      masterHargaKoefisienCabangId: true,
      hargaSebelum: true,
      hargaSesudah: true,
      selisihNominal: true,
      selisihPersen: true,
      createdAt: true,
    },
  });

  return kelompokkanRingkasan(
    rows.map((r) => ({
      targetId: r.masterHargaKoefisienCabangId,
      hargaSebelum: r.hargaSebelum,
      hargaSesudah: r.hargaSesudah,
      selisihNominal: r.selisihNominal,
      selisihPersen: r.selisihPersen,
      createdAt: r.createdAt,
    }))
  );
}

export async function getRingkasanRiwayatByHargaCabangIds(
  ids: string[]
): Promise<Map<string, RingkasanRiwayatHarga>> {
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  if (uniqueIds.length === 0) return new Map();

  const rows = await prisma.riwayatPerubahanHarga.findMany({
    where: {
      entitas: "HARGA_CABANG",
      masterHargaCabangId: { in: uniqueIds },
    },
    orderBy: { createdAt: "asc" },
    select: {
      masterHargaCabangId: true,
      hargaSebelum: true,
      hargaSesudah: true,
      selisihNominal: true,
      selisihPersen: true,
      createdAt: true,
    },
  });

  return kelompokkanRingkasan(
    rows.map((r) => ({
      targetId: r.masterHargaCabangId,
      hargaSebelum: r.hargaSebelum,
      hargaSesudah: r.hargaSesudah,
      selisihNominal: r.selisihNominal,
      selisihPersen: r.selisihPersen,
      createdAt: r.createdAt,
    }))
  );
}

export async function getRingkasanRiwayatByHargaWilayahIds(
  ids: string[]
): Promise<Map<string, RingkasanRiwayatHarga>> {
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  if (uniqueIds.length === 0) return new Map();

  const rows = await prisma.riwayatPerubahanHarga.findMany({
    where: {
      entitas: "HARGA_WILAYAH",
      masterHargaWilayahId: { in: uniqueIds },
    },
    orderBy: { createdAt: "asc" },
    select: {
      masterHargaWilayahId: true,
      hargaSebelum: true,
      hargaSesudah: true,
      selisihNominal: true,
      selisihPersen: true,
      createdAt: true,
    },
  });

  return kelompokkanRingkasan(
    rows.map((r) => ({
      targetId: r.masterHargaWilayahId,
      hargaSebelum: r.hargaSebelum,
      hargaSesudah: r.hargaSesudah,
      selisihNominal: r.selisihNominal,
      selisihPersen: r.selisihPersen,
      createdAt: r.createdAt,
    }))
  );
}

export interface DetailRiwayatHargaResult {
  entitas: EntitasRiwayatHargaKey;
  targetId: string;
  judul: string;
  subjudul: string;
  satuan: string;
  hargaSaatIni: number | null;
  ringkasan: RingkasanRiwayatHarga;
  items: EntriRiwayatHargaItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export async function getDetailRiwayatHarga(params: {
  entitas: EntitasRiwayatHargaKey;
  targetId: string;
  allowedCabangIds?: string[];
  page?: number;
  limit?: number;
}): Promise<DetailRiwayatHargaResult> {
  const { entitas, targetId, allowedCabangIds, page = 1, limit = 20 } = params;

  let judul = "";
  let subjudul = "";
  let satuan = "";
  let hargaSaatIni: number | null = null;
  let where: Prisma.RiwayatPerubahanHargaWhereInput;

  if (entitas === "MASTER_KOEFISIEN") {
    const koef = await prisma.masterKoefisien.findUnique({
      where: { id: targetId },
      select: {
        id: true,
        namaKomponen: true,
        kategoriKomponen: true,
        satuan: true,
        hargaAcuanDefault: true,
        divisi: { select: { namaDivisi: true } },
      },
    });
    if (!koef) {
      throw new DomainError("Komponen koefisien tidak ditemukan.", 404);
    }
    judul = koef.namaKomponen;
    subjudul = `${koef.kategoriKomponen} · ${koef.divisi.namaDivisi}`;
    satuan = koef.satuan;
    hargaSaatIni = koef.hargaAcuanDefault?.toNumber() ?? null;
    where = { entitas: "MASTER_KOEFISIEN", masterKoefisienId: koef.id };
  } else if (entitas === "HARGA_KOEFISIEN_CABANG") {
    const hkc = await prisma.masterHargaKoefisienCabang.findUnique({
      where: { id: targetId },
      select: {
        id: true,
        cabangId: true,
        hargaAcuan: true,
        cabang: { select: { namaCabang: true } },
        masterKoefisien: {
          select: {
            namaKomponen: true,
            kategoriKomponen: true,
            satuan: true,
            divisi: { select: { namaDivisi: true } },
          },
        },
      },
    });
    if (!hkc) {
      throw new DomainError("Data harga acuan komponen cabang tidak ditemukan.", 404);
    }
    if (allowedCabangIds && !allowedCabangIds.includes(hkc.cabangId)) {
      throw new DomainError("Anda tidak memiliki akses ke cabang ini.", 403);
    }
    judul = hkc.masterKoefisien.namaKomponen;
    subjudul = `${hkc.cabang.namaCabang} · ${hkc.masterKoefisien.kategoriKomponen} · ${hkc.masterKoefisien.divisi.namaDivisi}`;
    satuan = hkc.masterKoefisien.satuan;
    hargaSaatIni = hkc.hargaAcuan.toNumber();
    where = { entitas: "HARGA_KOEFISIEN_CABANG", masterHargaKoefisienCabangId: hkc.id };
  } else if (entitas === "HARGA_CABANG") {
    const hc = await prisma.masterHargaCabang.findUnique({
      where: { id: targetId },
      select: {
        id: true,
        cabangId: true,
        hargaFinalInduk: true,
        masterItem: { select: { namaItem: true, kodeItem: true, satuan: true } },
        cabang: { select: { namaCabang: true } },
        divisi: { select: { namaDivisi: true } },
      },
    });
    if (!hc) {
      throw new DomainError("Data harga cabang tidak ditemukan.", 404);
    }
    if (allowedCabangIds && !allowedCabangIds.includes(hc.cabangId)) {
      throw new DomainError("Anda tidak memiliki akses ke cabang ini.", 403);
    }
    judul = `${hc.masterItem.namaItem} (${hc.masterItem.kodeItem})`;
    subjudul = `${hc.cabang.namaCabang} · Induk Cabang · ${hc.divisi.namaDivisi}`;
    satuan = hc.masterItem.satuan;
    hargaSaatIni = hc.hargaFinalInduk.toNumber();
    where = { entitas: "HARGA_CABANG", masterHargaCabangId: hc.id };
  } else {
    const hw = await prisma.masterHargaWilayah.findUnique({
      where: { id: targetId },
      select: {
        id: true,
        hargaFinalWilayah: true,
        wilayahCabang: { select: { namaWilayah: true } },
        masterHargaCabang: {
          select: {
            cabangId: true,
            cabang: { select: { namaCabang: true } },
            divisi: { select: { namaDivisi: true } },
            masterItem: { select: { namaItem: true, kodeItem: true, satuan: true } },
          },
        },
      },
    });
    if (!hw) {
      throw new DomainError("Data harga wilayah tidak ditemukan.", 404);
    }
    if (
      allowedCabangIds &&
      !allowedCabangIds.includes(hw.masterHargaCabang.cabangId)
    ) {
      throw new DomainError("Anda tidak memiliki akses ke cabang ini.", 403);
    }
    judul = `${hw.masterHargaCabang.masterItem.namaItem} (${hw.masterHargaCabang.masterItem.kodeItem})`;
    subjudul = `${hw.masterHargaCabang.cabang.namaCabang} · Wilayah ${hw.wilayahCabang.namaWilayah} · ${hw.masterHargaCabang.divisi.namaDivisi}`;
    satuan = hw.masterHargaCabang.masterItem.satuan;
    hargaSaatIni = hw.hargaFinalWilayah.toNumber();
    where = { entitas: "HARGA_WILAYAH", masterHargaWilayahId: hw.id };
  }

  const [total, latestRow, oldestRow] = await Promise.all([
    prisma.riwayatPerubahanHarga.count({ where }),
    prisma.riwayatPerubahanHarga.findFirst({
      where,
      orderBy: { createdAt: "desc" },
      select: {
        hargaSebelum: true,
        hargaSesudah: true,
        selisihNominal: true,
        selisihPersen: true,
        createdAt: true,
      },
    }),
    prisma.riwayatPerubahanHarga.findFirst({
      where,
      orderBy: { createdAt: "asc" },
      select: {
        hargaSebelum: true,
        hargaSesudah: true,
      },
    }),
  ]);

  const meta = buildPaginationMeta(page, Math.min(100, Math.max(1, limit)), total);

  const rows = await prisma.riwayatPerubahanHarga.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: meta.skip,
    take: meta.limit,
    include: {
      pengajuanHarga: { select: { nomorTiket: true } },
      diubahOleh: { select: { fullName: true } },
    },
  });

  const items: EntriRiwayatHargaItem[] = rows.map((r) => {
    const hargaSebelum = r.hargaSebelum?.toNumber() ?? null;
    const hargaSesudah = r.hargaSesudah.toNumber();
    const selisihNominal = r.selisihNominal.toNumber();
    const selisihPersen = r.selisihPersen.toNumber();
    return {
      id: r.id,
      entitas: r.entitas as EntitasRiwayatHargaKey,
      hargaSebelum,
      hargaSesudah,
      selisihNominal,
      selisihPersen,
      arahTrend: tentukanArahTrend(hargaSebelum, selisihNominal),
      sumberPerubahan: r.sumberPerubahan,
      catatan: r.catatan,
      nomorTiket: r.pengajuanHarga?.nomorTiket ?? null,
      diubahOlehNama: r.diubahOleh?.fullName ?? null,
      createdAt: r.createdAt.toISOString(),
    };
  });

  const ringkasan: RingkasanRiwayatHarga = latestRow
    ? {
        totalPerubahan: total,
        hargaAwal:
          oldestRow?.hargaSebelum?.toNumber() ??
          oldestRow?.hargaSesudah.toNumber() ??
          null,
        hargaSebelumnya: latestRow.hargaSebelum?.toNumber() ?? null,
        hargaSaatIni: latestRow.hargaSesudah.toNumber(),
        selisihNominalTerakhir: latestRow.selisihNominal.toNumber(),
        selisihPersenTerakhir: latestRow.selisihPersen.toNumber(),
        arahTrend: tentukanArahTrend(
          latestRow.hargaSebelum?.toNumber() ?? null,
          latestRow.selisihNominal.toNumber()
        ),
        terakhirDiubah: latestRow.createdAt.toISOString(),
      }
    : {
        totalPerubahan: 0,
        hargaAwal: null,
        hargaSebelumnya: null,
        hargaSaatIni: null,
        selisihNominalTerakhir: 0,
        selisihPersenTerakhir: 0,
        arahTrend: "TETAP",
        terakhirDiubah: null,
      };

  return {
    entitas,
    targetId,
    judul,
    subjudul,
    satuan,
    hargaSaatIni,
    ringkasan,
    items,
    pagination: {
      page: meta.page,
      limit: meta.limit,
      total: meta.total,
      totalPages: meta.totalPages,
    },
  };
}
