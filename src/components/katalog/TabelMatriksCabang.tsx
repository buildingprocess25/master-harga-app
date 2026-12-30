"use client";

import React, { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import Select from "react-select";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  History,
  Loader2,
  MapPin,
  Power,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Table2,
  Tag,
  X,
} from "lucide-react";
import Swal from "sweetalert2";
import type {
  DetailHargaRilis,
  MatriksHargaCabangResult,
} from "@/lib/services/master-harga-service";
import { setStatusHargaCabangAction } from "@/app/sb-specialist/actions";
import { DetailHargaRilisContent } from "@/components/katalog/DetailHargaRilisContent";
import { SkeletonBar } from "@/components/global/LoadingSkeletons";
import { ModalRiwayatHarga } from "@/components/global/ModalRiwayatHarga";
import {
  bangunKolomTampilanMatriks,
  cariHargaWilayahDiSel,
} from "@/lib/matriks-cabang";
import type { EntitasRiwayatHargaKey } from "@/lib/riwayat-harga-util";
import {
  solidMultiFilterSelectStyles,
  type SimpleSelectOption,
} from "@/lib/client/select-styles";
import { cn, formatRupiah, formatTanggal, getInisialDivisi } from "@/lib/utils";

/**
 * Tabel Matriks Perbandingan Harga Lintas Cabang (baris = Item Pekerjaan, kolom = Cabang).
 * Dilengkapi sticky kolom item & header cabang, filter divisi/regional/multi-cabang,
 * indikator wilayah, toggle sorotan min/maks opsional, drill-down sel, dan ekspor CSV.
 */
export function TabelMatriksCabang({
  initialData,
  readonly = false,
}: {
  initialData: MatriksHargaCabangResult;
  readonly?: boolean;
}) {
  const [data, setData] = useState<MatriksHargaCabangResult>(initialData);
  const [divisiId, setDivisiId] = useState<string>(
    initialData.activeDivisi?.id ?? ""
  );
  const [regional, setRegional] = useState<string>("");
  const [selectedCabangIds, setSelectedCabangIds] = useState<string[]>([]);
  const [kelompok, setKelompok] = useState<"" | "SIP" | "ME">("");
  const [kategori, setKategori] = useState<string>("");
  const [qInput, setQInput] = useState<string>("");
  const [debouncedQ, setDebouncedQ] = useState<string>("");
  const [hanyaOverride, setHanyaOverride] = useState<boolean>(false);
  const [tampilkanWilayah, setTampilkanWilayah] = useState<boolean>(true);
  const [page, setPage] = useState<number>(initialData.halaman || 1);
  const [sorotDisparitas, setSorotDisparitas] = useState<boolean>(false);

  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [refreshTick, setRefreshTick] = useState<number>(0);
  const isFirstRender = useRef<boolean>(true);

  // State Modal Drill-Down Rincian Sel, Nonaktifkan & Riwayat Harga
  const [detail, setDetail] = useState<DetailHargaRilis | null>(null);
  const [selectedIndukId, setSelectedIndukId] = useState<string | null>(null);
  const [detailLoadingId, setDetailLoadingId] = useState<string | null>(null);
  const [loadingWilayahId, setLoadingWilayahId] = useState<string | null>(null);
  const [riwayatModal, setRiwayatModal] = useState<{
    entitas: EntitasRiwayatHargaKey;
    targetId: string;
    judul: string;
  } | null>(null);
  const [pendingToggle, startToggleTransition] = useTransition();
  const modalBodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQ(qInput.trim());
    }, 300);
    return () => clearTimeout(t);
  }, [qInput]);

  const queryParamsString = useMemo(() => {
    const p = new URLSearchParams();
    if (divisiId) p.set("divisi", divisiId);
    if (regional) p.set("regional", regional);
    if (selectedCabangIds.length > 0) {
      p.set("cabangIds", selectedCabangIds.join(","));
    }
    if (kelompok) p.set("kelompok", kelompok);
    if (kategori) p.set("kategori", kategori);
    if (debouncedQ) p.set("q", debouncedQ);
    if (hanyaOverride) p.set("override", "1");
    if (page > 1) p.set("page", String(page));
    return p.toString();
  }, [
    divisiId,
    regional,
    selectedCabangIds,
    kelompok,
    kategori,
    debouncedQ,
    hanyaOverride,
    page,
  ]);

  const eksporHref = useMemo(() => {
    const p = new URLSearchParams();
    if (divisiId) p.set("divisi", divisiId);
    if (regional) p.set("regional", regional);
    if (selectedCabangIds.length > 0) {
      p.set("cabangIds", selectedCabangIds.join(","));
    }
    if (kelompok) p.set("kelompok", kelompok);
    if (kategori) p.set("kategori", kategori);
    if (debouncedQ) p.set("q", debouncedQ);
    if (hanyaOverride) p.set("override", "1");
    if (!tampilkanWilayah) p.set("wilayah", "0");
    const qs = p.toString();
    return `/master-harga/ekspor-matriks${qs ? `?${qs}` : ""}`;
  }, [
    divisiId,
    regional,
    selectedCabangIds,
    kelompok,
    kategori,
    debouncedQ,
    hanyaOverride,
    tampilkanWilayah,
  ]);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setErrorMsg("");

    fetch(
      `/api/master-harga/matriks${queryParamsString ? `?${queryParamsString}` : ""}`,
      { signal: controller.signal, cache: "no-store" }
    )
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.message || "Gagal memuat matriks harga cabang.");
        }
        setData(json.data as MatriksHargaCabangResult);
      })
      .catch((err: any) => {
        if (err?.name === "AbortError") return;
        setErrorMsg(err?.message || "Gagal memuat data matriks.");
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [queryParamsString, refreshTick]);

  const opsiCabangTersedia = useMemo(() => {
    const list = data.opsi.cabangList;
    const terfilter = regional
      ? list.filter((c) => c.regional === regional)
      : list;
    return terfilter.map((c) => ({
      value: c.id,
      label: `${c.namaCabang} (${c.kodeCabang})`,
    }));
  }, [data.opsi.cabangList, regional]);

  const nilaiMultiCabang = useMemo(() => {
    const map = new Map(opsiCabangTersedia.map((o) => [o.value, o]));
    return selectedCabangIds
      .map((id) => map.get(id))
      .filter((x): x is SimpleSelectOption => Boolean(x));
  }, [opsiCabangTersedia, selectedCabangIds]);

  const adaFilterAktif = Boolean(
    regional ||
      selectedCabangIds.length > 0 ||
      kelompok ||
      kategori ||
      qInput.trim() ||
      hanyaOverride
  );

  const resetFilter = () => {
    setRegional("");
    setSelectedCabangIds([]);
    setKelompok("");
    setKategori("");
    setQInput("");
    setDebouncedQ("");
    setHanyaOverride(false);
    setPage(1);
  };

  const bukaRincianSel = async (
    hargaCabangId: string,
    options?: { focusWilayah?: boolean }
  ) => {
    try {
      setDetailLoadingId(hargaCabangId);
      setSelectedIndukId(hargaCabangId);
      const res = await fetch(`/api/sb-specialist/master-harga/${hargaCabangId}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        await Swal.fire({
          icon: "error",
          title: "Gagal Memuat Rincian",
          text: json.message || "Rincian harga cabang tidak ditemukan.",
          confirmButtonColor: "#005BAC",
        });
        return;
      }
      setDetail(json.data as DetailHargaRilis);
      requestAnimationFrame(() => {
        if (options?.focusWilayah && modalBodyRef.current) {
          const el = modalBodyRef.current.querySelector("#section-harga-wilayah");
          if (el instanceof HTMLElement) {
            el.scrollIntoView({ behavior: "smooth", block: "start" });
            return;
          }
        }
        modalBodyRef.current?.scrollTo({ top: 0 });
      });
    } catch {
      await Swal.fire({
        icon: "error",
        title: "Kendala Koneksi",
        text: "Gagal mengambil rincian harga cabang.",
        confirmButtonColor: "#005BAC",
      });
    } finally {
      setDetailLoadingId(null);
    }
  };

  const tutupModalDetail = () => {
    setDetail(null);
    setSelectedIndukId(null);
  };

  const bukaRincianWilayah = async (wilayahId: string) => {
    try {
      setLoadingWilayahId(wilayahId);
      const res = await fetch(`/api/sb-specialist/master-harga/wilayah/${wilayahId}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        await Swal.fire({
          icon: "error",
          title: "Gagal Memuat Rincian Wilayah",
          text: json.message || "Data harga wilayah tidak ditemukan.",
          confirmButtonColor: "#005BAC",
        });
        return;
      }
      setDetail(json.data as DetailHargaRilis);
      requestAnimationFrame(() => modalBodyRef.current?.scrollTo({ top: 0 }));
    } catch {
      await Swal.fire({
        icon: "error",
        title: "Kendala Koneksi",
        text: "Gagal mengambil rincian harga wilayah.",
        confirmButtonColor: "#005BAC",
      });
    } finally {
      setLoadingWilayahId(null);
    }
  };

  const toggleNonaktifkanHarga = async (d: DetailHargaRilis) => {
    const confirm = await Swal.fire({
      title: `Nonaktifkan "${d.item.namaItem}"?`,
      text: `Harga resmi pada ${d.item.namaCabang} (${d.item.namaDivisi}) akan dinonaktifkan.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#ED1C24",
      cancelButtonColor: "#64748b",
      confirmButtonText: "Ya, Nonaktifkan",
      cancelButtonText: "Batal",
    });
    if (!confirm.isConfirmed) return;

    startToggleTransition(async () => {
      const hasil = await setStatusHargaCabangAction({ id: d.id, aktif: false });
      await Swal.fire({
        icon: hasil.success ? "success" : "error",
        title: hasil.success ? "Berhasil" : "Gagal",
        text: hasil.message,
        confirmButtonColor: "#005BAC",
      });
      if (hasil.success) {
        tutupModalDetail();
        setRefreshTick((n) => n + 1);
      }
    });
  };

  const displayColumns = useMemo(
    () => bangunKolomTampilanMatriks(data.columns, tampilkanWilayah),
    [data.columns, tampilkanWilayah]
  );

  const totalWilayahKolom = useMemo(
    () =>
      data.columns.reduce(
        (acc, c) => acc + (c.wilayahList ? c.wilayahList.length : 0),
        0
      ),
    [data.columns]
  );

  const nomorAwal = (data.halaman - 1) * data.pageSize + 1;

  return (
    <div className="space-y-4">
      {/* Toolbar Filter Terpadu (Solid Standard) */}
      <div className="bg-white border-2 border-slate-300 rounded-xl shadow-2xs">
        {/* Baris Atas: Pill Divisi + Toggle Disparitas + Ekspor Excel */}
        <div className="px-4 py-3 border-b-2 border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 mr-1">
              Divisi:
            </span>
            {data.opsi.divisiList.map((d) => {
              const aktif = (divisiId || data.activeDivisi?.id) === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setDivisiId(d.id);
                    setPage(1);
                  }}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-bold border-2 transition-colors cursor-pointer",
                    aktif
                      ? "bg-[#005BAC] border-[#005BAC] text-white"
                      : "bg-white border-slate-300 text-slate-700 hover:border-[#005BAC] hover:text-[#005BAC]"
                  )}
                >
                  [{getInisialDivisi(d.kodeDivisi, d.namaDivisi)}] {d.namaDivisi}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setSorotDisparitas((v) => !v)}
              aria-pressed={sorotDisparitas}
              className={cn(
                "inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border-2 text-xs font-bold cursor-pointer transition-colors",
                sorotDisparitas
                  ? "bg-slate-900 border-slate-900 text-white"
                  : "bg-white border-slate-300 text-slate-700 hover:bg-slate-100"
              )}
              title="Sorot harga terendah dan tertinggi di setiap baris item"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Sorot Min / Maks</span>
            </button>

            <a
              href={eksporHref}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border-2 border-[#0F8A5F] bg-white text-[#0F8A5F] hover:bg-[#0F8A5F] hover:text-white text-xs font-bold transition-colors"
              title="Unduh matriks perbandingan harga cabang ke Excel (CSV UTF-8)"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Ekspor Excel</span>
            </a>
          </div>
        </div>

        {/* Baris Bawah: Cari + Filter Regional + Multi-select Cabang + Kelompok + Kategori */}
        <div className="p-3.5 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={qInput}
                onChange={(e) => {
                  setQInput(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari kode, nama item, merk..."
                aria-label="Cari item di matriks"
                className="w-full h-9 pl-9 pr-3 text-xs font-semibold rounded-lg bg-white border-2 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-[#005BAC] outline-none"
              />
            </div>

            {data.opsi.regionalList.length > 1 && (
              <select
                value={regional}
                onChange={(e) => {
                  const nextReg = e.target.value;
                  setRegional(nextReg);
                  if (nextReg) {
                    const validIds = new Set(
                      data.opsi.cabangList
                        .filter((c) => c.regional === nextReg)
                        .map((c) => c.id)
                    );
                    setSelectedCabangIds((prev) =>
                      prev.filter((id) => validIds.has(id))
                    );
                  }
                  setPage(1);
                }}
                aria-label="Filter regional cabang"
                className="h-9 px-3 rounded-lg border-2 border-slate-300 bg-white text-xs font-bold text-slate-800 focus:border-[#005BAC] outline-none cursor-pointer"
              >
                <option value="">Semua Regional</option>
                {data.opsi.regionalList.map((reg) => (
                  <option key={reg} value={reg}>
                    {reg}
                  </option>
                ))}
              </select>
            )}

            <div className="min-w-[240px] flex-1 sm:max-w-md">
              <Select<SimpleSelectOption, true>
                instanceId="matriks-cabang-multiselect"
                aria-label="Pilih cabang pembanding"
                isMulti
                closeMenuOnSelect={false}
                styles={solidMultiFilterSelectStyles}
                options={opsiCabangTersedia}
                value={nilaiMultiCabang}
                onChange={(opts) => {
                  setSelectedCabangIds(opts ? opts.map((o) => o.value) : []);
                  setPage(1);
                }}
                placeholder="Semua Cabang"
                noOptionsMessage={() => "Cabang tidak ditemukan"}
                menuPortalTarget={
                  typeof document !== "undefined" ? document.body : undefined
                }
              />
            </div>

            <select
              value={kelompok}
              onChange={(e) => {
                setKelompok(e.target.value as "" | "SIP" | "ME");
                setPage(1);
              }}
              aria-label="Filter kelompok SIP/ME"
              className="h-9 px-3 rounded-lg border-2 border-slate-300 bg-white text-xs font-bold text-slate-800 focus:border-[#005BAC] outline-none cursor-pointer"
            >
              <option value="">Semua Kelompok</option>
              <option value="SIP">SIP (Sipil)</option>
              <option value="ME">ME (Mekanikal Elektrikal)</option>
            </select>

            <select
              value={kategori}
              onChange={(e) => {
                setKategori(e.target.value);
                setPage(1);
              }}
              aria-label="Filter kategori pekerjaan"
              className="h-9 px-3 rounded-lg border-2 border-slate-300 bg-white text-xs font-bold text-slate-800 focus:border-[#005BAC] outline-none cursor-pointer"
            >
              <option value="">Semua Kategori</option>
              {data.opsi.kategoriList.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border-2 border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer select-none hover:border-slate-400">
              <input
                type="checkbox"
                checked={tampilkanWilayah}
                onChange={(e) => setTampilkanWilayah(e.target.checked)}
                className="accent-amber-600 w-3.5 h-3.5"
              />
              <span>Tampilkan Kolom Wilayah</span>
            </label>

            <label className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border-2 border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer select-none hover:border-slate-400">
              <input
                type="checkbox"
                checked={hanyaOverride}
                onChange={(e) => {
                  setHanyaOverride(e.target.checked);
                  setPage(1);
                }}
                className="accent-[#005BAC] w-3.5 h-3.5"
              />
              <span>Hanya yang punya wilayah</span>
            </label>

            {adaFilterAktif && (
              <button
                type="button"
                onClick={resetFilter}
                className="h-9 px-3 rounded-lg border-2 border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Kontainer Tabel Matriks */}
      <section className="bg-white border-2 border-slate-300 rounded-xl shadow-2xs overflow-hidden">
        {/* Ringkasan & Status */}
        <div className="px-4 py-2.5 bg-slate-50 border-b-2 border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-bold text-slate-700">
            <Table2 className="w-4 h-4 text-[#005BAC]" />
            <span>
              {data.totalItems.toLocaleString("id-ID")} Item Pekerjaan &middot;{" "}
              {data.columns.length} Cabang
              {totalWilayahKolom > 0 ? ` · ${totalWilayahKolom} Wilayah` : ""}
              {data.activeDivisi ? ` · ${data.activeDivisi.namaDivisi}` : ""}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {sorotDisparitas && (
              <div className="flex items-center gap-2 text-[11px] font-bold">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-600 text-white">
                  Terendah
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#ED1C24] text-white">
                  Tertinggi
                </span>
              </div>
            )}
            {loading && (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#005BAC]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Memperbarui...</span>
              </span>
            )}
          </div>
        </div>

        {errorMsg ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-xs font-bold text-[#990F14]">{errorMsg}</p>
            <button
              type="button"
              onClick={() => setRefreshTick((n) => n + 1)}
              className="px-3.5 py-1.5 rounded-lg bg-[#005BAC] text-white text-xs font-bold cursor-pointer"
            >
              Muat Ulang
            </button>
          </div>
        ) : data.columns.length === 0 || data.rows.length === 0 ? (
          <div className="py-14 px-4 text-center">
            <Table2 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-bold text-slate-800">
              Belum ada data harga untuk dibandingkan
            </p>
            <p className="text-xs text-slate-500 font-medium mt-1">
              Sesuaikan filter divisi, cabang, atau pencarian item di atas.
            </p>
          </div>
        ) : (
          <div className="max-h-[68vh] overflow-auto">
            <table className="w-full border-separate border-spacing-0 text-xs text-left">
              <thead>
                <tr>
                  <th className="sticky top-0 left-0 z-30 bg-slate-100 border-b-2 border-r-2 border-slate-300 px-4 py-3 min-w-[290px] text-[11px] font-black uppercase tracking-wider text-slate-700">
                    Item Pekerjaan
                  </th>
                  {displayColumns.map((col) => {
                    const namaCabangRingkas = col.cabang.namaCabang.replace(
                      /^Cabang\s+/i,
                      ""
                    );
                    if (col.tipe === "INDUK") {
                      const wilCount = col.cabang.wilayahList?.length ?? 0;
                      return (
                        <th
                          key={col.key}
                          className="sticky top-0 z-20 bg-slate-100 border-b-2 border-slate-300 px-3.5 py-2.5 text-right whitespace-nowrap min-w-36.25"
                        >
                          <div className="flex items-center justify-end gap-1.5">
                            <span className="font-black text-slate-900 text-xs">
                              {namaCabangRingkas}
                            </span>
                            {!tampilkanWilayah && wilCount > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-600 text-white text-[9px] font-black">
                                +{wilCount}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] font-mono font-bold text-slate-500 mt-0.5">
                            {col.cabang.kodeCabang}
                          </div>
                        </th>
                      );
                    }

                    return (
                      <th
                        key={col.key}
                        className="sticky top-0 z-20 bg-slate-50 border-b-2 border-slate-300 px-3.5 py-2.5 text-right whitespace-nowrap min-w-[145px]"
                      >
                        <div
                          style={{ color: "#EA580C" }}
                          className="font-black text-[#EA580C] text-xs"
                        >
                          {col.wilayah.namaWilayah.replace(/^Wilayah\s+/i, "")}
                        </div>
                        <div className="text-[10px] font-semibold text-slate-500 mt-0.5">
                          {namaCabangRingkas}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {loading
                  ? Array.from({ length: 6 }).map((_, sIdx) => (
                      <tr key={`skeleton-${sIdx}`}>
                        <td className="sticky left-0 z-10 bg-white border-b border-r-2 border-slate-200 px-4 py-3.5 min-w-[290px] max-w-[340px]">
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              <SkeletonBar className="h-4 w-10 rounded" />
                              <SkeletonBar className="h-3.5 w-16" />
                            </div>
                            <SkeletonBar className="h-3.5 w-4/5" />
                            <SkeletonBar className="h-2.5 w-1/2" />
                          </div>
                        </td>
                        {displayColumns.map((col) => (
                          <td
                            key={`${sIdx}-${col.key}`}
                            className="border-b border-slate-200 px-3.5 py-3.5 text-right"
                          >
                            <SkeletonBar className="h-4 w-20 ml-auto" />
                          </td>
                        ))}
                      </tr>
                    ))
                  : data.rows.map((row) => {
                  const hasDisparitas =
                    sorotDisparitas &&
                    row.selisihPersen !== null &&
                    row.selisihPersen > 0;

                  return (
                    <tr key={row.masterItemId} className="group">
                      {/* Kolom Kiri Sticky: Identitas Item */}
                      <td className="sticky left-0 z-10 bg-white group-hover:bg-slate-50 border-b border-r-2 border-slate-200 px-4 py-3 align-top min-w-[290px] max-w-[340px] transition-colors">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={cn(
                              "px-2 py-0.5 rounded text-[10px] font-black text-white uppercase",
                              row.kelompokKode === "ME"
                                ? "bg-[#005BAC]"
                                : "bg-slate-800"
                            )}
                          >
                            {row.kelompokKode}
                          </span>
                          <span className="font-mono text-[11px] font-bold text-slate-600">
                            {row.kodeItem}
                          </span>
                          {hasDisparitas && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-800 text-white text-[10px] font-mono font-bold">
                              +{row.selisihPersen}%
                            </span>
                          )}
                        </div>
                        <div className="font-bold text-slate-900 text-xs mt-1">
                          {row.namaItem}
                        </div>
                        <div className="text-[11px] text-slate-500 font-medium truncate mt-0.5">
                          {row.spesifikasi
                            ? `${row.spesifikasi} · `
                            : ""}
                          Satuan: {row.satuan}
                        </div>
                      </td>

                      {/* Sel Harga per Cabang & Wilayah Bersebelahan */}
                      {displayColumns.map((col) => {
                        const sel = row.selByCabang[col.cabang.id];

                        if (col.tipe === "WILAYAH") {
                          const wil = cariHargaWilayahDiSel(sel, col.wilayah);
                          if (!sel || !wil) {
                            return (
                              <td
                                key={col.key}
                                className="border-b border-slate-200 bg-slate-50 group-hover:bg-slate-100 px-3.5 py-3 text-right align-top whitespace-nowrap transition-colors"
                              >
                                <span className="text-slate-300 font-bold">—</span>
                              </td>
                            );
                          }

                          const persenSign =
                            wil.selisihPersen > 0
                              ? "+"
                              : wil.selisihPersen < 0
                                ? "-"
                                : "";
                          const persenText = `${persenSign}${Math.abs(wil.selisihPersen).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;

                          return (
                            <td
                              key={col.key}
                              className="border-b border-slate-200 bg-slate-50 group-hover:bg-slate-100 px-3.5 py-3 text-right align-top whitespace-nowrap transition-colors"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedIndukId(sel.hargaCabangId);
                                  bukaRincianWilayah(wil.id);
                                }}
                                disabled={loadingWilayahId === wil.id}
                                className="w-full text-right cursor-pointer group/cell disabled:opacity-60"
                                title={`Klik untuk rincian ${col.wilayah.namaWilayah}`}
                              >
                                <div className="font-mono tabular-nums font-black text-slate-900 group-hover/cell:text-amber-700 text-xs">
                                  {loadingWilayahId === wil.id
                                    ? "Memuat..."
                                    : formatRupiah(wil.harga)}
                                </div>
                                <div
                                  className={cn(
                                    "mt-0.5 text-[10px] font-mono font-bold",
                                    wil.selisihPersen > 0
                                      ? "text-[#990F14]"
                                      : wil.selisihPersen < 0
                                        ? "text-emerald-700"
                                        : "text-slate-500"
                                  )}
                                >
                                  {persenText}
                                </div>
                              </button>
                            </td>
                          );
                        }

                        if (!sel) {
                          return (
                            <td
                              key={col.key}
                              className="border-b border-slate-200 bg-white group-hover:bg-slate-50 px-3.5 py-3 text-right align-top whitespace-nowrap transition-colors"
                            >
                              <span className="text-slate-300 font-bold">—</span>
                            </td>
                          );
                        }

                        const isMin =
                          hasDisparitas && sel.harga === row.minHarga;
                        const isMax =
                          hasDisparitas && sel.harga === row.maksHarga;

                        return (
                          <td
                            key={col.key}
                            className={cn(
                              "border-b border-slate-200 bg-white group-hover:bg-slate-50 px-3.5 py-3 text-right align-top whitespace-nowrap transition-colors",
                              isMin && "border-l-4 border-l-emerald-600",
                              isMax && "border-l-4 border-l-[#ED1C24]"
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => bukaRincianSel(sel.hargaCabangId)}
                              disabled={detailLoadingId === sel.hargaCabangId}
                              className="w-full text-right cursor-pointer group/cell disabled:opacity-60"
                              title="Klik untuk melihat rincian AHSP dan harga wilayah"
                            >
                              <div className="flex items-center justify-end gap-1.5">
                                {isMin && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-black uppercase">
                                    Min
                                  </span>
                                )}
                                {isMax && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#ED1C24] text-white text-[9px] font-black uppercase">
                                    Maks
                                  </span>
                                )}
                                <span className="font-mono tabular-nums font-black text-slate-900 group-hover/cell:text-[#005BAC] text-xs">
                                  {detailLoadingId === sel.hargaCabangId
                                    ? "Memuat..."
                                    : formatRupiah(sel.harga)}
                                </span>
                              </div>

                              {!tampilkanWilayah && sel.jumlahWilayah > 0 && (
                                <span
                                  role="button"
                                  tabIndex={0}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    bukaRincianSel(sel.hargaCabangId, {
                                      focusWilayah: true,
                                    });
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      bukaRincianSel(sel.hargaCabangId, {
                                        focusWilayah: true,
                                      });
                                    }
                                  }}
                                  title={sel.wilayahList
                                    .map(
                                      (w) =>
                                        `${w.namaWilayah}: ${formatRupiah(w.harga)}`
                                    )
                                    .join(" · ")}
                                  className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold transition-colors"
                                >
                                  <MapPin className="w-2.5 h-2.5" />
                                  +{sel.jumlahWilayah} wilayah
                                </span>
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Paginasi */}
        {data.jumlahHalaman > 1 && (
          <div className="flex items-center justify-between gap-3 px-4 py-3 border-t-2 border-slate-200 bg-white text-xs">
            <span className="text-slate-600 font-medium">
              Menampilkan {nomorAwal} sampai {nomorAwal + data.rows.length - 1}{" "}
              dari {data.totalItems} item
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={data.halaman <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg border-2 border-slate-300 bg-white text-slate-700 hover:border-[#005BAC] hover:bg-[#005BAC] hover:text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
                aria-label="Halaman sebelumnya"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 font-mono font-bold text-slate-800">
                {data.halaman} / {data.jumlahHalaman}
              </span>
              <button
                type="button"
                disabled={data.halaman >= data.jumlahHalaman || loading}
                onClick={() =>
                  setPage((p) => Math.min(data.jumlahHalaman, p + 1))
                }
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg border-2 border-slate-300 bg-white text-slate-700 hover:border-[#005BAC] hover:bg-[#005BAC] hover:text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
                aria-label="Halaman berikutnya"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Modal Drill-Down Rincian Harga Cabang & Wilayah (Portal Solid) */}
      {detail &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 bg-black/60 flex items-start justify-center p-4 overflow-y-auto"
          >
            <div className="bg-white border-2 border-slate-300 rounded-2xl shadow-xl max-w-5xl w-full my-6 overflow-hidden">
              <div className="px-5 py-4 bg-slate-50 border-b-2 border-slate-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {detail.cakupanHarga === "KHUSUS_WILAYAH" &&
                    selectedIndukId && (
                      <button
                        type="button"
                        onClick={() => bukaRincianSel(selectedIndukId)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border-2 border-[#005BAC] bg-white text-[#005BAC] hover:bg-[#005BAC] hover:text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Ke Induk Cabang</span>
                      </button>
                    )}
                  <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <Tag className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-sm font-black text-slate-900 truncate">
                        {detail.item.namaItem}
                      </h2>
                      <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold uppercase shrink-0">
                        RILIS AKTIF
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 font-medium truncate">
                      {detail.item.kodeMaster} &middot;{" "}
                      {detail.item.namaCabang} &middot; {detail.item.namaDivisi}{" "}
                      &middot; Berlaku sejak {formatTanggal(detail.berlakuSejak)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={tutupModalDetail}
                  className="p-2 rounded-xl border-2 border-slate-300 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
                  aria-label="Tutup modal rincian"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div
                ref={modalBodyRef}
                className="p-5 space-y-4 max-h-[68vh] overflow-y-auto bg-slate-50"
              >
                <DetailHargaRilisContent
                  detail={detail}
                  onSelectWilayah={bukaRincianWilayah}
                  loadingWilayahId={loadingWilayahId}
                  showMargin={!readonly}
                />
              </div>

              <div className="px-5 py-3 bg-white border-t-2 border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() =>
                      setRiwayatModal({
                        entitas:
                          detail.cakupanHarga === "KHUSUS_WILAYAH"
                            ? "HARGA_WILAYAH"
                            : "HARGA_CABANG",
                        targetId: detail.id,
                        judul:
                          detail.cakupanHarga === "KHUSUS_WILAYAH"
                            ? `${detail.item.namaItem} · Wilayah ${detail.namaWilayah ?? ""}`
                            : `${detail.item.namaItem} · ${detail.item.namaCabang}`,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border-2 border-slate-700 bg-white text-slate-800 hover:bg-slate-800 hover:text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>Riwayat Harga</span>
                  </button>
                  {!readonly && detail.cakupanHarga === "INDUK_CABANG" && (
                    <button
                      type="button"
                      disabled={pendingToggle}
                      onClick={() => toggleNonaktifkanHarga(detail)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border-2 border-[#ED1C24] bg-white text-[#ED1C24] hover:bg-[#ED1C24] hover:text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>Nonaktifkan Harga</span>
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={tutupModalDetail}
                  className="px-5 py-2 rounded-xl border-2 border-slate-300 bg-white text-slate-800 hover:bg-slate-100 text-xs font-bold cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      <ModalRiwayatHarga
        open={Boolean(riwayatModal)}
        entitas={riwayatModal?.entitas ?? "HARGA_CABANG"}
        targetId={riwayatModal?.targetId ?? null}
        judulFallback={riwayatModal?.judul}
        onClose={() => setRiwayatModal(null)}
      />
    </div>
  );
}
