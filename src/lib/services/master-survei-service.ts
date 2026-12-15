import prisma from "@/lib/prisma";
import { ringkasHargaKomponenPerCabang } from "@/lib/master-survei-util";
import { DomainError } from "@/lib/services/transisi-tiket";
import { getRingkasanRiwayatByKoefisienCabangIds } from "@/lib/services/riwayat-harga-service";
import { KategoriKoefisien, TipeLampiranSurvei } from "@/types";

export const KATEGORI_SURVEI: KategoriKoefisien[] = ["MATERIAL", "ALAT"];
export const UKURAN_HALAMAN_SURVEI = 50;

export interface MasterSurveiFilter {
  divisiIds?: string[];
  divisiId?: string;
  cabangId?: string;
  kategori?: string;
  kategoriMaterial?: string;
  wilayah?: string;
  q?: string;
  page?: number;
}

export async function getMasterSurveiData(filter: MasterSurveiFilter) {
  const q = filter.q?.trim();
  const kategoriFilter =
    filter.kategori && KATEGORI_SURVEI.includes(filter.kategori as KategoriKoefisien)
      ? [filter.kategori]
      : KATEGORI_SURVEI;

  const divisiWhere = filter.divisiId
    ? filter.divisiId
    : filter.divisiIds?.length
      ? { in: filter.divisiIds }
      : undefined;

  const koefWhere = {
    isActive: true,
    kategoriKomponen: { in: kategoriFilter },
    ...(divisiWhere ? { divisiId: divisiWhere } : {}),
    ...(filter.kategoriMaterial ? { kategoriMaterial: filter.kategoriMaterial } : {}),
    ...(filter.wilayah ? { cakupanWilayah: filter.wilayah } : {}),
    ...(q
      ? {
          OR: [
            { namaKomponen: { contains: q, mode: "insensitive" as const } },
            { itemMaterial: { contains: q, mode: "insensitive" as const } },
            { kategoriMaterial: { contains: q, mode: "insensitive" as const } },
            { subKategori: { contains: q, mode: "insensitive" as const } },
            { merek: { contains: q, mode: "insensitive" as const } },
            { spesifikasi: { contains: q, mode: "insensitive" as const } },
            { cakupanWilayah: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [totalKomponen, totalSudahSurvei, opsiFilterRows] = await Promise.all([
    prisma.masterKoefisien.count({ where: koefWhere }),
    prisma.masterKoefisien.count({
      where: {
        ...koefWhere,
        rincianAHSP: {
          some: {
            surveiTokoList: { some: {} },
            ...(filter.cabangId ? { pengajuanHarga: { cabangId: filter.cabangId } } : {}),
          },
        },
      },
    }),
    prisma.masterKoefisien.findMany({
      where: {
        isActive: true,
        kategoriKomponen: { in: KATEGORI_SURVEI },
        ...(divisiWhere ? { divisiId: divisiWhere } : {}),
      },
      select: { kategoriMaterial: true, cakupanWilayah: true },
    }),
  ]);

  const jumlahHalaman = Math.max(1, Math.ceil(totalKomponen / UKURAN_HALAMAN_SURVEI));
  const halaman = Math.min(Math.max(1, Math.floor(filter.page ?? 1)), jumlahHalaman);

  const kategoriMaterialList = Array.from(
    new Set(opsiFilterRows.map((r) => r.kategoriMaterial?.trim()).filter((v): v is string => Boolean(v)))
  ).sort((a, b) => a.localeCompare(b, "id"));

  const wilayahRaw = Array.from(
    new Set(opsiFilterRows.map((r) => r.cakupanWilayah?.trim()).filter((v): v is string => Boolean(v)))
  ).sort((a, b) => a.localeCompare(b, "id"));
  const wilayahList = wilayahRaw.includes("UMUM")
    ? ["UMUM", ...wilayahRaw.filter((w) => w !== "UMUM")]
    : wilayahRaw;

  const [divisiList, cabangList, koefRows, riwayatRows, tokoRows] = await Promise.all([
    prisma.divisi.findMany({
      where: {
        isActive: true,
        ...(filter.divisiIds?.length ? { id: { in: filter.divisiIds } } : {}),
      },
      select: { id: true, namaDivisi: true, kodeDivisi: true },
      orderBy: { namaDivisi: "asc" },
    }),
    prisma.cabang.findMany({
      where: { isActive: true },
      select: {
        id: true,
        namaCabang: true,
        kodeCabang: true,
        regional: true,
        wilayahList: {
          where: { isActive: true },
          select: { id: true, namaWilayah: true },
          orderBy: { namaWilayah: "asc" },
        },
      },
      orderBy: { namaCabang: "asc" },
    }),
    prisma.masterKoefisien.findMany({
      where: koefWhere,
      skip: (halaman - 1) * UKURAN_HALAMAN_SURVEI,
      take: UKURAN_HALAMAN_SURVEI,
      include: {
        divisi: { select: { id: true, namaDivisi: true } },
        hargaPerCabang: {
          where: filter.cabangId ? { cabangId: filter.cabangId } : undefined,
          orderBy: { cabang: { namaCabang: "asc" } },
          include: {
            cabang: {
              select: { id: true, namaCabang: true, kodeCabang: true, regional: true },
            },
            pengajuanTerakhir: {
              select: {
                id: true,
                nomorTiket: true,
                cakupanHarga: true,
                wilayahCabang: { select: { namaWilayah: true } },
              },
            },
          },
        },
        rincianAHSP: {
          where: {
            surveiTokoList: { some: {} },
            ...(filter.cabangId
              ? { pengajuanHarga: { cabangId: filter.cabangId } }
              : {}),
          },
          orderBy: { pengajuanHarga: { tanggalPengajuan: "desc" } },
          take: 25,
          include: {
            pengajuanHarga: {
              select: {
                id: true,
                status: true,
                tanggalPengajuan: true,
                cabang: { select: { id: true, namaCabang: true } },
                wilayahCabang: { select: { id: true, namaWilayah: true } },
                masterItem: { select: { namaItem: true } },
              },
            },
            surveiTokoList: {
              orderBy: { urutanToko: "asc" },
              include: { lampiranList: true },
            },
          },
        },
      },
      orderBy: [{ kategoriMaterial: "asc" }, { subKategori: "asc" }, { namaKomponen: "asc" }],
    }),
    prisma.rincianAhspPengajuan.findMany({
      where: {
        kategoriKomponen: { in: kategoriFilter },
        surveiTokoList: { some: {} },
        ...(divisiWhere ? { masterKoefisien: { divisiId: divisiWhere } } : {}),
        ...(filter.cabangId
          ? { pengajuanHarga: { cabangId: filter.cabangId } }
          : {}),
        ...(q
          ? {
              OR: [
                { namaKomponen: { contains: q, mode: "insensitive" } },
                { pengajuanHarga: { cabang: { namaCabang: { contains: q, mode: "insensitive" } } } },
                {
                  surveiTokoList: {
                    some: { namaToko: { contains: q, mode: "insensitive" } },
                  },
                },
              ],
            }
          : {}),
      },
      orderBy: { pengajuanHarga: { tanggalPengajuan: "desc" } },
      take: 150,
      include: {
        masterKoefisien: {
          select: {
            id: true,
            divisiId: true,
            hargaAcuanDefault: true,
            wajibSurveiToko: true,
          },
        },
        pengajuanHarga: {
          select: {
            id: true,
            status: true,
            tanggalPengajuan: true,
            cabang: { select: { id: true, namaCabang: true } },
            wilayahCabang: { select: { id: true, namaWilayah: true } },
            masterItem: { select: { namaItem: true } },
          },
        },
        surveiTokoList: {
          orderBy: { urutanToko: "asc" },
          include: { lampiranList: true },
        },
      },
    }),
    prisma.masterToko.findMany({
      where: {
        ...(filter.cabangId ? { cabangId: filter.cabangId } : {}),
        ...(q
          ? {
              OR: [
                { namaToko: { contains: q, mode: "insensitive" } },
                { alamat: { contains: q, mode: "insensitive" } },
                { kota: { contains: q, mode: "insensitive" } },
                { kontakPic: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: {
        cabang: { select: { id: true, namaCabang: true, kodeCabang: true } },
        wilayahCabang: { select: { id: true, namaWilayah: true } },
        _count: { select: { surveiList: true } },
      },
      orderBy: [{ isActive: "desc" }, { cabang: { namaCabang: "asc" } }, { namaToko: "asc" }],
    }),
  ]);

  const mapSurveiStats = (
    stores: {
      id: string;
      urutanToko: number;
      namaToko: string;
      alamatToko: string | null;
      hargaSatuanSurvei: { toNumber(): number };
      tanggalSurvei: Date;
      catatanSurvei: string | null;
      lampiranList: {
        id: string;
        jenisLampiran: string;
        namaFile: string;
        fileUrl: string;
        ukuranFile: string | null;
      }[];
    }[]
  ) => {
    const prices = stores
      .map((s) => s.hargaSatuanSurvei.toNumber())
      .filter((n) => n > 0);
    const rataRataHarga =
      prices.length > 0
        ? Math.round(prices.reduce((a, b) => a + b, 0) / prices.length)
        : 0;
    const hargaTerendah = prices.length > 0 ? Math.min(...prices) : 0;
    const hargaTertinggi = prices.length > 0 ? Math.max(...prices) : 0;

    return {
      rataRataHarga,
      hargaTerendah,
      hargaTertinggi,
      tokoList: stores.map((s) => ({
        id: s.id,
        noToko: s.urutanToko,
        urutanToko: s.urutanToko,
        namaToko: s.namaToko,
        alamatToko: s.alamatToko || "",
        harga: s.hargaSatuanSurvei.toNumber(),
        tanggalSurvei: s.tanggalSurvei.toISOString(),
        catatan: s.catatanSurvei || undefined,
        lampiranList: s.lampiranList.map((l) => ({
          id: l.id,
          tipe: (l.jenisLampiran as TipeLampiranSurvei) || "NOTA_PEMBELIAN",
          namaFile: l.namaFile,
          url: l.fileUrl,
          keterangan: l.ukuranFile || undefined,
        })),
      })),
    };
  };

  const allKoefCabangIds = koefRows.flatMap((k) =>
    k.hargaPerCabang.map((hc) => hc.id)
  );
  const ringkasanKoefCabangMap = await getRingkasanRiwayatByKoefisienCabangIds(
    allKoefCabangIds
  );

  // Peta harga acuan aktif per (masterKoefisienId::cabangId) untuk pencocokan di Tab 2
  const hargaCabangByKey = new Map<string, number>();

  const komponenSurvei = koefRows.map((k) => {
    const entriSurvei = k.rincianAHSP
      .map((r) => {
        const stats = mapSurveiStats(r.surveiTokoList);
        return {
          rincianId: r.id,
          tiketId: r.pengajuanHarga.id,
          statusTiket: r.pengajuanHarga.status,
          namaItem: r.pengajuanHarga.masterItem?.namaItem ?? "-",
          namaCabang: r.pengajuanHarga.cabang.namaCabang,
          namaWilayah: r.pengajuanHarga.wilayahCabang?.namaWilayah ?? null,
          tanggalPengajuan: r.pengajuanHarga.tanggalPengajuan.toISOString(),
          ...stats,
        };
      })
      .filter((e) => e.rataRataHarga > 0);

    const hargaCabangList = k.hargaPerCabang.map((hc) => {
      const hargaNum = hc.hargaAcuan.toNumber();
      hargaCabangByKey.set(`${k.id}::${hc.cabangId}`, hargaNum);
      return {
        id: hc.id,
        cabangId: hc.cabangId,
        namaCabang: hc.cabang.namaCabang,
        kodeCabang: hc.cabang.kodeCabang,
        regional: hc.cabang.regional,
        hargaAcuan: hargaNum,
        berlakuSejak: hc.berlakuSejak.toISOString(),
        nomorTiket: hc.pengajuanTerakhir?.nomorTiket ?? null,
        cakupanHarga: hc.pengajuanTerakhir?.cakupanHarga ?? "INDUK_CABANG",
        namaWilayahSumber: hc.pengajuanTerakhir?.wilayahCabang?.namaWilayah ?? null,
        riwayatHarga: ringkasanKoefCabangMap.get(hc.id) ?? null,
      };
    });

    const terbaru = entriSurvei[0] ?? null;
    const hargaDb = k.hargaAcuanDefault?.toNumber() ?? null;
    const ringkasanCabang = ringkasHargaKomponenPerCabang(hargaCabangList);

    return {
      id: k.id,
      divisiId: k.divisiId,
      namaDivisi: k.divisi.namaDivisi,
      kategori: k.kategoriKomponen as KategoriKoefisien,
      kategoriMaterial: k.kategoriMaterial ?? null,
      subKategori: k.subKategori ?? null,
      itemMaterial: k.itemMaterial ?? null,
      merek: k.merek ?? null,
      spesifikasi: k.spesifikasi ?? null,
      cakupanWilayah: k.cakupanWilayah ?? null,
      namaKomponen: k.namaKomponen,
      satuan: k.satuan,
      nilaiKoefisienDefault: k.nilaiKoefisienDefault.toNumber(),
      hargaAcuanDefault: hargaDb,
      wajibSurveiToko: k.wajibSurveiToko,
      riwayatCount: entriSurvei.length,
      filteredCabangId: filter.cabangId ?? null,
      hargaCabangList,
      ringkasanCabang,
      latestSurvei: terbaru,
    };
  });

  const riwayatSurvei = riwayatRows.map((r) => {
    const stats = mapSurveiStats(r.surveiTokoList);
    const hargaAcuanCabang =
      hargaCabangByKey.get(`${r.masterKoefisienId}::${r.pengajuanHarga.cabang.id}`) ??
      null;
    const hargaAcuanDb = r.masterKoefisien.hargaAcuanDefault?.toNumber() ?? null;
    return {
      id: r.id,
      masterKoefisienId: r.masterKoefisienId,
      namaKomponen: r.namaKomponen,
      kategori: r.kategoriKomponen as KategoriKoefisien,
      satuan: r.satuan,
      hargaAcuanCabang,
      hargaAcuanDefault: hargaAcuanCabang ?? hargaAcuanDb,
      tiketId: r.pengajuanHarga.id,
      statusTiket: r.pengajuanHarga.status,
      namaItem: r.pengajuanHarga.masterItem?.namaItem ?? "-",
      namaCabang: r.pengajuanHarga.cabang.namaCabang,
      namaWilayah: r.pengajuanHarga.wilayahCabang?.namaWilayah ?? null,
      tanggalPengajuan: r.pengajuanHarga.tanggalPengajuan.toISOString(),
      ...stats,
    };
  });

  const masterTokoList = tokoRows.map((t) => ({
    id: t.id,
    cabangId: t.cabangId,
    namaCabang: t.cabang.namaCabang,
    wilayahCabangId: t.wilayahCabangId,
    namaWilayah: t.wilayahCabang?.namaWilayah ?? null,
    namaToko: t.namaToko,
    alamat: t.alamat,
    kota: t.kota,
    kontakPic: t.kontakPic,
    telepon: t.telepon,
    isActive: t.isActive,
    dipakaiCount: t._count.surveiList,
  }));

  return {
    divisiList,
    cabangList,
    kategoriMaterialList,
    wilayahList,
    totalKomponen,
    totalSudahSurvei,
    halaman,
    jumlahHalaman,
    pageSize: UKURAN_HALAMAN_SURVEI,
    komponenSurvei,
    riwayatSurvei,
    masterTokoList,
  };
}

export type MasterSurveiData = Awaited<ReturnType<typeof getMasterSurveiData>>;
export type BarisKomponenSurvei = MasterSurveiData["komponenSurvei"][number];
export type BarisRiwayatSurvei = MasterSurveiData["riwayatSurvei"][number];
export type BarisMasterToko = MasterSurveiData["masterTokoList"][number];

export async function simpanMasterTokoSnb(input: {
  id?: string;
  cabangId: string;
  wilayahCabangId?: string | null;
  namaToko: string;
  alamat: string;
  kota: string;
  kontakPic?: string | null;
  telepon?: string | null;
}) {
  const namaToko = input.namaToko.trim();
  const alamat = input.alamat.trim();
  const kota = input.kota.trim();
  if (namaToko.length < 3) throw new DomainError("Nama toko minimal 3 karakter.");
  if (alamat.length < 5) throw new DomainError("Alamat toko minimal 5 karakter.");
  if (!kota) throw new DomainError("Kota toko wajib diisi.");
  if (!input.cabangId) throw new DomainError("Cabang wajib dipilih.");

  const data = {
    cabangId: input.cabangId,
    wilayahCabangId: input.wilayahCabangId || null,
    namaToko,
    alamat,
    kota,
    kontakPic: input.kontakPic?.trim() || null,
    telepon: input.telepon?.trim() || null,
  };

  if (input.id) {
    const existing = await prisma.masterToko.findUnique({ where: { id: input.id }, select: { id: true } });
    if (!existing) throw new DomainError("Data toko tidak ditemukan.", 404);
    await prisma.masterToko.update({ where: { id: input.id }, data });
    return `Toko "${namaToko}" berhasil diperbarui.`;
  }

  await prisma.masterToko.create({ data: { ...data, isActive: true } });
  return `Toko "${namaToko}" berhasil didaftarkan ke Master Survei.`;
}

export async function setStatusMasterTokoSnb(id: string, aktif: boolean) {
  const existing = await prisma.masterToko.findUnique({ where: { id }, select: { id: true, namaToko: true } });
  if (!existing) throw new DomainError("Data toko tidak ditemukan.", 404);
  await prisma.masterToko.update({ where: { id }, data: { isActive: aktif } });
  return aktif ? `Toko "${existing.namaToko}" diaktifkan kembali.` : `Toko "${existing.namaToko}" dinonaktifkan.`;
}
