"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDownRight,
  ArrowUpRight,
  History,
  Loader2,
  Minus,
  Sparkles,
  X,
} from "lucide-react";
import {
  labelSumberPerubahan,
  type ArahTrendHarga,
  type EntitasRiwayatHargaKey,
  type EntriRiwayatHargaItem,
  type RingkasanRiwayatHarga,
} from "@/lib/riwayat-harga-util";
import { formatRupiah } from "@/lib/utils";
import { ModalContentSkeleton } from "@/components/global/LoadingSkeletons";
import { TablePaginationFooter } from "@/components/global/TablePaginationFooter";

interface DetailRiwayatResponse {
  entitas: EntitasRiwayatHargaKey;
  targetId: string;
  judul: string;
  subjudul: string;
  satuan: string;
  hargaSaatIni: number | null;
  ringkasan: RingkasanRiwayatHarga;
  items: EntriRiwayatHargaItem[];
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ModalRiwayatHargaProps {
  open: boolean;
  entitas: EntitasRiwayatHargaKey;
  targetId: string | null;
  judulFallback?: string;
  onClose: () => void;
}

function formatTanggalJam(iso: string): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatPersen(val: number): string {
  return Math.abs(val).toLocaleString("id-ID", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  });
}

function TrendBadge({
  arahTrend,
  selisihPersen,
  selisihNominal,
  showNominal = false,
}: {
  arahTrend: ArahTrendHarga;
  selisihPersen: number;
  selisihNominal: number;
  showNominal?: boolean;
}) {
  if (arahTrend === "NAIK") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#ED1C24] text-white text-[10px] font-black">
        <ArrowUpRight className="w-3 h-3" />
        <span>
          {showNominal ? `+${formatRupiah(selisihNominal)} ` : ""}+
          {formatPersen(selisihPersen)}%
        </span>
      </span>
    );
  }
  if (arahTrend === "TURUN") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-700 text-white text-[10px] font-black">
        <ArrowDownRight className="w-3 h-3" />
        <span>
          {showNominal ? `-${formatRupiah(Math.abs(selisihNominal))} ` : ""}-
          {formatPersen(selisihPersen)}%
        </span>
      </span>
    );
  }
  if (arahTrend === "BARU") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#005BAC] text-white text-[10px] font-black">
        <Sparkles className="w-3 h-3" />
        <span>Perdana</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-700 text-white text-[10px] font-black">
      <Minus className="w-3 h-3" />
      <span>Tetap</span>
    </span>
  );
}

/** Badge ringkas perubahan & tren harga untuk sel tabel Daftar Komponen / Master Harga. */
export function RingkasanTrendBadge({
  ringkasan,
}: {
  ringkasan?: RingkasanRiwayatHarga | null;
}) {
  if (!ringkasan || ringkasan.totalPerubahan <= 0) return null;

  return (
    <div className="mt-1 flex flex-wrap items-center justify-end gap-1">
      <span className="text-[10px] font-bold text-slate-600">
        Diubah {ringkasan.totalPerubahan}x
      </span>
      <TrendBadge
        arahTrend={ringkasan.arahTrend}
        selisihPersen={ringkasan.selisihPersenTerakhir}
        selisihNominal={ringkasan.selisihNominalTerakhir}
      />
      {ringkasan.hargaSebelumnya !== null && ringkasan.hargaSaatIni !== null && (
        <span className="block w-full text-[10px] font-mono text-slate-500">
          {formatRupiah(ringkasan.hargaSebelumnya)} →{" "}
          {formatRupiah(ringkasan.hargaSaatIni)}
        </span>
      )}
    </div>
  );
}

/** Modal reusable histori perubahan harga & tren per entitas (Master Koefisien / Cabang / Wilayah). */
export function ModalRiwayatHarga({
  open,
  entitas,
  targetId,
  judulFallback,
  onClose,
}: ModalRiwayatHargaProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<DetailRiwayatResponse | null>(null);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  useEffect(() => {
    setPage(1);
  }, [open, entitas, targetId]);

  useEffect(() => {
    if (!open || !targetId) return;
    let active = true;
    setLoading(true);
    setError(null);

    const params = new URLSearchParams({
      entitas,
      id: targetId,
      page: String(page),
      limit: String(limit),
    });
    fetch(`/api/riwayat-harga?${params.toString()}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.message || "Gagal memuat riwayat harga.");
        }
        return json.data as DetailRiwayatResponse;
      })
      .then((data) => {
        if (active) setDetail(data);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Gagal memuat riwayat harga."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, entitas, targetId, page, limit]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      style={{ zIndex: 1050 }}
      className="fixed inset-0 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] bg-white rounded-2xl border-2 border-slate-300 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Modal (Solid Light) */}
        <div className="px-5 py-4 bg-white border-b-2 border-slate-200 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#005BAC] text-white flex items-center justify-center shrink-0">
              <History className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-slate-900 truncate">
                Riwayat Perubahan Harga
              </h3>
              <p className="text-xs font-bold text-slate-800 truncate">
                {detail?.judul ?? judulFallback ?? "Memuat data..."}
              </p>
              {detail?.subjudul && (
                <p className="text-[11px] font-medium text-slate-500 truncate">
                  {detail.subjudul}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal riwayat"
            className="p-1.5 rounded-lg border-2 border-slate-300 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 bg-slate-50 space-y-4">
          {loading ? (
            <ModalContentSkeleton rows={4} />
          ) : error ? (
            <div className="p-4 rounded-xl bg-white border-2 border-[#ED1C24] text-xs font-bold text-[#990F14]">
              {error}
            </div>
          ) : detail ? (
            <>
              {/* Summary Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-white border-2 border-slate-200">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Total Pencatatan
                  </div>
                  <div className="mt-1 text-lg font-black font-mono text-slate-900">
                    {detail.ringkasan.totalPerubahan}x
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-white border-2 border-slate-200">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Harga Saat Ini
                  </div>
                  <div className="mt-1 text-lg font-black font-mono text-slate-900">
                    {detail.hargaSaatIni !== null
                      ? formatRupiah(detail.hargaSaatIni)
                      : "-"}
                  </div>
                  <div className="text-[10px] font-semibold text-slate-500">
                    per {detail.satuan}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-white border-2 border-slate-200">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Tren Terakhir
                  </div>
                  <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                    {detail.ringkasan.totalPerubahan > 0 ? (
                      <TrendBadge
                        arahTrend={detail.ringkasan.arahTrend}
                        selisihPersen={detail.ringkasan.selisihPersenTerakhir}
                        selisihNominal={detail.ringkasan.selisihNominalTerakhir}
                        showNominal
                      />
                    ) : (
                      <span className="text-xs font-bold text-slate-400">
                        Belum ada data
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Tabel Kronologis */}
              {detail.items.length === 0 ? (
                <div className="py-12 px-4 rounded-xl bg-white border-2 border-slate-200 text-center text-xs font-semibold text-slate-500">
                  Belum ada riwayat perubahan harga yang tercatat.
                </div>
              ) : (
                <div className="bg-white rounded-xl border-2 border-slate-200 overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-100 text-slate-700 font-bold border-b-2 border-slate-200 text-[11px] uppercase tracking-wider">
                      <tr>
                        <th className="py-2.5 px-3">Tanggal</th>
                        <th className="py-2.5 px-3 text-right">Harga Lama → Baru</th>
                        <th className="py-2.5 px-3 text-right">Selisih &amp; Tren</th>
                        <th className="py-2.5 px-3">Sumber / Tiket</th>
                        <th className="py-2.5 px-3">Oleh</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {detail.items.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 font-mono text-[11px] font-semibold text-slate-700 whitespace-nowrap">
                            {formatTanggalJam(item.createdAt)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            {item.hargaSebelum !== null ? (
                              <span>
                                <span className="text-slate-500">
                                  {formatRupiah(item.hargaSebelum)}
                                </span>
                                <span className="mx-1.5 text-slate-400">→</span>
                                <span className="font-black text-slate-900">
                                  {formatRupiah(item.hargaSesudah)}
                                </span>
                              </span>
                            ) : (
                              <span>
                                <span className="text-[11px] font-sans font-bold text-slate-500 mr-1.5">
                                  Perdana →
                                </span>
                                <span className="font-black text-slate-900">
                                  {formatRupiah(item.hargaSesudah)}
                                </span>
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <TrendBadge
                              arahTrend={item.arahTrend}
                              selisihPersen={item.selisihPersen}
                              selisihNominal={item.selisihNominal}
                              showNominal
                            />
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded bg-slate-800 text-white text-[10px] font-bold">
                                {labelSumberPerubahan(item.sumberPerubahan)}
                              </span>
                              {item.nomorTiket && (
                                <span className="px-2 py-0.5 rounded bg-[#005BAC] text-white font-mono text-[10px] font-bold">
                                  {item.nomorTiket}
                                </span>
                              )}
                            </div>
                            {item.catatan && (
                              <div className="mt-1 text-[11px] text-slate-600">
                                {item.catatan}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-[11px] font-semibold text-slate-700 whitespace-nowrap">
                            {item.diubahOlehNama ?? "Sistem"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {detail.pagination && (
                    <TablePaginationFooter
                      page={detail.pagination.page}
                      limit={detail.pagination.limit}
                      total={detail.pagination.total}
                      totalPages={detail.pagination.totalPages}
                      visibleCount={detail.items.length}
                      loading={loading}
                      itemLabel="riwayat"
                      pageSizeOptions={[10, 20, 50, 100]}
                      onPageChange={setPage}
                      onLimitChange={(nextLimit) => {
                        setLimit(nextLimit);
                        setPage(1);
                      }}
                    />
                  )}
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-white border-t-2 border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl border-2 border-slate-300 bg-white text-slate-800 hover:bg-slate-100 text-xs font-bold cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
