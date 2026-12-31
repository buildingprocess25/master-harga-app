import prisma from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";
import { DomainError, kunciTiket, TX_OPTIONS, Tx, ubahStatusTiket } from "@/lib/services/transisi-tiket";
import { catatRiwayatPerubahanHarga } from "@/lib/services/riwayat-harga-service";
import { pilihHargaAcuanRilisKomponen } from "@/lib/master-survei-util";
import {
  RoleUser,
  StatusPengajuanHarga,
  StatusVoteKontraktor,
  VotingKontraktorItem,
} from "@/types";
import { jenisMitraUntukDivisi, labelMitraUntukDivisi } from "@/lib/utils";
import { paginateArray, type PaginationMeta } from "@/lib/pagination";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache";

/** SLA respon voting rekanan: 3 x 24 jam sejak putaran dibuka. */
export const SLA_VOTING_JAM = 72;

/** Error domain kuorum (turunan DomainError) dengan HTTP status. */
export class KuorumError extends DomainError {
  constructor(message: string, status: number = 400) {
    super(message, status);
    this.name = "KuorumError";
  }
}

/** Rumus Kuorum Alfamart: minimal 50% + 1 dari rekanan yang diundang. */
export function hitungTargetKuorum(totalDiundang: number): number {
  return totalDiundang > 0 ? Math.floor(totalDiundang / 2) + 1 : 1;
}

// ============================================================================
// HELPER INTERNAL (BERJALAN DI DALAM TRANSAKSI)
// ============================================================================

async function getPutaranTerakhir(tx: Tx, tiketId: string): Promise<number | null> {
  const agg = await tx.votingKontraktor.aggregate({
    where: { pengajuanHargaId: tiketId },
    _max: { putaranVote: true },
  });
  return agg._max.putaranVote;
}

/**
 * Membuka putaran voting baru untuk seluruh rekanan AKTIF pada cabang dan divisi tiket.
 * Rekanan yang menolak di putaran sebelumnya membawa tanda hasRejectedOnce,
 * sehingga tidak dapat banding lagi dan penolakan berikutnya memicu Parked.
 */
async function bukaPutaranBaru(tx: Tx, tiketId: string) {
  const tiket = await tx.pengajuanHarga.findUnique({
    where: { id: tiketId },
    select: {
      id: true,
      cabangId: true,
      divisiId: true,
      divisi: { select: { kodeDivisi: true, namaDivisi: true } },
      masterItemId: true,
      cakupanHarga: true,
      wilayahCabangId: true,
      hargaDitetapkanSNB: true,
    },
  });
  if (!tiket) throw new KuorumError("Tiket tidak ditemukan.", 404);

  // Prasyarat rilis dicek di awal, agar masalah data muncul ke Regional Manager
  // dan bukan saat kontraktor/rekanan terakhir menekan tombol Setuju.
  if (!tiket.masterItemId) {
    throw new KuorumError("Tiket belum terhubung ke Master Item.");
  }
  if (!tiket.hargaDitetapkanSNB) {
    throw new KuorumError("Harga yang ditetapkan S&B belum diisi.");
  }
  if (tiket.cakupanHarga === "KHUSUS_WILAYAH") {
    if (!tiket.wilayahCabangId) {
      throw new KuorumError("Tiket harga khusus wilayah belum memilih wilayah.");
    }
    const induk = await tx.masterHargaCabang.findUnique({
      where: {
        masterItemId_cabangId_divisiId: {
          masterItemId: tiket.masterItemId,
          cabangId: tiket.cabangId,
          divisiId: tiket.divisiId,
        },
      },
      select: { id: true },
    });
    if (!induk) {
      throw new KuorumError(
        "Harga induk cabang untuk item dan divisi ini belum dirilis, sehingga harga khusus wilayah belum dapat ditawarkan."
      );
    }
  }

  const requiredJenis = jenisMitraUntukDivisi(tiket.divisi.kodeDivisi, tiket.divisi.namaDivisi);
  const labelMitra = labelMitraUntukDivisi(tiket.divisi.kodeDivisi, tiket.divisi.namaDivisi).toLowerCase();

  const relasiAktif = await tx.kontraktorCabang.findMany({
    where: {
      cabangId: tiket.cabangId,
      divisiId: tiket.divisiId,
      statusKeaktifan: "AKTIF",
      kontraktor: { jenisMitra: requiredJenis },
    },
    select: { id: true },
  });
  if (relasiAktif.length === 0) {
    throw new KuorumError(
      `Tidak ada ${labelMitra} aktif pada cabang dan divisi ini, kuorum tidak dapat dibuka.`
    );
  }

  const putaranSebelumnya = await getPutaranTerakhir(tx, tiketId);
  const putaranBaru = (putaranSebelumnya ?? 0) + 1;

  const pernahTolak = new Set<string>();
  if (putaranSebelumnya !== null) {
    const voteSebelumnya = await tx.votingKontraktor.findMany({
      where: {
        pengajuanHargaId: tiketId,
        putaranVote: putaranSebelumnya,
        statusVote: "TOLAK",
      },
      select: { kontraktorCabangId: true },
    });
    voteSebelumnya.forEach((v) => pernahTolak.add(v.kontraktorCabangId));
  }

  await tx.votingKontraktor.createMany({
    data: relasiAktif.map((r) => ({
      pengajuanHargaId: tiketId,
      kontraktorCabangId: r.id,
      putaranVote: putaranBaru,
      statusVote: "MENUNGGU" as const,
      hasRejectedOnce: pernahTolak.has(r.id),
    })),
  });

  const deadlineVoting = new Date(Date.now() + SLA_VOTING_JAM * 60 * 60 * 1000);
  await tx.pengajuanHarga.update({
    where: { id: tiketId },
    data: { deadlineVoting },
  });

  return { putaran: putaranBaru, deadlineVoting, totalDiundang: relasiAktif.length };
}

async function syncHargaKoefisienCabangDariTiketRilis(
  tx: Tx,
  tiket: {
    id: string;
    cabangId: string;
    cakupanHarga: string;
    wilayahNama: string | null;
  },
  sekarang: Date,
  actorUserId?: string | null
) {
  const rincianSurvei = await tx.rincianAhspPengajuan.findMany({
    where: {
      pengajuanHargaId: tiket.id,
      kategoriKomponen: { in: ["MATERIAL", "ALAT"] },
      surveiTokoList: { some: {} },
    },
    select: {
      masterKoefisienId: true,
      hargaAcuanSatuan: true,
      surveiTokoList: {
        select: { hargaSatuanSurvei: true },
      },
    },
  });

  if (rincianSurvei.length === 0) return;

  const hargaPerKoefisien = new Map<string, number>();
  for (const r of rincianSurvei) {
    const hargaBaru = pilihHargaAcuanRilisKomponen(
      r.hargaAcuanSatuan.toNumber(),
      r.surveiTokoList.map((s) => s.hargaSatuanSurvei.toNumber())
    );
    if (hargaBaru > 0) {
      hargaPerKoefisien.set(r.masterKoefisienId, hargaBaru);
    }
  }

  const sumberKeterangan =
    tiket.cakupanHarga === "KHUSUS_WILAYAH" && tiket.wilayahNama
      ? `Pembaruan otomatis dari rilis tiket Khusus Wilayah ${tiket.wilayahNama}`
      : "Pembaruan otomatis dari rilis tiket Induk Cabang";

  for (const [masterKoefisienId, hargaBaru] of hargaPerKoefisien.entries()) {
    const existing = await tx.masterHargaKoefisienCabang.findUnique({
      where: {
        masterKoefisienId_cabangId: {
          masterKoefisienId,
          cabangId: tiket.cabangId,
        },
      },
      select: { id: true, hargaAcuan: true },
    });

    const saved = await tx.masterHargaKoefisienCabang.upsert({
      where: {
        masterKoefisienId_cabangId: {
          masterKoefisienId,
          cabangId: tiket.cabangId,
        },
      },
      update: {
        pengajuanTerakhirId: tiket.id,
        hargaAcuan: hargaBaru,
        berlakuSejak: sekarang,
      },
      create: {
        masterKoefisienId,
        cabangId: tiket.cabangId,
        pengajuanTerakhirId: tiket.id,
        hargaAcuan: hargaBaru,
        berlakuSejak: sekarang,
      },
    });

    await catatRiwayatPerubahanHarga(tx, {
      entitas: "HARGA_KOEFISIEN_CABANG",
      masterHargaKoefisienCabangId: saved.id,
      hargaSebelum: existing ? existing.hargaAcuan.toNumber() : null,
      hargaSesudah: hargaBaru,
      sumberPerubahan: "RILIS_KUORUM",
      catatan: sumberKeterangan,
      pengajuanHargaId: tiket.id,
      diubahOlehId: actorUserId ?? null,
    });
  }
}

/**
 * Menulis harga resmi ke Master Katalog saat kuorum tercapai.
 * INDUK_CABANG -> MasterHargaCabang (dan selisih seluruh override wilayah dihitung ulang).
 * KHUSUS_WILAYAH -> MasterHargaWilayah sebagai override terhadap harga induk.
 * Sekaligus memperbarui acuan komponen MATERIAL/ALAT bersurvei di MasterHargaKoefisienCabang.
 */
async function rilisHargaResmi(tx: Tx, tiketId: string, actorUserId?: string | null) {
  const tiket = await tx.pengajuanHarga.findUniqueOrThrow({
    where: { id: tiketId },
    select: {
      id: true,
      cabangId: true,
      divisiId: true,
      masterItemId: true,
      cakupanHarga: true,
      wilayahCabangId: true,
      wilayahCabang: { select: { namaWilayah: true } },
      hargaDitetapkanSNB: true,
      marginSNBPersen: true,
      marginAwalPersen: true,
    },
  });

  if (!tiket.masterItemId || !tiket.hargaDitetapkanSNB) {
    throw new KuorumError("Data harga tiket tidak lengkap untuk dirilis.", 409);
  }

  const hargaFinal = tiket.hargaDitetapkanSNB;
  const sekarang = new Date();
  const tiketSyncCtx = {
    id: tiket.id,
    cabangId: tiket.cabangId,
    cakupanHarga: tiket.cakupanHarga,
    wilayahNama: tiket.wilayahCabang?.namaWilayah ?? null,
  };

  if (tiket.cakupanHarga === "INDUK_CABANG") {
    const existingInduk = await tx.masterHargaCabang.findUnique({
      where: {
        masterItemId_cabangId_divisiId: {
          masterItemId: tiket.masterItemId,
          cabangId: tiket.cabangId,
          divisiId: tiket.divisiId,
        },
      },
      select: { id: true, hargaFinalInduk: true },
    });

    const induk = await tx.masterHargaCabang.upsert({
      where: {
        masterItemId_cabangId_divisiId: {
          masterItemId: tiket.masterItemId,
          cabangId: tiket.cabangId,
          divisiId: tiket.divisiId,
        },
      },
      update: {
        pengajuanTerakhirId: tiket.id,
        hargaFinalInduk: hargaFinal,
        marginTotalPersen: tiket.marginSNBPersen ?? tiket.marginAwalPersen,
        statusHarga: "AKTIF",
        berlakuSejak: sekarang,
      },
      create: {
        masterItemId: tiket.masterItemId,
        cabangId: tiket.cabangId,
        divisiId: tiket.divisiId,
        pengajuanTerakhirId: tiket.id,
        hargaFinalInduk: hargaFinal,
        marginTotalPersen: tiket.marginSNBPersen ?? tiket.marginAwalPersen,
        statusHarga: "AKTIF",
        berlakuSejak: sekarang,
      },
    });

    await catatRiwayatPerubahanHarga(tx, {
      entitas: "HARGA_CABANG",
      masterHargaCabangId: induk.id,
      hargaSebelum: existingInduk ? existingInduk.hargaFinalInduk.toNumber() : null,
      hargaSesudah: hargaFinal.toNumber(),
      sumberPerubahan: "RILIS_KUORUM",
      catatan: existingInduk
        ? "Pembaruan harga resmi cabang melalui kuorum"
        : "Rilis perdana harga resmi cabang melalui kuorum",
      pengajuanHargaId: tiket.id,
      diubahOlehId: actorUserId ?? null,
    });

    const overrideList = await tx.masterHargaWilayah.findMany({
      where: { masterHargaCabangId: induk.id },
      select: { id: true, hargaFinalWilayah: true },
    });
    for (const ov of overrideList) {
      await tx.masterHargaWilayah.update({
        where: { id: ov.id },
        data: hitungSelisih(ov.hargaFinalWilayah, hargaFinal),
      });
    }

    await syncHargaKoefisienCabangDariTiketRilis(tx, tiketSyncCtx, sekarang, actorUserId);
    return;
  }

  if (!tiket.wilayahCabangId) {
    throw new KuorumError("Wilayah tiket tidak ditemukan.", 409);
  }
  const induk = await tx.masterHargaCabang.findUnique({
    where: {
      masterItemId_cabangId_divisiId: {
        masterItemId: tiket.masterItemId,
        cabangId: tiket.cabangId,
        divisiId: tiket.divisiId,
      },
    },
    select: { id: true, hargaFinalInduk: true },
  });
  if (!induk) {
    throw new KuorumError("Harga induk cabang tidak ditemukan.", 409);
  }

  const existingWilayah = await tx.masterHargaWilayah.findUnique({
    where: {
      masterHargaCabangId_wilayahCabangId: {
        masterHargaCabangId: induk.id,
        wilayahCabangId: tiket.wilayahCabangId,
      },
    },
    select: { id: true, hargaFinalWilayah: true },
  });

  const selisih = hitungSelisih(hargaFinal, induk.hargaFinalInduk);
  const wil = await tx.masterHargaWilayah.upsert({
    where: {
      masterHargaCabangId_wilayahCabangId: {
        masterHargaCabangId: induk.id,
        wilayahCabangId: tiket.wilayahCabangId,
      },
    },
    update: {
      pengajuanTerakhirId: tiket.id,
      hargaFinalWilayah: hargaFinal,
      ...selisih,
      statusHarga: "AKTIF",
      berlakuSejak: sekarang,
    },
    create: {
      masterHargaCabangId: induk.id,
      wilayahCabangId: tiket.wilayahCabangId,
      pengajuanTerakhirId: tiket.id,
      hargaFinalWilayah: hargaFinal,
      ...selisih,
      statusHarga: "AKTIF",
      berlakuSejak: sekarang,
    },
  });

  await catatRiwayatPerubahanHarga(tx, {
    entitas: "HARGA_WILAYAH",
    masterHargaWilayahId: wil.id,
    hargaSebelum: existingWilayah ? existingWilayah.hargaFinalWilayah.toNumber() : null,
    hargaSesudah: hargaFinal.toNumber(),
    sumberPerubahan: "RILIS_KUORUM",
    catatan: existingWilayah
      ? "Pembaruan harga khusus wilayah melalui kuorum"
      : "Rilis perdana harga khusus wilayah melalui kuorum",
    pengajuanHargaId: tiket.id,
    diubahOlehId: actorUserId ?? null,
  });

  await syncHargaKoefisienCabangDariTiketRilis(tx, tiketSyncCtx, sekarang, actorUserId);
  invalidateCacheTags(CACHE_TAGS.REF_KATALOG_OPTIONS);
}

function hitungSelisih(hargaWilayah: Prisma.Decimal, hargaInduk: Prisma.Decimal) {
  const selisihRp = hargaWilayah.minus(hargaInduk);
  const selisihPersen = hargaInduk.isZero()
    ? new Prisma.Decimal(0)
    : selisihRp.div(hargaInduk).times(100).toDecimalPlaces(2);
  return { selisihDariIndukRp: selisihRp, selisihDariIndukPersen: selisihPersen };
}

export type HasilEvaluasiKuorum =
  | "BELUM_DIBUKA"
  | "BERJALAN"
  | "RELEASED"
  | "USULAN_KONTRAKTOR"
  | "DITOLAK_KONTRAKTOR";

/**
 * Mengevaluasi putaran voting terakhir:
 * 1. Jika SLA lewat, vote MENUNGGU menjadi TIMEOUT (tidak dihitung setuju, tidak memicu Parked).
 * 2. Setuju >= 50%+1 -> RELEASED dan harga dirilis ke Master Katalog.
 * 3. Kuorum mustahil tercapai -> USULAN_KONTRAKTOR (ada banding) atau DITOLAK_KONTRAKTOR.
 */
async function evaluasiPutaran(
  tx: Tx,
  tiketId: string,
  actor: { userId: string | null; roleActor: string }
): Promise<HasilEvaluasiKuorum> {
  const tiket = await tx.pengajuanHarga.findUnique({
    where: { id: tiketId },
    select: { status: true, deadlineVoting: true },
  });
  if (!tiket) throw new KuorumError("Tiket tidak ditemukan.", 404);
  if (tiket.status !== "PENDING_KONTRAKTOR") {
    return tiket.status === "RELEASED" ||
      tiket.status === "USULAN_KONTRAKTOR" ||
      tiket.status === "DITOLAK_KONTRAKTOR"
      ? tiket.status
      : "BELUM_DIBUKA";
  }

  const putaran = await getPutaranTerakhir(tx, tiketId);
  if (putaran === null) return "BELUM_DIBUKA";

  const sekarang = new Date();
  const slaLewat = !!tiket.deadlineVoting && tiket.deadlineVoting < sekarang;
  if (slaLewat) {
    await tx.votingKontraktor.updateMany({
      where: { pengajuanHargaId: tiketId, putaranVote: putaran, statusVote: "MENUNGGU" },
      data: { statusVote: "TIMEOUT", tanggalRespon: sekarang },
    });
  }

  const voteList = await tx.votingKontraktor.findMany({
    where: { pengajuanHargaId: tiketId, putaranVote: putaran },
    select: { statusVote: true, usulanHarga: true },
  });

  const total = voteList.length;
  const setuju = voteList.filter((v) => v.statusVote === "SETUJU").length;
  const menunggu = voteList.filter((v) => v.statusVote === "MENUNGGU").length;
  const target = hitungTargetKuorum(total);
  const ringkas = `Putaran ${putaran}: ${setuju} dari ${total} rekanan setuju (target ${target}).`;

  let hasil: HasilEvaluasiKuorum;
  if (setuju >= target) {
    await rilisHargaResmi(tx, tiketId, actor.userId);
    await ubahStatusTiket(tx, {
      tiketId,
      dariStatus: "PENDING_KONTRAKTOR",
      keStatus: "RELEASED",
      ...actor,
      aksi: "KUORUM_TERCAPAI",
      catatan: `Kuorum 50%+1 tercapai. ${ringkas} Harga resmi terbit di Master Katalog.`,
    });
    hasil = "RELEASED";
  } else if (setuju + menunggu < target) {
    const adaBanding = voteList.some(
      (v) => v.statusVote === "TOLAK" && v.usulanHarga !== null
    );
    hasil = adaBanding ? "USULAN_KONTRAKTOR" : "DITOLAK_KONTRAKTOR";
    await ubahStatusTiket(tx, {
      tiketId,
      dariStatus: "PENDING_KONTRAKTOR",
      keStatus: hasil,
      ...actor,
      aksi: "KUORUM_GAGAL",
      catatan: adaBanding
        ? `Kuorum tidak tercapai, terdapat usulan banding rekanan untuk ditinjau. ${ringkas}`
        : `Kuorum tidak tercapai tanpa usulan banding. ${ringkas}`,
    });
  } else {
    return "BERJALAN";
  }

  // Putaran ditutup: rekanan yang belum merespons ditandai TIMEOUT,
  // sehingga putaran ini tidak lagi dianggap terbuka.
  await tx.votingKontraktor.updateMany({
    where: { pengajuanHargaId: tiketId, putaranVote: putaran, statusVote: "MENUNGGU" },
    data: { statusVote: "TIMEOUT", tanggalRespon: sekarang },
  });

  return hasil;
}

// ============================================================================
// API PUBLIK SERVICE KUORUM
// ============================================================================

export interface TeruskanKeKontraktorParams {
  tiketId: string;
  userId: string;
  roleActor: RoleUser | string;
  catatan?: string;
}

/**
 * Titik integrasi dengan Approval Regional Manager (Dev B).
 * Dipanggil sebagai pengganti advanceTicketStatus untuk transisi
 * PENDING_REGIONAL_MGR -> PENDING_KONTRAKTOR: status berubah dan putaran voting
 * dibuka dalam satu transaksi. Aman dipanggil ulang: jika putaran sudah terbuka,
 * data putaran yang ada dikembalikan tanpa membuat baris baru.
 */
export async function teruskanKeKontraktor({
  tiketId,
  userId,
  roleActor,
  catatan,
}: TeruskanKeKontraktorParams) {
  return prisma.$transaction(async (tx) => {
    await kunciTiket(tx, tiketId);
    const tiket = await tx.pengajuanHarga.findUnique({
      where: { id: tiketId },
      select: { status: true, deadlineVoting: true },
    });
    if (!tiket) throw new KuorumError("Tiket tidak ditemukan.", 404);

    if (tiket.status === "PENDING_REGIONAL_MGR") {
      await ubahStatusTiket(tx, {
        tiketId,
        dariStatus: "PENDING_REGIONAL_MGR",
        keStatus: "PENDING_KONTRAKTOR",
        userId,
        roleActor,
        aksi: "TERUSKAN_KE_KONTRAKTOR",
        catatan,
      });
      return { ...(await bukaPutaranBaru(tx, tiketId)), sudahTerbuka: false };
    }

    if (tiket.status === "PENDING_KONTRAKTOR") {
      const putaran = await getPutaranTerakhir(tx, tiketId);
      const masihMenunggu =
        putaran !== null &&
        (await tx.votingKontraktor.count({
          where: { pengajuanHargaId: tiketId, putaranVote: putaran, statusVote: "MENUNGGU" },
        })) > 0;

      if (masihMenunggu && putaran !== null) {
        const totalDiundang = await tx.votingKontraktor.count({
          where: { pengajuanHargaId: tiketId, putaranVote: putaran },
        });
        return {
          putaran,
          deadlineVoting: tiket.deadlineVoting,
          totalDiundang,
          sudahTerbuka: true,
        };
      }
      // Status sudah PENDING_KONTRAKTOR (mis. diubah via advanceTicketStatus)
      // namun belum ada putaran terbuka: buka putaran baru.
      return { ...(await bukaPutaranBaru(tx, tiketId)), sudahTerbuka: false };
    }

    throw new KuorumError(
      `Tiket berstatus ${tiket.status} tidak dapat diteruskan ke kontraktor.`,
      409
    );
  }, TX_OPTIONS);
}

/** Evaluasi kuorum satu tiket (dipakai saat halaman dibuka atau oleh job terjadwal). */
export async function evaluasiKuorum(
  tiketId: string,
  actor: { userId: string | null; roleActor: string } = { userId: null, roleActor: "SYSTEM" }
) {
  return prisma.$transaction(async (tx) => {
    await kunciTiket(tx, tiketId);
    return evaluasiPutaran(tx, tiketId, actor);
  }, TX_OPTIONS);
}

/**
 * Evaluasi lazy: hanya jalan bila tiket masih PENDING_KONTRAKTOR dan SLA sudah lewat.
 * Dipanggil sebelum menampilkan data agar status yang terlihat selalu final.
 */
export async function evaluasiJikaKedaluwarsa(tiketId: string) {
  const tiket = await prisma.pengajuanHarga.findUnique({
    where: { id: tiketId },
    select: { status: true, deadlineVoting: true },
  });
  if (
    tiket?.status === "PENDING_KONTRAKTOR" &&
    tiket.deadlineVoting &&
    tiket.deadlineVoting < new Date()
  ) {
    return evaluasiKuorum(tiketId);
  }
  return null;
}

/** Evaluasi seluruh tiket PENDING_KONTRAKTOR yang SLA-nya sudah lewat. */
export async function evaluasiKuorumKedaluwarsa() {
  const tiketList = await prisma.pengajuanHarga.findMany({
    where: { status: "PENDING_KONTRAKTOR", deadlineVoting: { lt: new Date() } },
    select: { id: true, nomorTiket: true },
  });

  const hasil: { nomorTiket: string; hasil: HasilEvaluasiKuorum | "ERROR"; pesan?: string }[] = [];
  for (const t of tiketList) {
    try {
      hasil.push({ nomorTiket: t.nomorTiket, hasil: await evaluasiKuorum(t.id) });
    } catch (error) {
      hasil.push({
        nomorTiket: t.nomorTiket,
        hasil: "ERROR",
        pesan: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return hasil;
}

export interface LampiranBandingInput {
  namaFile: string;
  fileUrl: string;
  ukuranFile?: string;
}

/** Lampiran banding hanya boleh merujuk berkas yang diunggah lewat /api/kuorum/lampiran atau link Google Drive hasil upload. */
export const POLA_URL_LAMPIRAN_BANDING =
  /^(?:\/api\/kuorum\/lampiran\/[a-f0-9-]{36}\.(?:pdf|jpg|jpeg|png)|https:\/\/(?:drive|docs)\.google\.com\/file\/d\/[A-Za-z0-9_-]{10,}(?:\/[^\s]*)?|https:\/\/drive\.google\.com\/open\?id=[A-Za-z0-9_-]{10,})$/;

export interface SubmitVoteParams {
  tiketId: string;
  kontraktorId: string;
  userId: string;
  keputusan: "SETUJU" | "TOLAK";
  usulanHarga?: number;
  catatan?: string;
  lampiranList?: LampiranBandingInput[];
}

/**
 * Merekam respon rekanan pada putaran voting aktif.
 * - Putaran pertama rekanan menolak: wajib berupa Usulan Banding (harga + argumentasi).
 * - Rekanan yang sudah pernah banding (hasRejectedOnce) hanya dapat Setuju atau Tolak;
 *   penolakan kedua berturut-turut otomatis menonaktifkan sementara (Parked) relasi cabangnya.
 */
export async function submitVoteKontraktor(params: SubmitVoteParams) {
  const { tiketId, kontraktorId, userId, keputusan, usulanHarga, catatan, lampiranList } =
    params;

  const cek = await prisma.pengajuanHarga.findUnique({
    where: { id: tiketId },
    select: { status: true, deadlineVoting: true },
  });
  if (!cek) throw new KuorumError("Penawaran tidak ditemukan.", 404);
  if (cek.status === "PENDING_KONTRAKTOR" && cek.deadlineVoting && cek.deadlineVoting < new Date()) {
    // Tutup putaran dulu (commit terpisah), baru tolak vote yang terlambat.
    await evaluasiKuorum(tiketId);
    throw new KuorumError("Batas waktu respon (SLA 3x24 jam) telah berakhir.", 409);
  }

  return prisma.$transaction(async (tx) => {
    await kunciTiket(tx, tiketId);

    const tiket = await tx.pengajuanHarga.findUniqueOrThrow({
      where: { id: tiketId },
      select: {
        status: true,
        nomorTiket: true,
        masterItem: { select: { kodeMaster: true, namaItem: true } },
      },
    });
    if (tiket.status !== "PENDING_KONTRAKTOR") {
      throw new KuorumError("Penawaran ini sudah tidak dalam tahap voting.", 409);
    }

    const putaran = await getPutaranTerakhir(tx, tiketId);
    const vote =
      putaran === null
        ? null
        : await tx.votingKontraktor.findFirst({
            where: {
              pengajuanHargaId: tiketId,
              putaranVote: putaran,
              kontraktorCabang: { kontraktorId },
            },
            select: {
              id: true,
              statusVote: true,
              hasRejectedOnce: true,
              kontraktorCabangId: true,
            },
          });
    if (!vote) {
      throw new KuorumError("Perusahaan Anda tidak diundang pada penawaran ini.", 404);
    }
    if (vote.statusVote !== "MENUNGGU") {
      throw new KuorumError("Perusahaan Anda sudah memberikan respon pada putaran ini.", 409);
    }

    const catatanBersih = catatan?.trim() || null;
    const isBanding = keputusan === "TOLAK" && !vote.hasRejectedOnce;

    if (keputusan === "TOLAK" && !catatanBersih) {
      throw new KuorumError("Catatan argumentasi wajib diisi saat menolak atau banding.");
    }
    if (isBanding && !(typeof usulanHarga === "number" && usulanHarga > 0)) {
      throw new KuorumError("Harga usulan banding wajib diisi dan lebih dari 0.");
    }
    if (isBanding && (!lampiranList || lampiranList.length === 0)) {
      throw new KuorumError("Bukti pembanding pasar wajib diunggah saat mengajukan banding.");
    }
    if (keputusan === "TOLAK" && !isBanding && (usulanHarga || lampiranList?.length)) {
      throw new KuorumError(
        "Kesempatan banding sudah digunakan. Pada putaran ini hanya dapat Setuju atau Tolak."
      );
    }
    if (lampiranList?.some((l) => !POLA_URL_LAMPIRAN_BANDING.test(l.fileUrl))) {
      throw new KuorumError("Lampiran banding tidak valid. Unggah ulang berkas bukti.");
    }

    const sekarang = new Date();
    const updated = await tx.votingKontraktor.updateMany({
      where: { id: vote.id, statusVote: "MENUNGGU" },
      data: {
        statusVote: keputusan,
        tanggalRespon: sekarang,
        usulanHarga: isBanding ? usulanHarga : null,
        catatanPenolakan: keputusan === "TOLAK" ? catatanBersih : null,
        hasRejectedOnce: vote.hasRejectedOnce || keputusan === "TOLAK",
      },
    });
    if (updated.count === 0) {
      throw new KuorumError("Perusahaan Anda sudah memberikan respon pada putaran ini.", 409);
    }

    if (isBanding && lampiranList?.length) {
      await tx.lampiranBanding.createMany({
        data: lampiranList.map((l) => ({
          votingKontraktorId: vote.id,
          namaFile: l.namaFile,
          fileUrl: l.fileUrl,
          ukuranFile: l.ukuranFile ?? null,
        })),
      });
    }

    let diparkir = false;
    if (keputusan === "TOLAK" && vote.hasRejectedOnce) {
      const park = await tx.kontraktorCabang.updateMany({
        where: { id: vote.kontraktorCabangId, statusKeaktifan: "AKTIF" },
        data: {
          statusKeaktifan: "NONAKTIF_SEMENTARA",
          parkedAt: sekarang,
          alasanParked: `Menolak penetapan harga 2x berturut-turut pada tiket ${tiket.nomorTiket}${
            tiket.masterItem ? ` (${tiket.masterItem.namaItem})` : ""
          }.`,
          itemPemicuKode: tiket.masterItem?.kodeMaster ?? tiket.nomorTiket,
        },
      });
      diparkir = park.count > 0;
    }

    await tx.approvalAuditLog.create({
      data: {
        pengajuanHargaId: tiketId,
        userId,
        roleActor: "KONTRAKTOR",
        action:
          keputusan === "SETUJU" ? "VOTE_SETUJU" : isBanding ? "VOTE_BANDING" : "VOTE_TOLAK",
        catatan: diparkir
          ? `${catatanBersih ?? ""} [Rekanan otomatis Parked: tolak 2x berturut-turut]`.trim()
          : catatanBersih,
      },
    });

    const hasilKuorum = await evaluasiPutaran(tx, tiketId, {
      userId: null,
      roleActor: "SYSTEM",
    });

    return { statusVote: keputusan, isBanding, diparkir, hasilKuorum };
  }, TX_OPTIONS);
}

// ============================================================================
// QUERY BACA (MONITORING, PORTAL REKANAN, DAFTAR PARKED)
// ============================================================================

/**
 * Ringkasan kuorum putaran terakhir dalam bentuk kontrak VotingKontraktorItem,
 * siap dipakai VotingKontraktorMonitorCard / PengajuanDetailLayout.
 */
export async function getRingkasanKuorum(tiketId: string) {
  const tiket = await prisma.pengajuanHarga.findUnique({
    where: { id: tiketId },
    select: { id: true, nomorTiket: true, status: true, deadlineVoting: true },
  });
  if (!tiket) throw new KuorumError("Tiket tidak ditemukan.", 404);

  const putaran = await getPutaranTerakhir(prisma, tiketId);
  const rows =
    putaran === null
      ? []
      : await prisma.votingKontraktor.findMany({
          where: { pengajuanHargaId: tiketId, putaranVote: putaran },
          orderBy: { createdAt: "asc" },
          include: {
            kontraktorCabang: { include: { kontraktor: true } },
            lampiranBandingList: true,
          },
        });

  const votingKontraktorList: VotingKontraktorItem[] = rows.map((v) => ({
    id: v.id,
    kontraktorId: v.kontraktorCabang.kontraktorId,
    jenisMitra: v.kontraktorCabang.kontraktor.jenisMitra as "KONTRAKTOR" | "REKANAN",
    namaPerusahaan: v.kontraktorCabang.kontraktor.namaPerusahaan,
    email: v.kontraktorCabang.kontraktor.email,
    statusVote: v.statusVote as StatusVoteKontraktor,
    tanggalVote: v.tanggalRespon?.toISOString(),
    hargaBanding: v.usulanHarga ? v.usulanHarga.toNumber() : undefined,
    catatanBanding: v.catatanPenolakan ?? undefined,
    lampiranBandingList: v.lampiranBandingList.map((l) => ({
      id: l.id,
      namaFile: l.namaFile,
      url: l.fileUrl,
      createdAt: l.uploadedAt.toISOString(),
    })),
  }));

  const total = votingKontraktorList.length;
  const setuju = votingKontraktorList.filter((v) => v.statusVote === "SETUJU").length;
  const target = hitungTargetKuorum(total);

  return {
    tiketId: tiket.id,
    nomorTiket: tiket.nomorTiket,
    status: tiket.status as StatusPengajuanHarga,
    putaran,
    deadlineVoting: tiket.deadlineVoting?.toISOString(),
    votingKontraktorList,
    totalDiundang: total,
    jumlahSetuju: setuju,
    targetKuorum: target,
    kuorumPersentase: total > 0 ? Math.round((setuju / total) * 100) : 0,
    kuorumTerpenuhi: total > 0 && setuju >= target,
  };
}

/**
 * Daftar penawaran untuk satu PT rekanan (isolasi data ketat per kontraktorId).
 * Mengembalikan baris vote putaran terakhir per tiket yang mengundang PT tersebut.
 */
export async function getPenawaranKontraktor(kontraktorId: string) {
  const rows = await prisma.votingKontraktor.findMany({
    where: { kontraktorCabang: { kontraktorId } },
    orderBy: [{ putaranVote: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      pengajuanHargaId: true,
      putaranVote: true,
      statusVote: true,
      hasRejectedOnce: true,
      usulanHarga: true,
      tanggalRespon: true,
      kontraktorCabang: {
        select: {
          cabang: { select: { namaCabang: true } },
        },
      },
      pengajuanHarga: {
        select: {
          id: true,
          nomorTiket: true,
          status: true,
          cakupanHarga: true,
          hargaDitetapkanSNB: true,
          deadlineVoting: true,
          masterItem: {
            select: {
              namaItem: true,
              kodeMaster: true,
              satuan: true,
            },
          },
          divisi: { select: { namaDivisi: true } },
          wilayahCabang: { select: { namaWilayah: true } },
        },
      },
    },
  });

  // Ambil hanya baris putaran terbaru per tiket.
  const terbaru = new Map<string, (typeof rows)[number]>();
  for (const r of rows) {
    if (!terbaru.has(r.pengajuanHargaId)) terbaru.set(r.pengajuanHargaId, r);
  }

  return [...terbaru.values()].map((r) => {
    const p = r.pengajuanHarga;
    return {
      votingId: r.id,
      tiketId: p.id,
      nomorTiket: p.nomorTiket,
      statusTiket: p.status as StatusPengajuanHarga,
      namaItem: p.masterItem?.namaItem ?? "-",
      kodeMaster: p.masterItem?.kodeMaster ?? null,
      satuan: p.masterItem?.satuan ?? null,
      namaDivisi: p.divisi.namaDivisi,
      namaCabang: r.kontraktorCabang.cabang.namaCabang,
      cakupanHarga: p.cakupanHarga,
      namaWilayah: p.wilayahCabang?.namaWilayah ?? null,
      hargaDitawarkan: p.hargaDitetapkanSNB?.toNumber() ?? null,
      deadlineVoting: p.deadlineVoting?.toISOString() ?? null,
      putaran: r.putaranVote,
      statusVote: r.statusVote as StatusVoteKontraktor,
      bolehBanding: !r.hasRejectedOnce,
      usulanHarga: r.usulanHarga?.toNumber() ?? null,
      tanggalRespon: r.tanggalRespon?.toISOString() ?? null,
    };
  });
}

export async function getPenawaranKontraktorPaginated(params: {
  kontraktorId: string;
  tab?: "perlu-respon" | "riwayat";
  query?: string;
  page?: number;
  limit?: number;
}): Promise<{
  items: Awaited<ReturnType<typeof getPenawaranKontraktor>>;
  pagination: PaginationMeta;
  counts: {
    perluRespon: number;
    riwayat: number;
    sudahRespon: number;
    resmi: number;
  };
}> {
  const {
    kontraktorId,
    tab = "perlu-respon",
    query = "",
    page = 1,
    limit = 25,
  } = params;

  const all = await getPenawaranKontraktor(kontraktorId);
  const perluResponSet = new Set<string>();
  const perluRespon: typeof all = [];
  const riwayat: typeof all = [];
  let sudahRespon = 0;
  let resmi = 0;

  for (const p of all) {
    if (p.statusTiket === "PENDING_KONTRAKTOR" && p.statusVote === "MENUNGGU") {
      perluRespon.push(p);
      perluResponSet.add(p.votingId);
    } else {
      riwayat.push(p);
    }
    if (p.statusTiket === "PENDING_KONTRAKTOR" && p.statusVote !== "MENUNGGU") {
      sudahRespon += 1;
    }
    if (p.statusTiket === "RELEASED") {
      resmi += 1;
    }
  }

  const q = query.trim().toLowerCase();
  const baseList = tab === "riwayat" ? riwayat : perluRespon;
  const filtered = q
    ? baseList.filter(
        (p) =>
          p.nomorTiket.toLowerCase().includes(q) ||
          p.namaItem.toLowerCase().includes(q) ||
          p.namaCabang.toLowerCase().includes(q)
      )
    : baseList;

  const paged = paginateArray(filtered, page, limit);

  return {
    items: paged.items,
    pagination: paged.meta,
    counts: {
      perluRespon: perluRespon.length,
      riwayat: riwayat.length,
      sudahRespon,
      resmi,
    },
  };
}

/** Relasi cabang PT rekanan yang sedang Parked, untuk pemberitahuan di portal rekanan. */
export async function getCabangParkedKontraktor(kontraktorId: string) {
  const rows = await prisma.kontraktorCabang.findMany({
    where: { kontraktorId, statusKeaktifan: "NONAKTIF_SEMENTARA" },
    orderBy: { parkedAt: "desc" },
    select: {
      id: true,
      parkedAt: true,
      alasanParked: true,
      cabang: { select: { namaCabang: true } },
      divisi: { select: { namaDivisi: true } },
    },
  });
  return rows.map((r) => ({
    relasiId: r.id,
    namaCabang: r.cabang.namaCabang,
    namaDivisi: r.divisi.namaDivisi,
    parkedAt: r.parkedAt?.toISOString() ?? null,
    alasanParked: r.alasanParked,
  }));
}

/**
 * Detail satu penawaran untuk portal rekanan. Hanya memuat baris vote milik PT
 * yang login (seluruh putaran), tanpa respon rekanan lain maupun rincian AHSP internal.
 * Mengembalikan null bila PT tersebut tidak pernah diundang pada tiket ini.
 */
export async function getDetailPenawaranKontraktor(tiketId: string, kontraktorId: string) {
  const voteList = await prisma.votingKontraktor.findMany({
    where: { pengajuanHargaId: tiketId, kontraktorCabang: { kontraktorId } },
    orderBy: { putaranVote: "desc" },
    include: { lampiranBandingList: { orderBy: { uploadedAt: "asc" } } },
  });
  if (voteList.length === 0) return null;

  const tiket = await prisma.pengajuanHarga.findUniqueOrThrow({
    where: { id: tiketId },
    include: { masterItem: true, divisi: true, cabang: true, wilayahCabang: true },
  });

  const toVote = (v: (typeof voteList)[number]) => ({
    id: v.id,
    putaran: v.putaranVote,
    statusVote: v.statusVote as StatusVoteKontraktor,
    usulanHarga: v.usulanHarga?.toNumber() ?? null,
    catatan: v.catatanPenolakan,
    tanggalRespon: v.tanggalRespon?.toISOString() ?? null,
    lampiranList: v.lampiranBandingList.map((l) => ({
      id: l.id,
      namaFile: l.namaFile,
      url: l.fileUrl,
      ukuranFile: l.ukuranFile,
    })),
  });

  const [terbaru, ...sebelumnya] = voteList;
  const m = tiket.masterItem;

  return {
    tiketId: tiket.id,
    nomorTiket: tiket.nomorTiket,
    statusTiket: tiket.status as StatusPengajuanHarga,
    tanggalPengajuan: tiket.tanggalPengajuan.toISOString().slice(0, 10),
    catatanReview: tiket.catatanReview ?? null,
    namaDivisi: tiket.divisi.namaDivisi,
    namaCabang: tiket.cabang.namaCabang,
    cakupanHarga: tiket.cakupanHarga,
    namaWilayah: tiket.wilayahCabang?.namaWilayah ?? null,
    hargaDitawarkan: tiket.hargaDitetapkanSNB?.toNumber() ?? null,
    deadlineVoting: tiket.deadlineVoting?.toISOString() ?? null,
    item: m
      ? {
          kodeItem: m.kodeItem,
          kodeMaster: m.kodeMaster,
          namaItem: m.namaItem,
          kategori: m.kategori,
          merk: m.merk,
          ukuran: m.ukuran,
          tipe: m.tipe,
          warna: m.warna,
          permukaan: m.permukaan,
          tebal: m.tebal,
          toleransi: m.toleransi,
          lokasi: m.lokasi,
          satuan: m.satuan,
          deskripsi: m.deskripsiOtomatis,
        }
      : null,
    bolehBanding: !terbaru.hasRejectedOnce,
    voteAktif: toVote(terbaru),
    riwayatPutaran: sebelumnya.map(toVote),
  };
}

/**
 * Cakupan cabang wewenang pengguna internal untuk aksi Unpark.
 * SB_SPECIALIST (HO) berwenang lintas cabang; REGIONAL_MANAGER dibatasi
 * cabang induknya ditambah UserCabangCoverage.
 */
export async function getCabangWewenang(
  userId: string,
  role: RoleUser
): Promise<string[] | "SEMUA"> {
  if (role === "SB_SPECIALIST") return "SEMUA";

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { cabangId: true, coverages: { select: { cabangId: true } } },
  });
  if (!user) return [];
  const ids = new Set(user.coverages.map((c) => c.cabangId));
  if (user.cabangId) ids.add(user.cabangId);
  return [...ids];
}

export async function getDaftarRekananParked(cabangWewenang: string[] | "SEMUA") {
  const rows = await prisma.kontraktorCabang.findMany({
    where: {
      statusKeaktifan: "NONAKTIF_SEMENTARA",
      ...(cabangWewenang === "SEMUA" ? {} : { cabangId: { in: cabangWewenang } }),
    },
    orderBy: { parkedAt: "desc" },
    select: {
      id: true,
      kontraktorId: true,
      cabangId: true,
      parkedAt: true,
      alasanParked: true,
      itemPemicuKode: true,
      kontraktor: {
        select: {
          kodeVendor: true,
          namaPerusahaan: true,
          picName: true,
          telepon: true,
        },
      },
      cabang: { select: { namaCabang: true } },
      divisi: { select: { namaDivisi: true } },
    },
  });

  return rows.map((r) => ({
    relasiId: r.id,
    kontraktorId: r.kontraktorId,
    kodeVendor: r.kontraktor.kodeVendor,
    namaPerusahaan: r.kontraktor.namaPerusahaan,
    picName: r.kontraktor.picName,
    telepon: r.kontraktor.telepon,
    cabangId: r.cabangId,
    namaCabang: r.cabang.namaCabang,
    namaDivisi: r.divisi.namaDivisi,
    parkedAt: r.parkedAt?.toISOString() ?? null,
    alasanParked: r.alasanParked,
    itemPemicuKode: r.itemPemicuKode,
  }));
}

/** Riwayat pemulihan (Unpark) terakhir dalam cakupan wewenang, untuk jejak audit di layar. */
export async function getRiwayatUnpark(cabangWewenang: string[] | "SEMUA", limit = 20) {
  const rows = await prisma.kontraktorCabang.findMany({
    where: {
      unparkedAt: { not: null },
      ...(cabangWewenang === "SEMUA" ? {} : { cabangId: { in: cabangWewenang } }),
    },
    orderBy: { unparkedAt: "desc" },
    take: limit,
    select: {
      id: true,
      statusKeaktifan: true,
      unparkedAt: true,
      unparkedBy: true,
      unparkReason: true,
      kontraktor: { select: { kodeVendor: true, namaPerusahaan: true } },
      cabang: { select: { namaCabang: true } },
      divisi: { select: { namaDivisi: true } },
    },
  });

  const userIds = [...new Set(rows.map((r) => r.unparkedBy).filter((id): id is string => !!id))];
  const users = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, fullName: true, role: true },
  });
  const userMap = new Map(users.map((u) => [u.id, u]));

  return rows.map((r) => ({
    relasiId: r.id,
    namaPerusahaan: r.kontraktor.namaPerusahaan,
    kodeVendor: r.kontraktor.kodeVendor,
    namaCabang: r.cabang.namaCabang,
    namaDivisi: r.divisi.namaDivisi,
    statusKeaktifan: r.statusKeaktifan,
    unparkedAt: r.unparkedAt!.toISOString(),
    unparkedOleh: r.unparkedBy ? (userMap.get(r.unparkedBy)?.fullName ?? "Pengguna dihapus") : "-",
    unparkReason: r.unparkReason,
  }));
}

export async function getNamaCabang(cabangIds: string[]) {
  const rows = await prisma.cabang.findMany({
    where: { id: { in: cabangIds } },
    select: { namaCabang: true },
    orderBy: { namaCabang: "asc" },
  });
  return rows.map((r) => r.namaCabang);
}

export interface UnparkParams {
  relasiId: string;
  userId: string;
  role: RoleUser;
  alasan: string;
}

/**
 * Aksi tunggal "Aktifkan Kembali" (Unpark). Mediasi diselesaikan di luar sistem,
 * sistem hanya mencatat siapa, kapan, dan alasan pemulihan.
 */
export async function unparkKontraktorCabang({ relasiId, userId, role, alasan }: UnparkParams) {
  const alasanBersih = alasan.trim();
  if (!alasanBersih) {
    throw new KuorumError("Alasan pengaktifan kembali wajib diisi.");
  }

  const relasi = await prisma.kontraktorCabang.findUnique({
    where: { id: relasiId },
    select: { id: true, cabangId: true, statusKeaktifan: true },
  });
  if (!relasi) throw new KuorumError("Relasi rekanan cabang tidak ditemukan.", 404);

  const wewenang = await getCabangWewenang(userId, role);
  if (wewenang !== "SEMUA" && !wewenang.includes(relasi.cabangId)) {
    throw new KuorumError("Cabang rekanan ini di luar cakupan wewenang Anda.", 403);
  }
  if (relasi.statusKeaktifan !== "NONAKTIF_SEMENTARA") {
    throw new KuorumError("Rekanan ini tidak sedang berstatus Parked.", 409);
  }

  const updated = await prisma.kontraktorCabang.updateMany({
    where: { id: relasiId, statusKeaktifan: "NONAKTIF_SEMENTARA" },
    data: {
      statusKeaktifan: "AKTIF",
      unparkedAt: new Date(),
      unparkedBy: userId,
      unparkReason: alasanBersih,
    },
  });
  if (updated.count === 0) {
    throw new KuorumError("Rekanan ini sudah diaktifkan kembali.", 409);
  }

  return { relasiId, statusKeaktifan: "AKTIF" as const };
}
