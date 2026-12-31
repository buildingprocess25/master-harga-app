import prisma from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";
import { buildPaginationMeta } from "@/lib/pagination";
import { UKURAN_HALAMAN_KATALOG, type FilterKatalog } from "@/lib/services/master-harga-service";
import { DomainError, TX_OPTIONS, type Tx } from "@/lib/services/transisi-tiket";
import { buatNomorTiketUnik } from "@/lib/services/wilayah-pengajuan-service";
import {
  evaluasiSurveiNovember,
  getInfoPeriodeSurveiNovember,
} from "@/lib/survei-tahunan";
import { bulat2, hitungAhsp } from "@/lib/kalkulasi-ahsp";
import {
  MAX_TOKO_SURVEI,
  MIN_TOKO_SURVEI,
  hitungRataRataTokoSurvei,
  isKomponenHargaEditableWilayah,
  type InputHargaKomponenWilayah,
  type StoreSurveiWilayahInput,
} from "@/lib/wilayah-ahsp";
import { buatKodePaket } from "@/lib/utils";
import type { KategoriKoefisien } from "@/types";

export interface SlotSurveiUlangItem {
  slotKey: string;
  cakupanHarga: "INDUK_CABANG" | "KHUSUS_WILAYAH";
  masterHargaCabangId: string;
  masterHargaWilayahId: string | null;
  masterItemId: string;
  kelompokKode: "SIP" | "ME";
  kodeItem: string;
  kodeMaster: string;
  namaItem: string;
  spesifikasi: string;
  kategori: string;
  satuan: string;
  divisiId: string;
  kodeDivisi: string;
  namaDivisi: string;
  wilayahCabangId: string | null;
  namaWilayah: string | null;
  hargaAktif: number;
  berlakuSejak: string;
  nomorTiketTerakhir: string | null;
  tahunPeriode: number;
  umurHari: number;
  labelUmur: string;
  sedangDiproses: boolean;
  nomorTiketProses: string | null;
  statusTiketProses: string | null;
  draftTiketId: string | null;
  draftNomorTiket: string | null;
  draftSiapAjukan: boolean;
  draftHargaEstimasi: number | null;
  jumlahKomponenMaterial: number;
  jumlahKomponenMaterialLengkap: number;
}

export interface HasilDaftarSurveiUlang {
  rows: SlotSurveiUlangItem[];
  isPeriodeNovember: boolean;
  tahunPeriode: number;
  labelPeriodeBerikutnya: string;
  totalItems: number;
  totalPerluSurveiTanpaProses: number;
  totalWajibSurvei: number;
  totalSedangDiproses: number;
  totalDraftSiapAjukan: number;
  halaman: number;
  jumlahHalaman: number;
}

export interface SlotSurveiUlangInput {
  cakupanHarga: "INDUK_CABANG" | "KHUSUS_WILAYAH";
  masterHargaCabangId: string;
  masterHargaWilayahId?: string | null;
}

export interface KomponenTemplateSurveiTahunan {
  id: string;
  masterKoefisienId: string;
  kategori: KategoriKoefisien;
  namaKomponen: string;
  satuan: string;
  nilaiKoefisien: number;
  hargaAcuanSatuan: number;
  marginPersen: number;
  surveiTokoAwal: StoreSurveiWilayahInput[];
}

export interface TemplateSurveiTahunanData {
  slotKey: string;
  cakupanHarga: "INDUK_CABANG" | "KHUSUS_WILAYAH";
  masterHargaCabangId: string;
  masterHargaWilayahId: string | null;
  namaWilayah: string | null;
  item: {
    id: string;
    kodeItem: string;
    kodeMaster: string;
    namaItem: string;
    kategori: string;
    satuan: string;
    spesifikasi: string;
    jenisCor?: string | null;
    ukuran?: string | null;
    merk?: string | null;
    warna?: string | null;
    tipe?: string | null;
    permukaan?: string | null;
    tebal?: string | null;
    toleransi?: string | null;
    lokasi?: string | null;
    deskripsiOtomatis?: string | null;
  };
  cabang: { id: string; kodeCabang: string; namaCabang: string };
  divisi: { id: string; kodeDivisi: string; namaDivisi: string };
  hargaAktif: number;
  berlakuSejak: string;
  sedangDiproses: boolean;
  nomorTiketProses: string | null;
  marginTotalPersen: number;
  nomorTiketTerakhir: string | null;
  draftTiketId: string | null;
  draftNomorTiket: string | null;
  catatanDraft: string;
  komponen: KomponenTemplateSurveiTahunan[];
  masterTokoList: Array<{ id: string; namaToko: string; alamat: string }>;
}

function cocokFilterSlot(slot: SlotSurveiUlangItem, filter: FilterKatalog): boolean {
  if (filter.divisiId && slot.divisiId !== filter.divisiId) return false;
  if (filter.kategori && slot.kategori !== filter.kategori) return false;
  if (filter.kelompok && slot.kelompokKode !== filter.kelompok) return false;

  if (filter.q) {
    const q = filter.q.trim().toLowerCase();
    const cocokText =
      slot.namaItem.toLowerCase().includes(q) ||
      slot.kodeItem.toLowerCase().includes(q) ||
      slot.kodeMaster.toLowerCase().includes(q) ||
      slot.spesifikasi.toLowerCase().includes(q) ||
      (slot.namaWilayah && slot.namaWilayah.toLowerCase().includes(q));
    if (!cocokText) return false;
  }

  return true;
}

function hitungKelengkapanSurvei(
  rincian: Array<{
    kategoriKomponen: string;
    surveiTokoList: Array<{
      namaToko: string;
      hargaSatuanSurvei: { toNumber(): number } | number;
    }>;
  }>
) {
  const materialRows = rincian.filter((r) =>
    isKomponenHargaEditableWilayah(r.kategoriKomponen as KategoriKoefisien)
  );
  let lengkap = 0;
  for (const r of materialRows) {
    const valid = r.surveiTokoList.filter((s) => {
      const h =
        typeof s.hargaSatuanSurvei === "number"
          ? s.hargaSatuanSurvei
          : s.hargaSatuanSurvei.toNumber();
      return Boolean(s.namaToko?.trim()) && h > 0;
    }).length;
    if (valid >= MIN_TOKO_SURVEI) lengkap++;
  }
  return {
    totalMaterial: materialRows.length,
    materialLengkap: lengkap,
    siapAjukan: materialRows.length === 0 || lengkap === materialRows.length,
  };
}

/**
 * Mengambil daftar slot harga aktif cabang (Induk Cabang & Khusus Wilayah) yang perlu disurvei ulang.
 * Memisahkan tiket `DRAFT` (hasil simpan sementara BM) dari tiket non-DRAFT yang sedang diproses.
 */
export async function getDaftarSurveiUlangCabang(
  cabangId: string,
  filter: FilterKatalog = {},
  page = 1,
  sekarang: Date = new Date(),
  pageSize: number = UKURAN_HALAMAN_KATALOG
): Promise<HasilDaftarSurveiUlang> {
  const infoPeriode = getInfoPeriodeSurveiNovember(sekarang);

  const safePageSize = Math.min(100, Math.max(1, Math.floor(pageSize) || UKURAN_HALAMAN_KATALOG));
  const masterItemWhere: Prisma.MasterItemWhereInput = {};
  if (filter.kategori && filter.kategori !== "all") {
    masterItemWhere.kategori = filter.kategori;
  }
  if (filter.kelompok === "SIP" || filter.kelompok === "ME") {
    masterItemWhere.kodeItem = { startsWith: `${filter.kelompok}-`, mode: "insensitive" };
  }
  if (filter.q && filter.q.trim()) {
    const q = filter.q.trim();
    masterItemWhere.OR = [
      { namaItem: { contains: q, mode: "insensitive" } },
      { kodeItem: { contains: q, mode: "insensitive" } },
      { kodeMaster: { contains: q, mode: "insensitive" } },
      { merk: { contains: q, mode: "insensitive" } },
    ];
  }

  const cabangWhere: Prisma.MasterHargaCabangWhereInput = {
    cabangId,
    statusHarga: "AKTIF",
    ...(filter.divisiId ? { divisiId: filter.divisiId } : {}),
    ...(Object.keys(masterItemWhere).length > 0 ? { masterItem: masterItemWhere } : {}),
  };

  const [cabangRows, activeTickets] = await Promise.all([
    prisma.masterHargaCabang.findMany({
      where: cabangWhere,
      include: {
        masterItem: {
          select: {
            id: true,
            kodeItem: true,
            kodeMaster: true,
            namaItem: true,
            kategori: true,
            satuan: true,
            jenisCor: true,
            merk: true,
            ukuran: true,
            tipe: true,
            warna: true,
          },
        },
        divisi: { select: { id: true, kodeDivisi: true, namaDivisi: true } },
        pengajuanTerakhir: {
          select: {
            nomorTiket: true,
            rincianAHSP: {
              select: { kategoriKomponen: true },
            },
          },
        },
        masterHargaWilayah: {
          where: { statusHarga: "AKTIF" },
          include: {
            wilayahCabang: { select: { id: true, kodeWilayah: true, namaWilayah: true } },
            pengajuanTerakhir: {
              select: {
                nomorTiket: true,
                rincianAHSP: {
                  select: { kategoriKomponen: true },
                },
              },
            },
          },
        },
      },
    }),
    prisma.pengajuanHarga.findMany({
      where: {
        cabangId,
        status: { notIn: ["DITOLAK", "RELEASED"] },
      },
      select: {
        id: true,
        nomorTiket: true,
        status: true,
        masterItemId: true,
        divisiId: true,
        cakupanHarga: true,
        wilayahCabangId: true,
        hargaDitetapkanSNB: true,
        rincianAHSP: {
          select: {
            kategoriKomponen: true,
            surveiTokoList: {
              select: {
                namaToko: true,
                hargaSatuanSurvei: true,
              },
            },
          },
        },
      },
    }),
  ]);

  const inFlightMap = new Map<string, { nomorTiket: string; status: string }>();
  const draftMap = new Map<
    string,
    {
      id: string;
      nomorTiket: string;
      hargaDitetapkanSNB: number | null;
      rincianAHSP: (typeof activeTickets)[number]["rincianAHSP"];
    }
  >();

  for (const t of activeTickets) {
    if (!t.masterItemId) continue;
    const key = `${t.masterItemId}:${t.divisiId}:${t.cakupanHarga}:${t.wilayahCabangId ?? "INDUK"}`;
    if (t.status === "DRAFT") {
      if (!draftMap.has(key)) {
        draftMap.set(key, {
          id: t.id,
          nomorTiket: t.nomorTiket,
          hargaDitetapkanSNB: t.hargaDitetapkanSNB?.toNumber() ?? null,
          rincianAHSP: t.rincianAHSP,
        });
      }
    } else if (!inFlightMap.has(key)) {
      inFlightMap.set(key, { nomorTiket: t.nomorTiket, status: t.status });
    }
  }

  const semuaSlot: SlotSurveiUlangItem[] = [];

  const pushIfDue = (params: {
    cakupanHarga: "INDUK_CABANG" | "KHUSUS_WILAYAH";
    masterHargaCabangId: string;
    masterHargaWilayahId: string | null;
    cabangRow: (typeof cabangRows)[number];
    wilayahCabangId: string | null;
    namaWilayah: string | null;
    hargaAktif: number;
    berlakuSejak: Date;
    nomorTiketTerakhir: string | null;
    sourceMaterialCount: number;
  }) => {
    const evalNov = evaluasiSurveiNovember(params.berlakuSejak, sekarang);
    if (!evalNov.perluSurveiUlang) return;

    const m = params.cabangRow.masterItem;
    const spesifikasi = [m.jenisCor, m.merk, m.ukuran, m.tipe, m.warna]
      .filter(Boolean)
      .join(", ");
    const kelompokKode: "SIP" | "ME" = m.kodeItem.toUpperCase().startsWith("ME-") ? "ME" : "SIP";

    const processKey = `${m.id}:${params.cabangRow.divisiId}:${params.cakupanHarga}:${
      params.wilayahCabangId ?? "INDUK"
    }`;
    const activeTicket = inFlightMap.get(processKey);
    const draftTicket = draftMap.get(processKey);

    let jumlahKomponenMaterial = params.sourceMaterialCount;
    let jumlahKomponenMaterialLengkap = 0;
    let draftSiapAjukan = false;

    if (draftTicket) {
      const stats = hitungKelengkapanSurvei(draftTicket.rincianAHSP);
      jumlahKomponenMaterial = stats.totalMaterial;
      jumlahKomponenMaterialLengkap = stats.materialLengkap;
      draftSiapAjukan = stats.siapAjukan;
    }

    semuaSlot.push({
      slotKey:
        params.cakupanHarga === "INDUK_CABANG"
          ? `INDUK:${params.masterHargaCabangId}`
          : `WILAYAH:${params.masterHargaWilayahId}`,
      cakupanHarga: params.cakupanHarga,
      masterHargaCabangId: params.masterHargaCabangId,
      masterHargaWilayahId: params.masterHargaWilayahId,
      masterItemId: m.id,
      kelompokKode,
      kodeItem: m.kodeItem,
      kodeMaster: m.kodeMaster,
      namaItem: m.namaItem,
      spesifikasi,
      kategori: m.kategori,
      satuan: m.satuan,
      divisiId: params.cabangRow.divisiId,
      kodeDivisi: params.cabangRow.divisi.kodeDivisi,
      namaDivisi: params.cabangRow.divisi.namaDivisi,
      wilayahCabangId: params.wilayahCabangId,
      namaWilayah: params.namaWilayah,
      hargaAktif: params.hargaAktif,
      berlakuSejak: params.berlakuSejak.toISOString(),
      nomorTiketTerakhir: params.nomorTiketTerakhir,
      tahunPeriode: evalNov.tahunPeriode,
      umurHari: evalNov.umurHari,
      labelUmur: evalNov.labelUmur,
      sedangDiproses: Boolean(activeTicket),
      nomorTiketProses: activeTicket?.nomorTiket ?? null,
      statusTiketProses: activeTicket?.status ?? null,
      draftTiketId: draftTicket?.id ?? null,
      draftNomorTiket: draftTicket?.nomorTiket ?? null,
      draftSiapAjukan,
      draftHargaEstimasi:
        draftTicket && draftTicket.hargaDitetapkanSNB && draftTicket.hargaDitetapkanSNB > 0
          ? draftTicket.hargaDitetapkanSNB
          : null,
      jumlahKomponenMaterial,
      jumlahKomponenMaterialLengkap,
    });
  };

  for (const row of cabangRows) {
    const indukMatCount = (row.pengajuanTerakhir?.rincianAHSP ?? []).filter((r) =>
      isKomponenHargaEditableWilayah(r.kategoriKomponen as KategoriKoefisien)
    ).length;

    pushIfDue({
      cakupanHarga: "INDUK_CABANG",
      masterHargaCabangId: row.id,
      masterHargaWilayahId: null,
      cabangRow: row,
      wilayahCabangId: null,
      namaWilayah: null,
      hargaAktif: row.hargaFinalInduk.toNumber(),
      berlakuSejak: row.berlakuSejak,
      nomorTiketTerakhir: row.pengajuanTerakhir?.nomorTiket ?? null,
      sourceMaterialCount: indukMatCount,
    });

    for (const wil of row.masterHargaWilayah) {
      const wilMatCount = (
        wil.pengajuanTerakhir?.rincianAHSP.length
          ? wil.pengajuanTerakhir.rincianAHSP
          : row.pengajuanTerakhir?.rincianAHSP ?? []
      ).filter((r) =>
        isKomponenHargaEditableWilayah(r.kategoriKomponen as KategoriKoefisien)
      ).length;

      pushIfDue({
        cakupanHarga: "KHUSUS_WILAYAH",
        masterHargaCabangId: row.id,
        masterHargaWilayahId: wil.id,
        cabangRow: row,
        wilayahCabangId: wil.wilayahCabangId,
        namaWilayah: wil.wilayahCabang.namaWilayah,
        hargaAktif: wil.hargaFinalWilayah.toNumber(),
        berlakuSejak: wil.berlakuSejak,
        nomorTiketTerakhir: wil.pengajuanTerakhir?.nomorTiket ?? null,
        sourceMaterialCount: wilMatCount,
      });
    }
  }

  let totalPerluSurveiTanpaProses = 0;
  let totalSedangDiproses = 0;
  let totalDraftSiapAjukan = 0;

  for (const slot of semuaSlot) {
    if (slot.sedangDiproses) {
      totalSedangDiproses++;
    } else {
      totalPerluSurveiTanpaProses++;
      if (slot.draftSiapAjukan) totalDraftSiapAjukan++;
    }
  }

  const filtered = semuaSlot
    .filter((s) => cocokFilterSlot(s, filter))
    .sort((a, b) => {
      const cmpKode = a.kodeItem.localeCompare(b.kodeItem, "id", { numeric: true });
      if (cmpKode !== 0) return cmpKode;
      const cmpMaster = a.kodeMaster.localeCompare(b.kodeMaster, "id", { numeric: true });
      if (cmpMaster !== 0) return cmpMaster;
      const cmpDivisi = a.namaDivisi.localeCompare(b.namaDivisi, "id");
      if (cmpDivisi !== 0) return cmpDivisi;
      return a.cakupanHarga === b.cakupanHarga
        ? 0
        : a.cakupanHarga === "INDUK_CABANG"
          ? -1
          : 1;
    });

  const meta = buildPaginationMeta(page, safePageSize, filtered.length);

  return {
    rows: filtered.slice(meta.skip, meta.skip + meta.limit),
    isPeriodeNovember: true,
    tahunPeriode: infoPeriode.tahun,
    labelPeriodeBerikutnya: infoPeriode.labelPeriodeBerikutnya,
    totalItems: meta.total,
    totalPerluSurveiTanpaProses,
    totalWajibSurvei: semuaSlot.length,
    totalSedangDiproses,
    totalDraftSiapAjukan,
    halaman: meta.page,
    jumlahHalaman: meta.totalPages,
  };
}

interface SourceAhspRow {
  id?: string;
  masterKoefisienId: string;
  namaKomponen: string;
  kategoriKomponen: string;
  satuan: string;
  nilaiKoefisien: number;
  hargaAcuanSatuan: number;
  marginPersen: number;
  subtotal: number;
  surveiTokoAwal?: StoreSurveiWilayahInput[];
}

async function fallbackAhspRows(tx: Tx | typeof prisma, divisiId: string): Promise<SourceAhspRow[]> {
  const [koefUpah, koefMat] = await Promise.all([
    tx.masterKoefisien.findFirst({
      where: { divisiId, kategoriKomponen: "UPAH", isActive: true },
      orderBy: { namaKomponen: "asc" },
    }),
    tx.masterKoefisien.findFirst({
      where: { divisiId, kategoriKomponen: "MATERIAL", isActive: true },
      orderBy: { namaKomponen: "asc" },
    }),
  ]);
  const fallback: SourceAhspRow[] = [];
  if (koefUpah) {
    const upahHarga = Number(koefUpah.hargaAcuanDefault ?? 150000);
    const koef = Number(koefUpah.nilaiKoefisienDefault) || 0.25;
    fallback.push({
      id: `fallback-${koefUpah.id}`,
      masterKoefisienId: koefUpah.id,
      namaKomponen: koefUpah.namaKomponen,
      kategoriKomponen: "UPAH",
      satuan: koefUpah.satuan,
      nilaiKoefisien: koef,
      hargaAcuanSatuan: upahHarga,
      marginPersen: 15,
      subtotal: Math.round(koef * upahHarga),
      surveiTokoAwal: [],
    });
  }
  if (koefMat) {
    fallback.push({
      id: `fallback-${koefMat.id}`,
      masterKoefisienId: koefMat.id,
      namaKomponen: koefMat.namaKomponen,
      kategoriKomponen: "MATERIAL",
      satuan: koefMat.satuan,
      nilaiKoefisien: Number(koefMat.nilaiKoefisienDefault) || 1,
      hargaAcuanSatuan: 0,
      marginPersen: 15,
      subtotal: 0,
      surveiTokoAwal: [],
    });
  }
  return fallback;
}

function mapSurveiDbKeInput(
  list: Array<{
    urutanToko: number;
    namaToko: string;
    alamatToko: string | null;
    hargaSatuanSurvei: { toNumber(): number };
    tanggalSurvei: Date;
    catatanSurvei: string | null;
    lampiranList: Array<{
      id: string;
      jenisLampiran: string;
      namaFile: string;
      fileUrl: string;
      ukuranFile: string | null;
    }>;
  }>
): StoreSurveiWilayahInput[] {
  return list.map((s) => ({
    noToko: s.urutanToko,
    namaToko: s.namaToko,
    alamatToko: s.alamatToko ?? "",
    volumeAcuan: 1,
    hargaSatuan: s.hargaSatuanSurvei.toNumber(),
    tanggalSurvei: s.tanggalSurvei.toISOString().slice(0, 10),
    catatanSurvei: s.catatanSurvei ?? "",
    lampiranList: s.lampiranList.map((l) => ({
      tipe: l.jenisLampiran,
      jenisLampiran: l.jenisLampiran,
      namaFile: l.namaFile,
      url: l.fileUrl,
      fileUrl: l.fileUrl,
      ukuranFile: l.ukuranFile ?? undefined,
    })),
  }));
}

function buatSurveiReferensiEksisting(hargaAcuan: number): StoreSurveiWilayahInput[] {
  if (!Number.isFinite(hargaAcuan) || hargaAcuan <= 0) return [];
  const hargaBulat = Math.round(hargaAcuan);
  return [1, 2, 3].map((urutan) => ({
    urutanToko: urutan,
    namaToko: `Survei Nasional - Referensi ${urutan}`,
    alamatToko: "",
    volumeAcuan: 1,
    hargaSatuan: hargaBulat,
    catatanSurvei: "Referensi harga survei cabang eksisting",
    lampiranList: [],
  }));
}

async function resolveSlotTarget(
  tx: Tx | typeof prisma,
  params: {
    cabangId: string;
    cakupanHarga: "INDUK_CABANG" | "KHUSUS_WILAYAH";
    masterHargaCabangId: string;
    masterHargaWilayahId?: string | null;
  }
) {
  const induk = await tx.masterHargaCabang.findFirst({
    where: {
      id: params.masterHargaCabangId,
      cabangId: params.cabangId,
      statusHarga: "AKTIF",
    },
    include: {
      cabang: { select: { id: true, kodeCabang: true, namaCabang: true } },
      divisi: { select: { id: true, kodeDivisi: true, namaDivisi: true } },
      masterItem: true,
      pengajuanTerakhir: {
        select: {
          nomorTiket: true,
          isTermasukBongkaran: true,
          rincianAHSP: {
            include: {
              surveiTokoList: {
                include: { lampiranList: true },
                orderBy: { urutanToko: "asc" },
              },
            },
          },
        },
      },
    },
  });
  if (!induk) {
    throw new DomainError("Slot harga aktif cabang tidak ditemukan.", 404);
  }

  let wilayahCabangId: string | null = null;
  let namaWilayah: string | null = null;
  let hargaAktif = induk.hargaFinalInduk.toNumber();
  let berlakuSejak = induk.berlakuSejak;
  let nomorTiketTerakhir = induk.pengajuanTerakhir?.nomorTiket ?? null;
  let isTermasukBongkaran = Boolean(induk.pengajuanTerakhir?.isTermasukBongkaran);
  let baseRincian = induk.pengajuanTerakhir?.rincianAHSP ?? [];

  if (params.cakupanHarga === "KHUSUS_WILAYAH" && params.masterHargaWilayahId) {
    const wil = await tx.masterHargaWilayah.findFirst({
      where: {
        id: params.masterHargaWilayahId,
        masterHargaCabangId: induk.id,
        statusHarga: "AKTIF",
      },
      include: {
        wilayahCabang: { select: { id: true, namaWilayah: true } },
        pengajuanTerakhir: {
          select: {
            nomorTiket: true,
            isTermasukBongkaran: true,
            rincianAHSP: {
              include: {
                surveiTokoList: {
                  include: { lampiranList: true },
                  orderBy: { urutanToko: "asc" },
                },
              },
            },
          },
        },
      },
    });
    if (!wil) {
      throw new DomainError(
        `Slot harga wilayah untuk "${induk.masterItem.namaItem}" tidak ditemukan atau tidak aktif.`,
        404
      );
    }
    wilayahCabangId = wil.wilayahCabangId;
    namaWilayah = wil.wilayahCabang.namaWilayah;
    hargaAktif = wil.hargaFinalWilayah.toNumber();
    berlakuSejak = wil.berlakuSejak;
    nomorTiketTerakhir = wil.pengajuanTerakhir?.nomorTiket ?? nomorTiketTerakhir;
    if (wil.pengajuanTerakhir) {
      isTermasukBongkaran = Boolean(wil.pengajuanTerakhir.isTermasukBongkaran);
      if (wil.pengajuanTerakhir.rincianAHSP.length > 0) {
        baseRincian = wil.pengajuanTerakhir.rincianAHSP;
      }
    }
  }

  return {
    induk,
    wilayahCabangId,
    namaWilayah,
    hargaAktif,
    berlakuSejak,
    nomorTiketTerakhir,
    isTermasukBongkaran,
    baseRincian,
  };
}

/**
 * Mengambil template survei tahunan untuk 1 slot harga (memuat `DRAFT` jika sudah pernah disimpan,
 * atau resep AHSP baseline dari `pengajuanTerakhir`).
 */
export async function getTemplateSurveiTahunan(params: {
  cabangId: string;
  cakupanHarga: "INDUK_CABANG" | "KHUSUS_WILAYAH";
  masterHargaCabangId: string;
  masterHargaWilayahId?: string | null;
}): Promise<TemplateSurveiTahunanData> {
  const slot = await resolveSlotTarget(prisma, params);

  const [draft, inFlight, masterTokoList] = await Promise.all([
    prisma.pengajuanHarga.findFirst({
      where: {
        cabangId: params.cabangId,
        divisiId: slot.induk.divisiId,
        masterItemId: slot.induk.masterItemId,
        cakupanHarga: params.cakupanHarga,
        wilayahCabangId: slot.wilayahCabangId,
        status: "DRAFT",
      },
      include: {
        rincianAHSP: {
          include: {
            surveiTokoList: {
              include: { lampiranList: true },
              orderBy: { urutanToko: "asc" },
            },
          },
        },
      },
    }),
    prisma.pengajuanHarga.findFirst({
      where: {
        cabangId: params.cabangId,
        divisiId: slot.induk.divisiId,
        masterItemId: slot.induk.masterItemId,
        cakupanHarga: params.cakupanHarga,
        wilayahCabangId: slot.wilayahCabangId,
        status: { notIn: ["DRAFT", "DITOLAK", "RELEASED"] },
      },
      select: { nomorTiket: true },
      orderBy: { tanggalPengajuan: "desc" },
    }),
    prisma.masterToko.findMany({
      where: { cabangId: params.cabangId, isActive: true },
      select: { id: true, namaToko: true, alamat: true },
      orderBy: { namaToko: "asc" },
    }),
  ]);

  let sourceRows: SourceAhspRow[] = [];
  if (draft && draft.rincianAHSP.length > 0) {
    sourceRows = draft.rincianAHSP.map((r) => ({
      id: r.id,
      masterKoefisienId: r.masterKoefisienId,
      namaKomponen: r.namaKomponen,
      kategoriKomponen: r.kategoriKomponen,
      satuan: r.satuan,
      nilaiKoefisien: r.nilaiKoefisien.toNumber(),
      hargaAcuanSatuan: r.hargaAcuanSatuan.toNumber(),
      marginPersen: r.marginPersen.toNumber(),
      subtotal: r.subtotal.toNumber(),
      surveiTokoAwal: mapSurveiDbKeInput(r.surveiTokoList),
    }));
  } else if (slot.baseRincian.length > 0) {
    const koefIds = Array.from(new Set(slot.baseRincian.map((r) => r.masterKoefisienId)));
    const hargaKoefRows = await prisma.masterHargaKoefisienCabang.findMany({
      where: {
        cabangId: params.cabangId,
        masterKoefisienId: { in: koefIds },
      },
      select: {
        masterKoefisienId: true,
        hargaAcuan: true,
      },
    });
    const hargaKoefMap = new Map(
      hargaKoefRows.map((h) => [h.masterKoefisienId, h.hargaAcuan.toNumber()])
    );

    sourceRows = slot.baseRincian.map((r) => {
      const hargaAcuanCabang =
        hargaKoefMap.get(r.masterKoefisienId) ?? r.hargaAcuanSatuan.toNumber();
      const surveiTokoAwal =
        r.surveiTokoList.length > 0
          ? mapSurveiDbKeInput(r.surveiTokoList)
          : isKomponenHargaEditableWilayah(r.kategoriKomponen as KategoriKoefisien) &&
              hargaAcuanCabang > 0
            ? buatSurveiReferensiEksisting(hargaAcuanCabang)
            : [];
      return {
        id: r.id,
        masterKoefisienId: r.masterKoefisienId,
        namaKomponen: r.namaKomponen,
        kategoriKomponen: r.kategoriKomponen,
        satuan: r.satuan,
        nilaiKoefisien: r.nilaiKoefisien.toNumber(),
        hargaAcuanSatuan: hargaAcuanCabang,
        marginPersen: r.marginPersen.toNumber(),
        subtotal: r.subtotal.toNumber(),
        surveiTokoAwal,
      };
    });
  } else {
    sourceRows = await fallbackAhspRows(prisma, slot.induk.divisiId);
  }

  const m = slot.induk.masterItem;
  const spesifikasi = [m.jenisCor, m.merk, m.ukuran, m.tipe, m.warna]
    .filter(Boolean)
    .join(", ");

  return {
    slotKey:
      params.cakupanHarga === "INDUK_CABANG"
        ? `INDUK:${slot.induk.id}`
        : `WILAYAH:${params.masterHargaWilayahId}`,
    cakupanHarga: params.cakupanHarga,
    masterHargaCabangId: slot.induk.id,
    masterHargaWilayahId: params.masterHargaWilayahId ?? null,
    namaWilayah: slot.namaWilayah,
    item: {
      id: m.id,
      kodeItem: m.kodeItem,
      kodeMaster: m.kodeMaster,
      namaItem: m.namaItem,
      kategori: m.kategori,
      satuan: m.satuan,
      spesifikasi,
      jenisCor: m.jenisCor,
      ukuran: m.ukuran,
      merk: m.merk,
      warna: m.warna,
      tipe: m.tipe,
      permukaan: m.permukaan,
      tebal: m.tebal,
      toleransi: m.toleransi,
      lokasi: m.lokasi,
      deskripsiOtomatis: m.deskripsiOtomatis,
    },
    cabang: slot.induk.cabang,
    divisi: slot.induk.divisi,
    hargaAktif: slot.hargaAktif,
    berlakuSejak: slot.berlakuSejak.toISOString(),
    sedangDiproses: Boolean(inFlight),
    nomorTiketProses: inFlight?.nomorTiket ?? null,
    marginTotalPersen: slot.induk.marginTotalPersen.toNumber(),
    nomorTiketTerakhir: slot.nomorTiketTerakhir,
    draftTiketId: draft?.id ?? null,
    draftNomorTiket: draft?.nomorTiket ?? null,
    catatanDraft: draft?.catatanReview ?? "",
    komponen: sourceRows.map((r, idx) => ({
      id: r.id ?? `row-${idx}`,
      masterKoefisienId: r.masterKoefisienId,
      kategori: r.kategoriKomponen as KategoriKoefisien,
      namaKomponen: r.namaKomponen,
      satuan: r.satuan,
      nilaiKoefisien: r.nilaiKoefisien,
      hargaAcuanSatuan: r.hargaAcuanSatuan,
      marginPersen: r.marginPersen,
      surveiTokoAwal: r.surveiTokoAwal ?? [],
    })),
    masterTokoList,
  };
}

/**
 * Menyimpan hasil survei 3–10 toko BM Manager sebagai `DRAFT` (bisa parsial & dicicil per item),
 * atau langsung mengajukan ke `PENDING_SB_SPECIALIST` (`ajukanLangsung: true`) bila semua
 * komponen MATERIAL/ALAT sudah memiliki minimal 3 toko valid.
 */
export async function simpanDraftSurveiTahunan(params: {
  cabangId: string;
  pembuatUserId: string;
  cakupanHarga: "INDUK_CABANG" | "KHUSUS_WILAYAH";
  masterHargaCabangId: string;
  masterHargaWilayahId?: string | null;
  komponenInput: InputHargaKomponenWilayah[];
  catatan?: string;
  ajukanLangsung?: boolean;
  sekarang?: Date;
}) {
  const sekarang = params.sekarang ?? new Date();
  const infoPeriode = getInfoPeriodeSurveiNovember(sekarang);
  const catatanTrim =
    (params.catatan || "").trim() || `Survei ulang tahunan ${infoPeriode.tahun}`;

  return prisma.$transaction(async (tx) => {
    const slot = await resolveSlotTarget(tx, {
      cabangId: params.cabangId,
      cakupanHarga: params.cakupanHarga,
      masterHargaCabangId: params.masterHargaCabangId,
      masterHargaWilayahId: params.masterHargaWilayahId,
    });

    const nonDraftActive = await tx.pengajuanHarga.findFirst({
      where: {
        cabangId: params.cabangId,
        divisiId: slot.induk.divisiId,
        masterItemId: slot.induk.masterItemId,
        cakupanHarga: params.cakupanHarga,
        wilayahCabangId: slot.wilayahCabangId,
        status: { notIn: ["DRAFT", "DITOLAK", "RELEASED"] },
      },
      select: { nomorTiket: true },
    });
    if (nonDraftActive) {
      throw new DomainError(
        `Item ini sedang diproses pada tiket ${nonDraftActive.nomorTiket}.`,
        409
      );
    }

    const existingDraft = await tx.pengajuanHarga.findFirst({
      where: {
        cabangId: params.cabangId,
        divisiId: slot.induk.divisiId,
        masterItemId: slot.induk.masterItemId,
        cakupanHarga: params.cakupanHarga,
        wilayahCabangId: slot.wilayahCabangId,
        status: "DRAFT",
      },
      include: { rincianAHSP: true },
    });

    let sourceRows: SourceAhspRow[] = [];
    if (existingDraft && existingDraft.rincianAHSP.length > 0) {
      sourceRows = existingDraft.rincianAHSP.map((r) => ({
        id: r.id,
        masterKoefisienId: r.masterKoefisienId,
        namaKomponen: r.namaKomponen,
        kategoriKomponen: r.kategoriKomponen,
        satuan: r.satuan,
        nilaiKoefisien: r.nilaiKoefisien.toNumber(),
        hargaAcuanSatuan: r.hargaAcuanSatuan.toNumber(),
        marginPersen: r.marginPersen.toNumber(),
        subtotal: r.subtotal.toNumber(),
      }));
    } else if (slot.baseRincian.length > 0) {
      sourceRows = slot.baseRincian.map((r) => ({
        id: r.id,
        masterKoefisienId: r.masterKoefisienId,
        namaKomponen: r.namaKomponen,
        kategoriKomponen: r.kategoriKomponen,
        satuan: r.satuan,
        nilaiKoefisien: r.nilaiKoefisien.toNumber(),
        hargaAcuanSatuan: r.hargaAcuanSatuan.toNumber(),
        marginPersen: r.marginPersen.toNumber(),
        subtotal: r.subtotal.toNumber(),
      }));
    } else {
      sourceRows = await fallbackAhspRows(tx, slot.induk.divisiId);
    }

    const inputByRincianId = new Map<string, StoreSurveiWilayahInput[]>();
    const inputByKoefId = new Map<string, StoreSurveiWilayahInput[]>();
    for (const row of params.komponenInput || []) {
      if (row.rincianId) inputByRincianId.set(row.rincianId, row.surveyToko ?? []);
      if (row.masterKoefisienId) inputByKoefId.set(row.masterKoefisienId, row.surveyToko ?? []);
    }

    const marginDefault = slot.induk.marginTotalPersen.toNumber() || 15;
    let totalHarga = 0;
    let materialLengkap = 0;
    let totalMaterial = 0;
    const surveiRataList: number[] = [];

    const composedRows = sourceRows.map((r) => {
      const kat = r.kategoriKomponen as KategoriKoefisien;
      const isEditable = isKomponenHargaEditableWilayah(kat);
      const rawStores =
        (r.id ? inputByRincianId.get(r.id) : undefined) ??
        inputByKoefId.get(r.masterKoefisienId) ??
        [];

      const cleanStores = rawStores
        .map((s) => ({
          ...s,
          namaToko: (s.namaToko ?? "").trim(),
          hargaSatuan: Number(s.hargaSatuan) || 0,
        }))
        .filter((s) => s.namaToko.length > 0 && s.hargaSatuan > 0)
        .slice(0, MAX_TOKO_SURVEI);

      if (isEditable) {
        totalMaterial++;
        if (cleanStores.length >= MIN_TOKO_SURVEI) materialLengkap++;
        if (params.ajukanLangsung && cleanStores.length < MIN_TOKO_SURVEI) {
          throw new DomainError(
            `Komponen "${r.namaKomponen}" wajib memiliki minimal ${MIN_TOKO_SURVEI} toko survei valid sebelum diajukan.`,
            400
          );
        }
      }

      const { rataRata } = hitungRataRataTokoSurvei(cleanStores);
      const hargaAcuanSatuan = isEditable ? rataRata : r.hargaAcuanSatuan;
      const marginPersen = Number.isFinite(r.marginPersen) ? r.marginPersen : marginDefault;
      const subHpp = bulat2(r.nilaiKoefisien * hargaAcuanSatuan);
      const subTotal = bulat2(subHpp * (1 + marginPersen / 100));

      totalHarga += subTotal;
      if (isEditable && rataRata > 0) surveiRataList.push(rataRata);

      return {
        ...r,
        hargaAcuanSatuan,
        marginPersen,
        subtotal: subTotal,
        cleanStores,
      };
    });

    const ahspCalc = hitungAhsp(
      composedRows.map((r) => ({
        kategori: r.kategoriKomponen as KategoriKoefisien,
        koefisien: r.nilaiKoefisien,
        hargaAcuan: r.hargaAcuanSatuan,
      })),
      { upah: marginDefault, material: marginDefault, bongkaran: marginDefault }
    );

    const targetStatus = params.ajukanLangsung ? "PENDING_SB_SPECIALIST" : "DRAFT";
    const kodePaket = buatKodePaket(slot.induk.cabang.kodeCabang, sekarang);
    const hargaFinal = params.ajukanLangsung ? ahspCalc.hargaFinal : bulat2(totalHarga);
    const rataSurvei =
      surveiRataList.length > 0
        ? Math.round(surveiRataList.reduce((a, b) => a + b, 0) / surveiRataList.length)
        : null;

    let tiketId = existingDraft?.id ?? "";
    let nomorTiket = existingDraft?.nomorTiket ?? "";

    if (existingDraft) {
      await tx.pengajuanHarga.update({
        where: { id: existingDraft.id },
        data: {
          status: targetStatus,
          kodePaket: params.ajukanLangsung ? kodePaket : existingDraft.kodePaket,
          hargaDitetapkanSNB: hargaFinal,
          rataRataSurveiMaterial: rataSurvei,
          marginAwalPersen: marginDefault,
          marginSNBPersen: marginDefault,
          catatanReview: catatanTrim,
        },
      });
      await tx.rincianAhspPengajuan.deleteMany({
        where: { pengajuanHargaId: existingDraft.id },
      });
    } else {
      nomorTiket = await buatNomorTiketUnik(tx, 0);
      const created = await tx.pengajuanHarga.create({
        data: {
          nomorTiket,
          kodePaket,
          divisiId: slot.induk.divisiId,
          cabangId: params.cabangId,
          wilayahCabangId: slot.wilayahCabangId,
          masterItemId: slot.induk.masterItemId,
          pembuatUserId: params.pembuatUserId,
          cakupanHarga: params.cakupanHarga,
          status: targetStatus,
          isTermasukBongkaran: slot.isTermasukBongkaran,
          hargaDitetapkanSNB: hargaFinal,
          rataRataSurveiMaterial: rataSurvei,
          marginAwalPersen: marginDefault,
          marginSNBPersen: marginDefault,
          catatanReview: catatanTrim,
        },
        select: { id: true, nomorTiket: true },
      });
      tiketId = created.id;
      nomorTiket = created.nomorTiket;
    }

    for (const r of composedRows) {
      const createdRincian = await tx.rincianAhspPengajuan.create({
        data: {
          pengajuanHargaId: tiketId,
          masterKoefisienId: r.masterKoefisienId,
          namaKomponen: r.namaKomponen,
          kategoriKomponen: r.kategoriKomponen,
          satuan: r.satuan,
          nilaiKoefisien: r.nilaiKoefisien,
          hargaAcuanSatuan: r.hargaAcuanSatuan,
          marginPersen: r.marginPersen,
          subtotal: r.subtotal,
        },
        select: { id: true },
      });

      for (let i = 0; i < r.cleanStores.length; i++) {
        const s = r.cleanStores[i];
        const tgl = s.tanggalSurvei ? new Date(s.tanggalSurvei) : sekarang;
        const createdStore = await tx.surveiTokoItem.create({
          data: {
            rincianAhspId: createdRincian.id,
            urutanToko: i + 1,
            namaToko: s.namaToko,
            alamatToko: (s.alamatToko ?? s.alamat ?? "").trim() || null,
            hargaSatuanSurvei: s.hargaSatuan,
            tanggalSurvei: Number.isNaN(tgl.getTime()) ? sekarang : tgl,
            catatanSurvei: (s.catatanSurvei ?? s.catatan ?? "").trim() || null,
          },
          select: { id: true },
        });

        const lamps = (s.lampiranList ?? []).filter((l) => (l.url || l.fileUrl)?.trim());
        if (lamps.length > 0) {
          await tx.lampiranSurvei.createMany({
            data: lamps.map((l) => ({
              surveiTokoId: createdStore.id,
              jenisLampiran: (l.jenisLampiran || l.tipe || "NOTA_PEMBELIAN") as
                | "NOTA_PEMBELIAN"
                | "FOTO_MATERIAL"
                | "GEO_TAGGING"
                | "PRICELIST",
              namaFile: l.namaFile || "lampiran",
              fileUrl: (l.fileUrl || l.url || "").trim(),
              ukuranFile: l.ukuranFile ?? null,
            })),
          });
        }
      }
    }

    if (params.ajukanLangsung) {
      const labelWilayah = slot.namaWilayah ? ` (${slot.namaWilayah})` : " (Induk Cabang)";
      await tx.approvalAuditLog.create({
        data: {
          pengajuanHargaId: tiketId,
          userId: params.pembuatUserId,
          roleActor: "BM_MANAGER",
          action: "SURVEI_ULANG_TAHUNAN",
          catatan: `Survei tahunan ${infoPeriode.tahun} diajukan langsung ke S&B Specialist: ${slot.induk.masterItem.namaItem} - ${slot.induk.divisi.namaDivisi}${labelWilayah} [Paket ${kodePaket}]. ${catatanTrim}`,
        },
      });
    }

    return {
      tiketId,
      nomorTiket,
      status: targetStatus,
      siapAjukan: totalMaterial === 0 || materialLengkap === totalMaterial,
      hargaEstimasi: hargaFinal,
      totalMaterial,
      materialLengkap,
    };
  }, TX_OPTIONS);
}

/**
 * Mengajukan paket survei ulang tahunan (massal) langsung ke **S&B Controlling Specialist**
 * (`PENDING_SB_SPECIALIST`). Hanya menerima slot yang sudah memiliki draft survei lengkap
 * (minimal 3 toko valid per komponen MATERIAL/ALAT) atau item tanpa komponen MATERIAL/ALAT.
 */
export async function ajukanSurveiUlangTahunanMassal(params: {
  cabangId: string;
  pembuatUserId: string;
  catatan?: string;
  slots: SlotSurveiUlangInput[];
  sekarang?: Date;
}) {
  const sekarang = params.sekarang ?? new Date();
  const infoPeriode = getInfoPeriodeSurveiNovember(sekarang);

  if (!Array.isArray(params.slots) || params.slots.length === 0) {
    throw new DomainError("Minimal 1 item harga aktif harus dipilih untuk diajukan.", 400);
  }

  const deduped = new Map<string, SlotSurveiUlangInput>();
  for (const s of params.slots) {
    if (!s?.masterHargaCabangId) continue;
    const cakupan = s.cakupanHarga === "KHUSUS_WILAYAH" ? "KHUSUS_WILAYAH" : "INDUK_CABANG";
    const wilId = cakupan === "KHUSUS_WILAYAH" ? s.masterHargaWilayahId || "" : "";
    if (cakupan === "KHUSUS_WILAYAH" && !wilId) {
      throw new DomainError("ID harga wilayah tidak lengkap pada pengajuan khusus wilayah.", 400);
    }
    deduped.set(`${cakupan}:${s.masterHargaCabangId}:${wilId}`, {
      cakupanHarga: cakupan,
      masterHargaCabangId: s.masterHargaCabangId,
      masterHargaWilayahId: wilId || null,
    });
  }

  if (deduped.size === 0) {
    throw new DomainError("Slot survei ulang tidak valid.", 400);
  }

  const catatanTrim =
    (params.catatan || "").trim() || `Survei ulang tahunan ${infoPeriode.tahun}`;

  return prisma.$transaction(async (tx) => {
    const cabang = await tx.cabang.findUnique({
      where: { id: params.cabangId },
      select: { id: true, kodeCabang: true, namaCabang: true },
    });
    if (!cabang) {
      throw new DomainError("Cabang pengguna tidak ditemukan.", 404);
    }

    const kodePaket = buatKodePaket(cabang.kodeCabang, sekarang);
    let ticketOffset = 0;

    const created: Array<{
      id: string;
      nomorTiket: string;
      namaItem: string;
      namaDivisi: string;
      namaWilayah: string | null;
      cakupanHarga: "INDUK_CABANG" | "KHUSUS_WILAYAH";
    }> = [];
    const skipped: Array<{
      slotKey: string;
      nomorTiketProses: string | null;
      alasan: string;
      namaItem: string;
      namaDivisi: string;
      namaWilayah: string | null;
    }> = [];

    for (const s of deduped.values()) {
      const slot = await resolveSlotTarget(tx, {
        cabangId: params.cabangId,
        cakupanHarga: s.cakupanHarga,
        masterHargaCabangId: s.masterHargaCabangId,
        masterHargaWilayahId: s.masterHargaWilayahId,
      });

      const slotKey =
        s.cakupanHarga === "INDUK_CABANG"
          ? `INDUK:${slot.induk.id}`
          : `WILAYAH:${s.masterHargaWilayahId}`;

      const evalNov = evaluasiSurveiNovember(slot.berlakuSejak, sekarang);
      if (!evalNov.perluSurveiUlang) {
        skipped.push({
          slotKey,
          nomorTiketProses: null,
          alasan: `Sudah diperbarui pada tahun ${infoPeriode.tahun}`,
          namaItem: slot.induk.masterItem.namaItem,
          namaDivisi: slot.induk.divisi.namaDivisi,
          namaWilayah: slot.namaWilayah,
        });
        continue;
      }

      const existingInFlight = await tx.pengajuanHarga.findFirst({
        where: {
          cabangId: params.cabangId,
          divisiId: slot.induk.divisiId,
          masterItemId: slot.induk.masterItemId,
          cakupanHarga: s.cakupanHarga,
          wilayahCabangId: slot.wilayahCabangId,
          status: { notIn: ["DRAFT", "DITOLAK", "RELEASED"] },
        },
        select: { nomorTiket: true },
      });

      if (existingInFlight) {
        skipped.push({
          slotKey,
          nomorTiketProses: existingInFlight.nomorTiket,
          alasan: `Sedang diproses (${existingInFlight.nomorTiket})`,
          namaItem: slot.induk.masterItem.namaItem,
          namaDivisi: slot.induk.divisi.namaDivisi,
          namaWilayah: slot.namaWilayah,
        });
        continue;
      }

      const existingDraft = await tx.pengajuanHarga.findFirst({
        where: {
          cabangId: params.cabangId,
          divisiId: slot.induk.divisiId,
          masterItemId: slot.induk.masterItemId,
          cakupanHarga: s.cakupanHarga,
          wilayahCabangId: slot.wilayahCabangId,
          status: "DRAFT",
        },
        include: {
          rincianAHSP: {
            include: { surveiTokoList: true },
          },
        },
      });

      if (existingDraft) {
        const stats = hitungKelengkapanSurvei(existingDraft.rincianAHSP);
        if (!stats.siapAjukan) {
          throw new DomainError(
            `Draft "${slot.induk.masterItem.namaItem}" belum lengkap (${stats.materialLengkap}/${stats.totalMaterial} komponen memenuhi min. ${MIN_TOKO_SURVEI} toko).`,
            400
          );
        }

        await tx.pengajuanHarga.update({
          where: { id: existingDraft.id },
          data: {
            status: "PENDING_SB_SPECIALIST",
            kodePaket,
            catatanReview: catatanTrim,
          },
        });

        const labelWilayah = slot.namaWilayah ? ` (${slot.namaWilayah})` : " (Induk Cabang)";
        await tx.approvalAuditLog.create({
          data: {
            pengajuanHargaId: existingDraft.id,
            userId: params.pembuatUserId,
            roleActor: "BM_MANAGER",
            action: "SURVEI_ULANG_TAHUNAN",
            catatan: `Survei tahunan ${infoPeriode.tahun} diajukan ke S&B Specialist: ${slot.induk.masterItem.namaItem} - ${slot.induk.divisi.namaDivisi}${labelWilayah} [Paket ${kodePaket}]. ${catatanTrim}`,
          },
        });

        created.push({
          id: existingDraft.id,
          nomorTiket: existingDraft.nomorTiket,
          namaItem: slot.induk.masterItem.namaItem,
          namaDivisi: slot.induk.divisi.namaDivisi,
          namaWilayah: slot.namaWilayah,
          cakupanHarga: s.cakupanHarga,
        });
        continue;
      }

      // Tanpa draft: hanya izinkan item murni tanpa komponen MATERIAL/ALAT
      const statsBase = hitungKelengkapanSurvei(
        slot.baseRincian.map((r) => ({
          kategoriKomponen: r.kategoriKomponen,
          surveiTokoList: [],
        }))
      );
      if (statsBase.totalMaterial > 0) {
        throw new DomainError(
          `Isi survei minimal ${MIN_TOKO_SURVEI} toko terlebih dahulu untuk "${slot.induk.masterItem.namaItem}" sebelum mengajukan.`,
          400
        );
      }

      const nomorTiket = await buatNomorTiketUnik(tx, ticketOffset++);
      const tiketBaru = await tx.pengajuanHarga.create({
        data: {
          nomorTiket,
          kodePaket,
          divisiId: slot.induk.divisiId,
          cabangId: params.cabangId,
          wilayahCabangId: slot.wilayahCabangId,
          masterItemId: slot.induk.masterItemId,
          pembuatUserId: params.pembuatUserId,
          cakupanHarga: s.cakupanHarga,
          status: "PENDING_SB_SPECIALIST",
          isTermasukBongkaran: slot.isTermasukBongkaran,
          marginAwalPersen: slot.induk.marginTotalPersen,
          marginSNBPersen: slot.induk.marginTotalPersen,
          hargaDitetapkanSNB: slot.hargaAktif,
          catatanReview: catatanTrim,
        },
        select: { id: true, nomorTiket: true },
      });

      if (slot.baseRincian.length > 0) {
        await tx.rincianAhspPengajuan.createMany({
          data: slot.baseRincian.map((r) => ({
            pengajuanHargaId: tiketBaru.id,
            masterKoefisienId: r.masterKoefisienId,
            namaKomponen: r.namaKomponen,
            kategoriKomponen: r.kategoriKomponen,
            satuan: r.satuan,
            nilaiKoefisien: r.nilaiKoefisien,
            hargaAcuanSatuan: r.hargaAcuanSatuan,
            marginPersen: r.marginPersen,
            subtotal: r.subtotal,
          })),
        });
      }

      const labelWilayah = slot.namaWilayah ? ` (${slot.namaWilayah})` : " (Induk Cabang)";
      await tx.approvalAuditLog.create({
        data: {
          pengajuanHargaId: tiketBaru.id,
          userId: params.pembuatUserId,
          roleActor: "BM_MANAGER",
          action: "SURVEI_ULANG_TAHUNAN",
          catatan: `Survei tahunan ${infoPeriode.tahun} diajukan ke S&B Specialist: ${slot.induk.masterItem.namaItem} - ${slot.induk.divisi.namaDivisi}${labelWilayah} [Paket ${kodePaket}]. ${catatanTrim}`,
        },
      });

      created.push({
        id: tiketBaru.id,
        nomorTiket: tiketBaru.nomorTiket,
        namaItem: slot.induk.masterItem.namaItem,
        namaDivisi: slot.induk.divisi.namaDivisi,
        namaWilayah: slot.namaWilayah,
        cakupanHarga: s.cakupanHarga,
      });
    }

    if (created.length === 0 && skipped.length > 0) {
      throw new DomainError(
        `Tidak ada slot yang diajukan: ${skipped[0].alasan}.`,
        409
      );
    }

    return {
      kodePaket,
      created,
      skipped,
    };
  }, TX_OPTIONS);
}
