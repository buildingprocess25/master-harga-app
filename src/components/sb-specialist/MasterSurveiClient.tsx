"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  History,
  Loader2,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Power,
  Store,
  Tag,
  User,
  Wrench,
  X,
} from "lucide-react";
import Swal from "sweetalert2";
import type {
  BarisKomponenSurvei,
  BarisMasterToko,
  BarisRiwayatSurvei,
  MasterSurveiData,
} from "@/lib/services/master-survei-service";
import {
  setStatusMasterTokoSnbAction,
  simpanMasterTokoSnbAction,
} from "@/app/sb-specialist/actions";
import { RingkasanBiayaMaterial } from "@/components/global/RingkasanBiayaMaterial";
import { RincianSurvei3TokoCard } from "@/components/global/RincianSurvei3TokoCard";
import {
  ModalRiwayatHarga,
  RingkasanTrendBadge,
} from "@/components/global/ModalRiwayatHarga";
import type { EntitasRiwayatHargaKey } from "@/lib/riwayat-harga-util";
import { cn, formatRupiah, formatTanggal } from "@/lib/utils";
import type { SurveyTokoItem } from "@/types";

interface TokoFormState {
  id?: string;
  cabangId: string;
  wilayahCabangId: string;
  namaToko: string;
  alamat: string;
  kota: string;
  kontakPic: string;
  telepon: string;
}

interface DetailSurveiModalData {
  judul: string;
  subjudul: string;
  namaMaterial: string;
  surveiList: SurveyTokoItem[];
  hargaAcuanSaatIni: number | null;
}

const INPUT_CLS =
  "w-full px-3 py-2 rounded-xl border-2 border-slate-300 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:border-[#005BAC]";

export interface MasterSurveiActiveFilters {
  divisi?: string;
  cabang?: string;
  kategori?: string;
  kategoriMaterial?: string;
  wilayah?: string;
  q?: string;
}

export function MasterSurveiClient({
  data,
  activeFilters = {},
}: {
  data: MasterSurveiData;
  activeFilters?: MasterSurveiActiveFilters;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<
    "acuan_koefisien" | "riwayat_survei" | "master_toko"
  >("acuan_koefisien");

  const [detailModal, setDetailModal] = useState<DetailSurveiModalData | null>(
    null
  );
  const [cabangModalKomponen, setCabangModalKomponen] =
    useState<BarisKomponenSurvei | null>(null);
  const [tokoForm, setTokoForm] = useState<TokoFormState | null>(null);
  const [riwayatTarget, setRiwayatTarget] = useState<{
    entitas: EntitasRiwayatHargaKey;
    id: string;
    nama: string;
  } | null>(null);

  const bukaModalTambahToko = () => {
    const firstCabang = data.cabangList[0];
    setTokoForm({
      cabangId: firstCabang?.id ?? "",
      wilayahCabangId: "",
      namaToko: "",
      alamat: "",
      kota: firstCabang?.namaCabang ?? "",
      kontakPic: "",
      telepon: "",
    });
  };

  const bukaModalEditToko = (t: BarisMasterToko) => {
    setTokoForm({
      id: t.id,
      cabangId: t.cabangId,
      wilayahCabangId: t.wilayahCabangId ?? "",
      namaToko: t.namaToko,
      alamat: t.alamat,
      kota: t.kota,
      kontakPic: t.kontakPic ?? "",
      telepon: t.telepon ?? "",
    });
  };

  const handleSimpanToko = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokoForm) return;
    if (!tokoForm.namaToko.trim() || !tokoForm.alamat.trim() || !tokoForm.cabangId) {
      Swal.fire({
        icon: "warning",
        title: "Data Belum Lengkap",
        text: "Cabang, nama toko, dan alamat wajib diisi.",
        confirmButtonColor: "#005BAC",
      });
      return;
    }

    startTransition(async () => {
      const res = await simpanMasterTokoSnbAction({
        id: tokoForm.id,
        cabangId: tokoForm.cabangId,
        wilayahCabangId: tokoForm.wilayahCabangId || null,
        namaToko: tokoForm.namaToko,
        alamat: tokoForm.alamat,
        kota: tokoForm.kota,
        kontakPic: tokoForm.kontakPic || null,
        telepon: tokoForm.telepon || null,
      });
      await Swal.fire({
        icon: res.success ? "success" : "error",
        title: res.success ? "Tersimpan" : "Gagal",
        text: res.message,
        confirmButtonColor: "#005BAC",
      });
      if (res.success) {
        setTokoForm(null);
        router.refresh();
      }
    });
  };

  const handleToggleToko = async (t: BarisMasterToko) => {
    const aktif = !t.isActive;
    const confirm = await Swal.fire({
      title: aktif
        ? `Aktifkan "${t.namaToko}"?`
        : `Nonaktifkan "${t.namaToko}"?`,
      text: aktif
        ? "Toko akan muncul kembali pada pilihan survei Building Coordinator."
        : "Toko tidak akan muncul lagi untuk survei baru, riwayat survei lama tetap tersimpan.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: aktif ? "#059669" : "#ED1C24",
      cancelButtonColor: "#64748b",
      confirmButtonText: aktif ? "Ya, Aktifkan" : "Ya, Nonaktifkan",
      cancelButtonText: "Batal",
    });
    if (!confirm.isConfirmed) return;

    startTransition(async () => {
      const res = await setStatusMasterTokoSnbAction({ id: t.id, aktif });
      await Swal.fire({
        icon: res.success ? "success" : "error",
        title: res.success ? "Berhasil" : "Gagal",
        text: res.message,
        confirmButtonColor: "#005BAC",
      });
      if (res.success) router.refresh();
    });
  };

  const renderBadgeKategori = (kat: string) =>
    kat === "ALAT" ? (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold uppercase">
        <Wrench className="w-3 h-3" />
        Peralatan
      </span>
    ) : null;

  const selectedCabangObj = tokoForm
    ? data.cabangList.find((c) => c.id === tokoForm.cabangId)
    : undefined;

  return (
    <>
      {/* Navigasi 3 Tab Solid */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-3 border-b-2 border-slate-200 bg-slate-50">
        <div className="flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab("acuan_koefisien")}
            className={cn(
              "inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap",
              activeTab === "acuan_koefisien"
                ? "border-[#005BAC] text-[#005BAC] bg-white rounded-t-xl"
                : "border-transparent text-slate-600 hover:text-slate-900"
            )}
          >
            <Tag className="w-3.5 h-3.5" />
            <span>Bahan &amp; Peralatan</span>
            <span
              className={cn(
                "px-2 py-0.5 rounded-full text-[10px] font-black",
                activeTab === "acuan_koefisien"
                  ? "bg-[#005BAC] text-white"
                  : "bg-slate-600 text-white"
              )}
            >
              {data.totalKomponen}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("riwayat_survei")}
            className={cn(
              "inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap",
              activeTab === "riwayat_survei"
                ? "border-[#005BAC] text-[#005BAC] bg-white rounded-t-xl"
                : "border-transparent text-slate-600 hover:text-slate-900"
            )}
          >
            <History className="w-3.5 h-3.5" />
            <span>Riwayat Survei Toko</span>
            <span
              className={cn(
                "px-2 py-0.5 rounded-full text-[10px] font-black",
                activeTab === "riwayat_survei"
                  ? "bg-[#005BAC] text-white"
                  : "bg-slate-600 text-white"
              )}
            >
              {data.riwayatSurvei.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("master_toko")}
            className={cn(
              "inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap",
              activeTab === "master_toko"
                ? "border-[#005BAC] text-[#005BAC] bg-white rounded-t-xl"
                : "border-transparent text-slate-600 hover:text-slate-900"
            )}
          >
            <Store className="w-3.5 h-3.5" />
            <span>Master Toko / Supplier</span>
            <span
              className={cn(
                "px-2 py-0.5 rounded-full text-[10px] font-black",
                activeTab === "master_toko"
                  ? "bg-[#005BAC] text-white"
                  : "bg-slate-600 text-white"
              )}
            >
              {data.masterTokoList.length}
            </span>
          </button>
        </div>

        {activeTab === "master_toko" && (
          <button
            type="button"
            onClick={bukaModalTambahToko}
            className="mb-2 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#005BAC] hover:bg-blue-700 text-white text-xs font-bold cursor-pointer shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Toko</span>
          </button>
        )}
      </div>

      {/* TAB 1: BAHAN & PERALATAN */}
      {activeTab === "acuan_koefisien" && (
        <div className="overflow-x-auto">
          {data.komponenSurvei.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-500 font-medium">
              Tidak ada komponen Bahan atau Peralatan yang cocok dengan filter.
            </p>
          ) : (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100 text-slate-700 font-bold border-b-2 border-slate-200 text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="py-3 pl-4 pr-2">Item Material &amp; Spesifikasi</th>
                  <th className="py-3 px-2">Kategori / Sub Kategori</th>
                  <th className="py-3 px-2">Wilayah</th>
                  <th className="py-3 px-2 text-right">Harga Acuan Cabang</th>
                  <th className="py-3 px-2">Survei Toko Terbaru</th>
                  <th className="py-3 px-2 text-right">Rata-Rata Survei</th>
                  <th className="py-3 pl-2 pr-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-slate-100">
                {data.komponenSurvei.map((k: BarisKomponenSurvei) => {
                  const rata = k.latestSurvei?.rataRataHarga ?? 0;
                  const badgeKat = renderBadgeKategori(k.kategori);
                  const singleEntry =
                    k.hargaCabangList.length === 1 ? k.hargaCabangList[0] : null;
                  const { jumlahCabang, minHarga, maxHarga } = k.ringkasanCabang;
                  const acuanTerbaruSurveiCabang = k.latestSurvei
                    ? k.hargaCabangList.find(
                        (c) => c.namaCabang === k.latestSurvei?.namaCabang
                      )?.hargaAcuan ?? null
                    : null;

                  const bukaModalRincian = () => {
                    if (!k.latestSurvei) return;
                    setDetailModal({
                      judul: `Hasil Survei: ${k.namaKomponen}`,
                      subjudul: `Cabang ${k.latestSurvei.namaCabang}${k.latestSurvei.namaWilayah ? ` (${k.latestSurvei.namaWilayah})` : ""} · ${formatTanggal(k.latestSurvei.tanggalPengajuan)}`,
                      namaMaterial: k.namaKomponen,
                      surveiList: k.latestSurvei.tokoList,
                      hargaAcuanSaatIni: acuanTerbaruSurveiCabang ?? k.hargaAcuanDefault,
                    });
                  };

                  return (
                    <tr key={k.id} className="align-top hover:bg-slate-50">
                      <td className="py-3 pl-4 pr-2 min-w-64">
                        <div className="font-bold text-slate-900">
                          {k.itemMaterial || k.namaKomponen}
                        </div>
                        {(k.merek || k.spesifikasi) && (
                          <div className="text-[11px] text-slate-600 mt-0.5">
                            {[k.merek, k.spesifikasi].filter(Boolean).join(" · ")}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="text-[11px] text-slate-600 font-medium">
                            Satuan: {k.satuan} · Koef: {k.nilaiKoefisienDefault}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-2 min-w-44">
                        <div className="text-[11px] font-bold text-slate-900">
                          {k.kategoriMaterial || k.namaDivisi}
                        </div>
                        {k.subKategori && (
                          <div className="text-[11px] text-slate-600 mt-0.5">
                            {k.subKategori}
                          </div>
                        )}
                        {badgeKat && <div className="mt-1">{badgeKat}</div>}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        {k.cakupanWilayah && k.cakupanWilayah !== "UMUM" ? (
                          <span className="inline-block px-2 py-0.5 rounded bg-[#EA580C] text-white text-[10px] font-bold uppercase">
                            {k.cakupanWilayah}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-600 font-semibold">
                            {k.cakupanWilayah || "UMUM"}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                        {singleEntry ? (
                          <div>
                            <div>{formatRupiah(singleEntry.hargaAcuan)}</div>
                            <div className="mt-0.5 flex items-center justify-end gap-1.5 font-sans">
                              <span className="px-2 py-0.5 rounded bg-[#005BAC] text-white text-[10px] font-bold">
                                {singleEntry.namaCabang}
                              </span>
                            </div>
                            <RingkasanTrendBadge ringkasan={singleEntry.riwayatHarga} />
                          </div>
                        ) : jumlahCabang > 1 && minHarga !== null && maxHarga !== null ? (
                          <div>
                            <div>
                              {minHarga === maxHarga
                                ? formatRupiah(minHarga)
                                : `${formatRupiah(minHarga)} – ${formatRupiah(maxHarga)}`}
                            </div>
                            <div className="mt-1 flex justify-end font-sans">
                              <span className="px-2 py-0.5 rounded bg-[#005BAC] text-white text-[10px] font-bold">
                                {jumlahCabang} Cabang
                              </span>
                            </div>
                          </div>
                        ) : k.hargaAcuanDefault !== null ? (
                          <div>
                            <div>{formatRupiah(k.hargaAcuanDefault)}</div>
                            <div className="mt-0.5 font-sans text-[10px] font-bold text-slate-500">
                              Default
                            </div>
                          </div>
                        ) : (
                          <span className="font-sans text-[11px] font-medium text-slate-400">
                            Belum rilis
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-2 min-w-60">
                        {k.latestSurvei ? (
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5 font-semibold text-slate-800">
                              <span>
                                {k.latestSurvei.namaCabang}
                                {k.latestSurvei.namaWilayah
                                  ? ` (${k.latestSurvei.namaWilayah})`
                                  : ""}
                              </span>
                              <span className="text-[11px] font-mono text-slate-500">
                                · {formatTanggal(k.latestSurvei.tanggalPengajuan)}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {k.latestSurvei.tokoList
                                .map((t) => `${t.namaToko}: ${formatRupiah(t.harga)}`)
                                .join(" | ")}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">
                            Belum ada data survei toko
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-2 text-right whitespace-nowrap">
                        {rata > 0 ? (
                          <div>
                            <span className="font-mono tabular-nums font-black text-[#005BAC] text-sm">
                              {formatRupiah(rata)}
                            </span>
                            {acuanTerbaruSurveiCabang !== null &&
                              Math.round(acuanTerbaruSurveiCabang) === Math.round(rata) && (
                                <span className="block text-[10px] font-bold text-emerald-700 mt-0.5">
                                  Acuan Cabang Aktif
                                </span>
                              )}
                          </div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-3 pl-2 pr-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (singleEntry) {
                                setRiwayatTarget({
                                  entitas: "HARGA_KOEFISIEN_CABANG",
                                  id: singleEntry.id,
                                  nama: `${k.namaKomponen} (${singleEntry.namaCabang})`,
                                });
                              } else if (k.hargaCabangList.length > 1) {
                                setCabangModalKomponen(k);
                              } else {
                                setRiwayatTarget({
                                  entitas: "MASTER_KOEFISIEN",
                                  id: k.id,
                                  nama: k.namaKomponen,
                                });
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border-2 border-slate-700 bg-white text-slate-800 hover:bg-slate-800 hover:text-white text-[11px] font-bold transition-colors cursor-pointer"
                          >
                            <History className="w-3.5 h-3.5" />
                            <span>Riwayat</span>
                          </button>
                          {k.hargaCabangList.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setCabangModalKomponen(k)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border-2 border-[#005BAC] bg-white text-[#005BAC] hover:bg-[#005BAC] hover:text-white text-[11px] font-bold transition-colors cursor-pointer"
                            >
                              <Building2 className="w-3.5 h-3.5" />
                              <span>Detail Cabang</span>
                            </button>
                          )}
                          {k.latestSurvei && (
                            <button
                              type="button"
                              onClick={bukaModalRincian}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border-2 border-slate-300 bg-white text-slate-700 hover:border-[#005BAC] hover:text-[#005BAC] text-[11px] font-bold cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Rincian</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {data.jumlahHalaman > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t-2 border-slate-200 bg-white text-xs text-slate-700">
              <span className="font-medium">
                Menampilkan {(data.halaman - 1) * data.pageSize + 1}–
                {Math.min(data.halaman * data.pageSize, data.totalKomponen)} dari{" "}
                {data.totalKomponen} item
              </span>
              <div className="inline-flex items-center gap-2">
                {(() => {
                  const buildHref = (targetPage: number) => {
                    const p = new URLSearchParams();
                    for (const [k, v] of Object.entries(activeFilters)) {
                      if (v) p.set(k, v);
                    }
                    p.set("page", String(targetPage));
                    return `/sb-specialist/master-survei?${p.toString()}`;
                  };
                  return (
                    <>
                      {data.halaman > 1 ? (
                        <Link
                          href={buildHref(data.halaman - 1)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border-2 border-slate-300 bg-white font-bold text-slate-700 hover:border-[#005BAC] hover:text-[#005BAC]"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" /> Sebelumnya
                        </Link>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border-2 border-slate-200 bg-slate-100 font-bold text-slate-400">
                          <ChevronLeft className="w-3.5 h-3.5" /> Sebelumnya
                        </span>
                      )}
                      <span className="font-bold text-slate-900 px-1">
                        {data.halaman} / {data.jumlahHalaman}
                      </span>
                      {data.halaman < data.jumlahHalaman ? (
                        <Link
                          href={buildHref(data.halaman + 1)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border-2 border-slate-300 bg-white font-bold text-slate-700 hover:border-[#005BAC] hover:text-[#005BAC]"
                        >
                          Berikutnya <ChevronRight className="w-3.5 h-3.5" />
                        </Link>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border-2 border-slate-200 bg-slate-100 font-bold text-slate-400">
                          Berikutnya <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: RIWAYAT SURVEI 3 TOKO */}
      {activeTab === "riwayat_survei" && (
        <div className="overflow-x-auto">
          {data.riwayatSurvei.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-500 font-medium">
              Belum ada riwayat survei toko yang sesuai filter.
            </p>
          ) : (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100 text-slate-700 font-bold border-b-2 border-slate-200 text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="py-3 pl-4 pr-2">Cabang &amp; Tanggal</th>
                  <th className="py-3 px-2">Komponen &amp; Item</th>
                  <th className="py-3 px-2">Hasil Survei Toko</th>
                  <th className="py-3 px-2 text-right">Rata-Rata Survei</th>
                  <th className="py-3 pl-2 pr-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-slate-100">
                {data.riwayatSurvei.map((r: BarisRiwayatSurvei) => {
                  const isAcuanAktif =
                    r.hargaAcuanCabang !== null &&
                    Math.round(r.rataRataHarga) === Math.round(r.hargaAcuanCabang);

                  return (
                    <tr key={r.id} className="align-top hover:bg-slate-50">
                      <td className="py-3 pl-4 pr-2 whitespace-nowrap">
                        <div className="font-bold text-slate-900">
                          {r.namaCabang}
                          {r.namaWilayah ? ` · ${r.namaWilayah}` : ""}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                          {formatTanggal(r.tanggalPengajuan)}
                        </div>
                      </td>
                      <td className="py-3 px-2 min-w-52">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-slate-900">
                            {r.namaKomponen}
                          </span>
                          {renderBadgeKategori(r.kategori)}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Item: {r.namaItem}
                        </div>
                      </td>
                      <td className="py-3 px-2 min-w-60 space-y-0.5 text-[11px] text-slate-700">
                        {r.tokoList.map((t) => (
                          <div key={t.id} className="flex justify-between gap-2">
                            <span className="truncate font-medium">
                              {t.urutanToko}. {t.namaToko}
                            </span>
                            <span className="font-mono font-bold text-slate-900">
                              {formatRupiah(t.harga)}
                            </span>
                          </div>
                        ))}
                      </td>
                      <td className="py-3 px-2 text-right whitespace-nowrap">
                        <div className="font-mono tabular-nums font-black text-[#005BAC] text-sm">
                          {formatRupiah(r.rataRataHarga)}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Acuan Cabang:{" "}
                          {r.hargaAcuanCabang !== null
                            ? formatRupiah(r.hargaAcuanCabang)
                            : "-"}
                        </div>
                      </td>
                      <td className="py-3 pl-2 pr-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setDetailModal({
                                judul: `Hasil Survei: ${r.namaKomponen}`,
                                subjudul: `Cabang ${r.namaCabang}${r.namaWilayah ? ` (${r.namaWilayah})` : ""} · ${formatTanggal(r.tanggalPengajuan)}`,
                                namaMaterial: r.namaKomponen,
                                surveiList: r.tokoList,
                                hargaAcuanSaatIni: r.hargaAcuanCabang ?? r.hargaAcuanDefault,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border-2 border-slate-300 bg-white text-slate-700 hover:border-[#005BAC] hover:text-[#005BAC] text-[11px] font-bold cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Rincian</span>
                          </button>
                          {isAcuanAktif && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 text-white text-[11px] font-bold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Acuan Aktif</span>
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {data.jumlahHalaman > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t-2 border-slate-200 bg-white text-xs text-slate-700">
              <span className="font-medium">
                Menampilkan {(data.halaman - 1) * data.pageSize + 1}–
                {Math.min(data.halaman * data.pageSize, data.totalKomponen)} dari{" "}
                {data.totalKomponen} item
              </span>
              <div className="inline-flex items-center gap-2">
                {(() => {
                  const buildHref = (targetPage: number) => {
                    const p = new URLSearchParams();
                    for (const [k, v] of Object.entries(activeFilters)) {
                      if (v) p.set(k, v);
                    }
                    p.set("page", String(targetPage));
                    return `/sb-specialist/master-survei?${p.toString()}`;
                  };
                  return (
                    <>
                      {data.halaman > 1 ? (
                        <Link
                          href={buildHref(data.halaman - 1)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border-2 border-slate-300 bg-white font-bold text-slate-700 hover:border-[#005BAC] hover:text-[#005BAC]"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" /> Sebelumnya
                        </Link>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border-2 border-slate-200 bg-slate-100 font-bold text-slate-400">
                          <ChevronLeft className="w-3.5 h-3.5" /> Sebelumnya
                        </span>
                      )}
                      <span className="font-bold text-slate-900 px-1">
                        {data.halaman} / {data.jumlahHalaman}
                      </span>
                      {data.halaman < data.jumlahHalaman ? (
                        <Link
                          href={buildHref(data.halaman + 1)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border-2 border-slate-300 bg-white font-bold text-slate-700 hover:border-[#005BAC] hover:text-[#005BAC]"
                        >
                          Berikutnya <ChevronRight className="w-3.5 h-3.5" />
                        </Link>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border-2 border-slate-200 bg-slate-100 font-bold text-slate-400">
                          Berikutnya <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MASTER TOKO / SUPPLIER */}
      {activeTab === "master_toko" && (
        <div className="overflow-x-auto">
          {data.masterTokoList.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-500 font-medium">
              Belum ada toko terdaftar yang cocok dengan filter.
            </p>
          ) : (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100 text-slate-700 font-bold border-b-2 border-slate-200 text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="py-3 pl-4 pr-2">Nama Toko &amp; Alamat</th>
                  <th className="py-3 px-2">Cabang &amp; Wilayah</th>
                  <th className="py-3 px-2">Kontak PIC</th>
                  <th className="py-3 px-2 text-center">Dipakai</th>
                  <th className="py-3 px-2 text-center">Status</th>
                  <th className="py-3 pl-2 pr-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-slate-100">
                {data.masterTokoList.map((t: BarisMasterToko) => (
                  <tr
                    key={t.id}
                    className={cn(
                      "align-top hover:bg-slate-50",
                      !t.isActive && "bg-slate-100 text-slate-500"
                    )}
                  >
                    <td className="py-3 pl-4 pr-2 min-w-64">
                      <div className="font-bold text-slate-900">{t.namaToko}</div>
                      <div className="text-[11px] text-slate-600 flex items-start gap-1 mt-0.5">
                        <MapPin className="w-3 h-3 shrink-0 mt-0.5 text-slate-400" />
                        <span>
                          {t.alamat} ({t.kota})
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-2 whitespace-nowrap">
                      <div className="font-bold text-slate-800">
                        {t.namaCabang}
                      </div>
                      {t.namaWilayah && (
                        <div className="text-[11px] text-slate-500">
                          Wilayah: {t.namaWilayah}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-2 whitespace-nowrap text-[11px]">
                      <div className="flex items-center gap-1 text-slate-700 font-medium">
                        <User className="w-3 h-3 text-slate-400" />
                        <span>{t.kontakPic || "-"}</span>
                      </div>
                      <div className="flex items-center gap-1 text-slate-500 font-mono mt-0.5">
                        <Phone className="w-3 h-3 text-slate-400" />
                        <span>{t.telepon || "-"}</span>
                      </div>
                    </td>
                    <td className="py-3 px-2 text-center font-mono font-bold text-slate-700">
                      {t.dipakaiCount}x
                    </td>
                    <td className="py-3 px-2 text-center">
                      {t.isActive ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold uppercase">
                          Aktif
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-slate-600 text-white text-[10px] font-bold uppercase">
                          Nonaktif
                        </span>
                      )}
                    </td>
                    <td className="py-3 pl-2 pr-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => bukaModalEditToko(t)}
                          className="p-1.5 rounded-lg border-2 border-slate-300 bg-white text-slate-700 hover:border-[#005BAC] hover:text-[#005BAC] cursor-pointer"
                          title="Ubah data toko"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleToko(t)}
                          disabled={pending}
                          className={cn(
                            "p-1.5 rounded-lg border-2 bg-white cursor-pointer transition-colors",
                            t.isActive
                              ? "border-slate-300 text-slate-600 hover:border-[#ED1C24] hover:bg-[#ED1C24] hover:text-white"
                              : "border-emerald-600 text-emerald-700 hover:bg-emerald-600 hover:text-white"
                          )}
                          title={t.isActive ? "Nonaktifkan toko" : "Aktifkan toko"}
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {data.jumlahHalaman > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t-2 border-slate-200 bg-white text-xs text-slate-700">
              <span className="font-medium">
                Menampilkan {(data.halaman - 1) * data.pageSize + 1}–
                {Math.min(data.halaman * data.pageSize, data.totalKomponen)} dari{" "}
                {data.totalKomponen} item
              </span>
              <div className="inline-flex items-center gap-2">
                {(() => {
                  const buildHref = (targetPage: number) => {
                    const p = new URLSearchParams();
                    for (const [k, v] of Object.entries(activeFilters)) {
                      if (v) p.set(k, v);
                    }
                    p.set("page", String(targetPage));
                    return `/sb-specialist/master-survei?${p.toString()}`;
                  };
                  return (
                    <>
                      {data.halaman > 1 ? (
                        <Link
                          href={buildHref(data.halaman - 1)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border-2 border-slate-300 bg-white font-bold text-slate-700 hover:border-[#005BAC] hover:text-[#005BAC]"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" /> Sebelumnya
                        </Link>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border-2 border-slate-200 bg-slate-100 font-bold text-slate-400">
                          <ChevronLeft className="w-3.5 h-3.5" /> Sebelumnya
                        </span>
                      )}
                      <span className="font-bold text-slate-900 px-1">
                        {data.halaman} / {data.jumlahHalaman}
                      </span>
                      {data.halaman < data.jumlahHalaman ? (
                        <Link
                          href={buildHref(data.halaman + 1)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border-2 border-slate-300 bg-white font-bold text-slate-700 hover:border-[#005BAC] hover:text-[#005BAC]"
                        >
                          Berikutnya <ChevronRight className="w-3.5 h-3.5" />
                        </Link>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border-2 border-slate-200 bg-slate-100 font-bold text-slate-400">
                          Berikutnya <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODAL RINCIAN SURVEI 3 TOKO */}
      {detailModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-start justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white border-2 border-slate-300 rounded-2xl shadow-xl max-w-4xl w-full my-8 overflow-hidden">
            <div className="px-5 py-4 bg-slate-50 border-b-2 border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-black text-slate-900">
                  {detailModal.judul}
                </h2>
                <p className="text-xs text-slate-600 font-medium">
                  {detailModal.subjudul}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailModal(null)}
                className="p-2 rounded-xl border-2 border-slate-300 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              <RingkasanBiayaMaterial
                surveiList={detailModal.surveiList}
                namaMaterial={detailModal.namaMaterial}
              />
              <RincianSurvei3TokoCard
                surveiList={detailModal.surveiList}
                materialName={detailModal.namaMaterial}
                readonly={true}
              />
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t-2 border-slate-200 flex items-center justify-between gap-3">
              <div className="text-xs text-slate-700 font-semibold">
                Harga Acuan Cabang saat ini:{" "}
                <span className="font-mono font-black text-slate-900">
                  {detailModal.hargaAcuanSaatIni !== null
                    ? formatRupiah(detailModal.hargaAcuanSaatIni)
                    : "-"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDetailModal(null)}
                className="px-4 py-2 rounded-xl border-2 border-slate-300 bg-white text-slate-700 hover:bg-slate-100 text-xs font-bold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DETAIL HARGA ACUAN PER CABANG */}
      {cabangModalKomponen && (
        <div
          role="dialog"
          aria-modal="true"
          style={{ zIndex: 1020 }}
          className="fixed inset-0 bg-black/60 flex items-start justify-center p-4 overflow-y-auto"
          onClick={() => setCabangModalKomponen(null)}
        >
          <div
            className="bg-white border-2 border-slate-300 rounded-2xl shadow-xl max-w-4xl w-full my-8 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-white border-b-2 border-slate-200 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#005BAC] text-white flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-black text-slate-900">
                    Harga Acuan per Cabang: {cabangModalKomponen.namaKomponen}
                  </h2>
                  <p className="text-xs text-slate-600 font-medium">
                    {cabangModalKomponen.namaDivisi} · Satuan {cabangModalKomponen.satuan} ·{" "}
                    {cabangModalKomponen.hargaCabangList.length} Cabang Rilis
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCabangModalKomponen(null)}
                aria-label="Tutup modal detail cabang"
                className="p-2 rounded-xl border-2 border-slate-300 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 bg-slate-50 max-h-[70vh] overflow-y-auto">
              <div className="bg-white border-2 border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-100 text-slate-700 font-bold border-b-2 border-slate-200 text-[11px] uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3">Cabang</th>
                      <th className="py-2.5 px-3 text-right">Harga Acuan &amp; Tren</th>
                      <th className="py-2.5 px-3">Sumber Rilis</th>
                      <th className="py-2.5 px-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {cabangModalKomponen.hargaCabangList.map((hc) => (
                      <tr key={hc.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900">
                            {hc.namaCabang}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {hc.kodeCabang} · {hc.regional}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <div className="font-black text-slate-900">
                            {formatRupiah(hc.hargaAcuan)}
                          </div>
                          <RingkasanTrendBadge ringkasan={hc.riwayatHarga} />
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={cn(
                                "px-2 py-0.5 rounded text-white text-[10px] font-bold uppercase",
                                hc.cakupanHarga === "KHUSUS_WILAYAH"
                                  ? "bg-amber-600"
                                  : "bg-[#005BAC]"
                              )}
                            >
                              {hc.cakupanHarga === "KHUSUS_WILAYAH"
                                ? hc.namaWilayahSumber
                                  ? `Wilayah ${hc.namaWilayahSumber}`
                                  : "Wilayah"
                                : "Induk"}
                            </span>
                            {hc.nomorTiket && (
                              <span className="px-2 py-0.5 rounded bg-slate-800 text-white font-mono text-[10px] font-bold">
                                {hc.nomorTiket}
                              </span>
                            )}
                          </div>
                          <div className="mt-1 text-[11px] font-mono text-slate-500">
                            Berlaku {formatTanggal(hc.berlakuSejak)}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              setRiwayatTarget({
                                entitas: "HARGA_KOEFISIEN_CABANG",
                                id: hc.id,
                                nama: `${cabangModalKomponen.namaKomponen} (${hc.namaCabang})`,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border-2 border-slate-700 bg-white text-slate-800 hover:bg-slate-800 hover:text-white text-[11px] font-bold transition-colors cursor-pointer"
                          >
                            <History className="w-3.5 h-3.5" />
                            <span>Riwayat</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="px-5 py-3 bg-white border-t-2 border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setCabangModalKomponen(null)}
                className="px-4 py-2 rounded-xl border-2 border-slate-300 bg-white text-slate-700 hover:bg-slate-100 text-xs font-bold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL TAMBAH / EDIT TOKO */}
      {tokoForm && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSimpanToko}
            className="bg-white border-2 border-slate-300 rounded-2xl shadow-xl max-w-lg w-full p-5 space-y-3"
          >
            <div className="flex items-center justify-between border-b-2 border-slate-200 pb-3">
              <h2 className="text-sm font-black text-slate-900">
                {tokoForm.id ? "Ubah Data Toko Survei" : "Tambah Toko Survei Baru"}
              </h2>
              <button
                type="button"
                onClick={() => setTokoForm(null)}
                className="p-1.5 rounded-lg border-2 border-slate-300 text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Cabang
                </label>
                <select
                  value={tokoForm.cabangId}
                  onChange={(e) => {
                    const cb = data.cabangList.find((c) => c.id === e.target.value);
                    setTokoForm({
                      ...tokoForm,
                      cabangId: e.target.value,
                      wilayahCabangId: "",
                      kota: tokoForm.kota || cb?.namaCabang || "",
                    });
                  }}
                  className={INPUT_CLS}
                >
                  {data.cabangList.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.namaCabang}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Wilayah (Opsional)
                </label>
                <select
                  value={tokoForm.wilayahCabangId}
                  onChange={(e) =>
                    setTokoForm({ ...tokoForm, wilayahCabangId: e.target.value })
                  }
                  className={INPUT_CLS}
                >
                  <option value="">Cabang Induk</option>
                  {(selectedCabangObj?.wilayahList ?? []).map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.namaWilayah}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nama Toko / Supplier
              </label>
              <input
                value={tokoForm.namaToko}
                onChange={(e) =>
                  setTokoForm({ ...tokoForm, namaToko: e.target.value })
                }
                placeholder="Contoh: TB Bintang Bangunan Cikokol"
                className={INPUT_CLS}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Alamat Lengkap
              </label>
              <textarea
                rows={2}
                value={tokoForm.alamat}
                onChange={(e) =>
                  setTokoForm({ ...tokoForm, alamat: e.target.value })
                }
                placeholder="Jl. MH Thamrin No. 12..."
                className={INPUT_CLS}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Kota
                </label>
                <input
                  value={tokoForm.kota}
                  onChange={(e) =>
                    setTokoForm({ ...tokoForm, kota: e.target.value })
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nama PIC
                </label>
                <input
                  value={tokoForm.kontakPic}
                  onChange={(e) =>
                    setTokoForm({ ...tokoForm, kontakPic: e.target.value })
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Telepon
                </label>
                <input
                  value={tokoForm.telepon}
                  onChange={(e) =>
                    setTokoForm({ ...tokoForm, telepon: e.target.value })
                  }
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t-2 border-slate-200">
              <button
                type="button"
                onClick={() => setTokoForm(null)}
                disabled={pending}
                className="px-4 py-2 rounded-xl border-2 border-slate-300 bg-white text-slate-700 hover:bg-slate-100 text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={pending}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#005BAC] hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {pending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Simpan Toko</span>
              </button>
            </div>
          </form>
        </div>
      )}
      <ModalRiwayatHarga
        open={Boolean(riwayatTarget)}
        entitas={riwayatTarget?.entitas ?? "HARGA_KOEFISIEN_CABANG"}
        targetId={riwayatTarget?.id ?? null}
        judulFallback={riwayatTarget?.nama}
        onClose={() => setRiwayatTarget(null)}
      />
    </>
  );
}
