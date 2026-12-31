import prisma from "@/lib/prisma";
import { CACHE_TAGS, cachedQuery } from "@/lib/cache";
import { DomainError } from "@/lib/services/transisi-tiket";
import { validasiHarga, validasiKoefisien } from "@/lib/services/ahsp-service";
import { catatRiwayatPerubahanHarga } from "@/lib/services/riwayat-harga-service";
import {
  isKategoriSurveiMaterial,
  normalisasiTeksOpsional,
  rakitNamaKomponenMaterial,
} from "@/lib/koefisien-util";
import { KategoriKoefisien } from "@/types";

// ============================================================================
// PUSTAKA KOEFISIEN (HALAMAN KELOLA)
// ============================================================================

/** Divisi yang boleh dikelola: S&B terikat divisi hanya divisinya, S&B HO semua divisi. */
export async function getDivisiKelola(divisiUser: string | null | undefined) {
  return cachedQuery({
    key: `pustaka:divisi:${divisiUser || "ALL"}`,
    ttlMs: 10 * 60_000,
    tags: [CACHE_TAGS.REF_DIVISI],
    loader: () =>
      prisma.divisi.findMany({
        where: { isActive: true, ...(divisiUser ? { id: divisiUser } : {}) },
        select: { id: true, namaDivisi: true },
        orderBy: { namaDivisi: "asc" },
      }),
  });
}

export interface CabangPustakaOption {
  id: string;
  kodeCabang: string;
  namaCabang: string;
  regional: string;
}

export async function getDaftarCabangPustaka(): Promise<CabangPustakaOption[]> {
  return cachedQuery({
    key: "pustaka:cabang-aktif",
    ttlMs: 10 * 60_000,
    tags: [CACHE_TAGS.REF_CABANG],
    loader: () =>
      prisma.cabang.findMany({
        where: {
          isActive: true,
          NOT: { kodeCabang: { startsWith: "UJI-" } },
        },
        select: {
          id: true,
          kodeCabang: true,
          namaCabang: true,
          regional: true,
        },
        orderBy: [{ regional: "asc" }, { namaCabang: "asc" }],
      }),
  });
}

export const UKURAN_HALAMAN_PUSTAKA = 50;

export async function daftarPustakaKoefisien(params: {
  divisiId: string;
  kategori?: string;
  q?: string;
  termasukNonaktif?: boolean;
  page?: number;
  pageSize?: number;
}) {
  const q = params.q?.trim();
  const searchOr = q
    ? [
        { namaKomponen: { contains: q, mode: "insensitive" as const } },
        { itemMaterial: { contains: q, mode: "insensitive" as const } },
        { kategoriMaterial: { contains: q, mode: "insensitive" as const } },
        { subKategori: { contains: q, mode: "insensitive" as const } },
        { merek: { contains: q, mode: "insensitive" as const } },
        { spesifikasi: { contains: q, mode: "insensitive" as const } },
      ]
    : undefined;

  const where = {
    divisiId: params.divisiId,
    ...(params.termasukNonaktif ? {} : { isActive: true }),
    ...(params.kategori ? { kategoriKomponen: params.kategori } : {}),
    ...(searchOr ? { OR: searchOr } : {}),
  };

  const activeStatsWhere = {
    divisiId: params.divisiId,
    isActive: true,
    ...(params.kategori ? { kategoriKomponen: params.kategori } : {}),
    ...(searchOr ? { OR: searchOr } : {}),
  };

  const [total, groupedStats] = await Promise.all([
    prisma.masterKoefisien.count({ where }),
    prisma.masterKoefisien.groupBy({
      by: ["kategoriKomponen"],
      where: activeStatsWhere,
      _count: { _all: true },
    }),
  ]);

  const ukuranHalaman = Math.max(
    1,
    Math.min(100, Math.floor(params.pageSize ?? UKURAN_HALAMAN_PUSTAKA))
  );
  const jumlahHalaman = Math.max(1, Math.ceil(total / ukuranHalaman));
  const halaman = Math.min(Math.max(1, Math.floor(params.page ?? 1)), jumlahHalaman);

  const rows = await prisma.masterKoefisien.findMany({
    where,
    orderBy: [{ isActive: "desc" }, { kategoriKomponen: "asc" }, { namaKomponen: "asc" }],
    skip: (halaman - 1) * ukuranHalaman,
    take: ukuranHalaman,
    include: {
      _count: { select: { rincianAHSP: true } },
      hargaPerCabang: {
        where: {
          cabang: {
            isActive: true,
            NOT: { kodeCabang: { startsWith: "UJI-" } },
          },
        },
        select: {
          cabangId: true,
          hargaAcuan: true,
        },
      },
    },
  });

  let upahCount = 0;
  let materialCount = 0;
  let alatCount = 0;
  let aktifTotal = 0;
  for (const g of groupedStats) {
    const c = g._count._all;
    aktifTotal += c;
    if (g.kategoriKomponen === "UPAH") upahCount += c;
    else if (g.kategoriKomponen === "MATERIAL") materialCount += c;
    else if (g.kategoriKomponen === "ALAT") alatCount += c;
  }

  return {
    rows: rows.map((k) => {
      const hargaCabangMap: Record<string, number> = {};
      for (const h of k.hargaPerCabang) {
        hargaCabangMap[h.cabangId] = h.hargaAcuan.toNumber();
      }
      return {
        id: k.id,
        kategori: k.kategoriKomponen as KategoriKoefisien,
        kategoriMaterial: k.kategoriMaterial ?? null,
        subKategori: k.subKategori ?? null,
        itemMaterial: k.itemMaterial ?? null,
        merek: k.merek ?? null,
        spesifikasi: k.spesifikasi ?? null,
        namaKomponen: k.namaKomponen,
        satuan: k.satuan,
        nilaiKoefisienDefault: k.nilaiKoefisienDefault.toNumber(),
        hargaAcuanDefault: k.hargaAcuanDefault?.toNumber() ?? null,
        hargaCabangMap,
        wajibSurveiToko: k.wajibSurveiToko,
        isActive: k.isActive,
        dipakai: k._count.rincianAHSP,
        updatedAt: k.updatedAt.toISOString(),
      };
    }),
    total,
    halaman,
    jumlahHalaman,
    ukuranHalaman,
    stats: {
      aktifTotal,
      upahCount,
      materialCount,
      alatCount,
    },
  };
}

export type BarisPustaka = Awaited<ReturnType<typeof daftarPustakaKoefisien>>["rows"][number];

export interface OpsiPustakaMaterial {
  kategoriMaterialList: string[];
  subKategoriList: string[];
  merekList: string[];
  satuanList: string[];
}

export async function getOpsiPustakaMaterial(divisiId: string): Promise<OpsiPustakaMaterial> {
  const rows = await prisma.masterKoefisien.findMany({
    where: {
      divisiId,
      isActive: true,
      kategoriKomponen: { in: ["MATERIAL", "ALAT"] },
    },
    select: {
      kategoriMaterial: true,
      subKategori: true,
      merek: true,
      satuan: true,
    },
  });

  const kategoriSet = new Set<string>();
  const subKategoriSet = new Set<string>();
  const merekSet = new Set<string>();
  const satuanSet = new Set<string>();

  for (const r of rows) {
    if (r.kategoriMaterial?.trim()) kategoriSet.add(r.kategoriMaterial.trim());
    if (r.subKategori?.trim()) subKategoriSet.add(r.subKategori.trim());
    if (r.merek?.trim()) merekSet.add(r.merek.trim());
    if (r.satuan?.trim()) satuanSet.add(r.satuan.trim());
  }

  const sortAlpha = (s: Set<string>) => Array.from(s).sort((a, b) => a.localeCompare(b, "id"));
  return {
    kategoriMaterialList: sortAlpha(kategoriSet),
    subKategoriList: sortAlpha(subKategoriSet),
    merekList: sortAlpha(merekSet),
    satuanList: sortAlpha(satuanSet),
  };
}

/** Pastikan komponen ada dan berada di divisi yang boleh dikelola pengguna. */
async function ambilUntukKelola(id: string, divisiUser: string | null | undefined) {
  const k = await prisma.masterKoefisien.findUnique({ where: { id } });
  if (!k) throw new DomainError("Komponen tidak ditemukan.", 404);
  if (divisiUser && k.divisiId !== divisiUser) {
    throw new DomainError("Komponen ini bukan milik divisi Anda.", 403);
  }
  return k;
}

export interface UbahKoefisienInput {
  namaKomponen: string;
  satuan: string;
  nilaiKoefisienDefault: number;
  hargaAcuanDefault: number | null;
  wajibSurveiToko: boolean;
  kategoriMaterial?: string | null;
  subKategori?: string | null;
  itemMaterial?: string | null;
  merek?: string | null;
  spesifikasi?: string | null;
}

/**
 * Ubah komponen pustaka. Rincian AHSP tiket menyalin nama/satuan/koefisien saat disusun,
 * jadi perubahan di sini hanya berlaku untuk penyusunan resep berikutnya. Flag wajib survei
 * dibaca saat survei, sehingga ikut berlaku untuk tiket yang belum disurvei.
 */
export async function ubahKoefisien(
  id: string,
  input: UbahKoefisienInput,
  divisiUser: string | null | undefined,
  diubahOlehId?: string | null
) {
  const k = await ambilUntukKelola(id, divisiUser);
  const isMaterialAtauAlat = isKategoriSurveiMaterial(k.kategoriKomponen);
  const pakaiTerstruktur = isMaterialAtauAlat && input.itemMaterial !== undefined;

  let nama = input.namaKomponen.trim().replace(/\s+/g, " ");
  let kategoriMaterial = k.kategoriMaterial;
  let subKategori = k.subKategori;
  let itemMaterial = k.itemMaterial;
  let merek = k.merek;
  let spesifikasi = k.spesifikasi;

  if (pakaiTerstruktur) {
    const item = normalisasiTeksOpsional(input.itemMaterial);
    const spek = normalisasiTeksOpsional(input.spesifikasi);
    const mrk = normalisasiTeksOpsional(input.merek);
    if (!item || item.length < 2) {
      throw new DomainError("Item material wajib diisi (minimal 2 karakter).");
    }
    if (!spek || spek.length < 2) {
      throw new DomainError("Spesifikasi wajib diisi (minimal 2 karakter).");
    }
    kategoriMaterial = normalisasiTeksOpsional(input.kategoriMaterial);
    subKategori = normalisasiTeksOpsional(input.subKategori);
    itemMaterial = item;
    merek = mrk;
    spesifikasi = spek;
    nama = rakitNamaKomponenMaterial({ itemMaterial: item, merek: mrk, spesifikasi: spek });
  }

  const satuan = input.satuan.trim();
  if (nama.length < 3 || nama.length > 250) throw new DomainError("Nama komponen harus 3 sampai 250 karakter.");
  if (!satuan || satuan.length > 20) throw new DomainError("Satuan wajib diisi (maksimal 20 karakter).");
  validasiKoefisien(input.nilaiKoefisienDefault);
  if (input.hargaAcuanDefault !== null) validasiHarga(input.hargaAcuanDefault);

  const duplikat = await prisma.masterKoefisien.findFirst({
    where: {
      id: { not: id },
      divisiId: k.divisiId,
      kategoriKomponen: k.kategoriKomponen,
      isActive: true,
      namaKomponen: { equals: nama, mode: "insensitive" },
      satuan: { equals: satuan, mode: "insensitive" },
    },
    select: { id: true },
  });
  if (duplikat) throw new DomainError(`Komponen "${nama}" sudah ada di kategori yang sama.`, 409);

  const hargaSebelum = k.hargaAcuanDefault?.toNumber() ?? null;
  const hargaSesudah =
    isMaterialAtauAlat && (input.hargaAcuanDefault === null || input.hargaAcuanDefault <= 0)
      ? null
      : input.hargaAcuanDefault;

  await prisma.$transaction(async (tx) => {
    await tx.masterKoefisien.update({
      where: { id },
      data: {
        namaKomponen: nama,
        satuan,
        nilaiKoefisienDefault: input.nilaiKoefisienDefault,
        hargaAcuanDefault: hargaSesudah,
        wajibSurveiToko: input.wajibSurveiToko,
        ...(pakaiTerstruktur
          ? {
              kategoriMaterial,
              subKategori,
              itemMaterial,
              merek,
              spesifikasi,
            }
          : {}),
      },
    });

    if (hargaSesudah !== null && hargaSesudah > 0) {
      await catatRiwayatPerubahanHarga(tx, {
        entitas: "MASTER_KOEFISIEN",
        masterKoefisienId: id,
        hargaSebelum,
        hargaSesudah,
        sumberPerubahan: "MASTER_KOEFISIEN",
        catatan: "Pembaruan harga acuan melalui Master Koefisien",
        diubahOlehId: diubahOlehId ?? null,
      });
    }
  });
}

/**
 * Nonaktifkan / aktifkan kembali komponen (tanpa hapus permanen, karena rincian tiket
 * merujuknya). Komponen nonaktif tidak muncul di combobox worksheet.
 */
export async function setStatusKoefisien(id: string, aktif: boolean, divisiUser: string | null | undefined) {
  const k = await ambilUntukKelola(id, divisiUser);
  if (k.isActive === aktif) return;
  if (aktif) {
    const duplikat = await prisma.masterKoefisien.findFirst({
      where: {
        id: { not: id },
        divisiId: k.divisiId,
        kategoriKomponen: k.kategoriKomponen,
        isActive: true,
        namaKomponen: { equals: k.namaKomponen, mode: "insensitive" },
      },
      select: { id: true },
    });
    if (duplikat) {
      throw new DomainError(`Sudah ada komponen aktif bernama "${k.namaKomponen}". Ubah nama salah satunya dulu.`, 409);
    }
  }
  await prisma.masterKoefisien.update({ where: { id }, data: { isActive: aktif } });
}
