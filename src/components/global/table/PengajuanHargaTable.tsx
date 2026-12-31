"use client";

import React, { useState, useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  FileText,
  Download,
  FileSpreadsheet,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Layers,
} from "lucide-react";
import Swal from "sweetalert2";
import { PengajuanHargaItem } from "@/types";
import { buatKodePaket, formatTanggal } from "@/lib/utils";
import { exportToCSV, exportToExcel } from "@/lib/export-utils";

import { CodeBadge } from "./atoms/CodeBadge";
import { PriceCell } from "./atoms/PriceCell";
import { StatusBadge } from "./atoms/StatusBadge";
import { TableEmptyState } from "./atoms/TableEmptyState";
import { TableLoadingSkeleton } from "./atoms/TableLoadingSkeleton";

import { CategoryAreaCell } from "./molecules/CategoryAreaCell";
import { TableActionButtons } from "./molecules/TableActionButtons";

export interface PengajuanTablePaginationProps {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onLimitChange?: (limit: number) => void;
  pageSizeOptions?: number[];
}

export interface PengajuanHargaTableProps {
  items: PengajuanHargaItem[];
  loading?: boolean;
  title?: string;
  showTanggal?: boolean;
  showCabang?: boolean;
  showStatus?: boolean;
  showHarga?: boolean;
  showCatatanReview?: boolean;
  onViewCatatan?: (item: PengajuanHargaItem) => void;
  renderAction?: (item: PengajuanHargaItem) => React.ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  onResetFilter?: () => void;
  className?: string;
  getDetailHref?: (item: PengajuanHargaItem) => string;
  enableExport?: boolean;
  exportFilename?: string;
  groupByPaket?: boolean;
  pagination?: PengajuanTablePaginationProps;
  defaultPageSize?: number;
}

export function PengajuanHargaTable({
  items,
  loading = false,
  title = "Daftar Spesifikasi Material",
  showTanggal = true,
  showCabang = true,
  showStatus = true,
  showHarga = false,
  showCatatanReview = false,
  onViewCatatan,
  renderAction,
  emptyTitle,
  emptyDescription,
  onResetFilter,
  className = "",
  getDetailHref,
  enableExport = true,
  exportFilename = "Daftar_Antrean_Harga",
  groupByPaket = true,
  pagination,
  defaultPageSize = 25,
}: PengajuanHargaTableProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [isGrouped, setIsGrouped] = useState(groupByPaket);
  const [collapsedPakets, setCollapsedPakets] = useState<Record<string, boolean>>({});
  const [clientPage, setClientPage] = useState(1);
  const [clientLimit, setClientLimit] = useState(defaultPageSize);

  const isServerPaginated = Boolean(pagination);
  const activeLimit = pagination ? pagination.limit : clientLimit;
  const totalItems = pagination ? pagination.total : items.length;
  const totalPages = pagination
    ? Math.max(1, pagination.totalPages)
    : Math.max(1, Math.ceil(totalItems / activeLimit));
  const activePage = pagination
    ? Math.min(Math.max(1, pagination.page), totalPages)
    : Math.min(Math.max(1, clientPage), totalPages);
  const pageSizeOptions = pagination?.pageSizeOptions ?? [10, 25, 50, 100];

  const handlePageChange = (nextPage: number) => {
    const safeNext = Math.min(Math.max(1, nextPage), totalPages);
    if (pagination) {
      pagination.onPageChange(safeNext);
    } else {
      setClientPage(safeNext);
    }
  };

  const handleLimitChange = (nextLimit: number) => {
    if (pagination?.onLimitChange) {
      pagination.onLimitChange(nextLimit);
    } else if (!pagination) {
      setClientLimit(nextLimit);
      setClientPage(1);
    }
  };

  const visibleItems = useMemo(() => {
    if (isServerPaginated) return items;
    const start = (activePage - 1) * activeLimit;
    return items.slice(start, start + activeLimit);
  }, [isServerPaginated, items, activePage, activeLimit]);

  const rowOffset = (activePage - 1) * activeLimit;

  const paketGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        paketKey: string;
        cabangLabel: string;
        tanggalLabel: string;
        items: PengajuanHargaItem[];
        statusCounts: Record<string, number>;
      }
    >();
    for (const item of visibleItems) {
      const tglRaw = item.tanggalPengajuan || item.createdAt;
      const tglDate = tglRaw ? new Date(tglRaw) : new Date();
      const paketKey =
        item.kodePaket ||
        buatKodePaket(
          item.kodeCabang || item.cabang || item.namaCabang,
          isNaN(tglDate.getTime()) ? new Date() : tglDate
        );
      const cabangLabel =
        item.cabang ||
        item.namaCabang ||
        (item.cakupanHarga === "KHUSUS_WILAYAH"
          ? item.namaWilayah || "Wilayah"
          : "Induk Cabang");
      if (!map.has(paketKey)) {
        map.set(paketKey, {
          paketKey,
          cabangLabel,
          tanggalLabel: formatTanggal(tglRaw),
          items: [],
          statusCounts: {},
        });
      }
      const group = map.get(paketKey)!;
      group.items.push(item);
      group.statusCounts[item.status] = (group.statusCounts[item.status] || 0) + 1;
    }
    return Array.from(map.values());
  }, [visibleItems]);

  const togglePaketCollapse = (paketKey: string) => {
    setCollapsedPakets((prev) => ({
      ...prev,
      [paketKey]: !prev[paketKey],
    }));
  };

  // Kolom ringkas 6–7 kolom (Sparta Energy / VP pattern):
  // Base 4: No (1) + Item & Spesifikasi (1) + Kategori & Area (1) + Aksi (1)
  const showCabangTanggal = showCabang || showTanggal;
  const totalCols =
    4 +
    (showCabangTanggal ? 1 : 0) +
    (showHarga ? 1 : 0) +
    (showStatus ? 1 : 0);

  // Default handler untuk popup Catatan Review via SweetAlert2 (Solid standard)
  const handleDefaultViewCatatan = (item: PengajuanHargaItem) => {
    const catatan =
      item.catatanReview ||
      item.catatanReviewTerakhir ||
      "Belum ada catatan review.";
    const kode = item.kode || item.kodeItem || item.noTiket;

    Swal.fire({
      title: `<span class="text-base font-extrabold text-slate-900">Catatan Review &bull; #${kode}</span>`,
      html: `
        <div class="text-left text-xs bg-slate-50 p-4 rounded-lg border-2 border-slate-300 font-medium text-slate-800 leading-relaxed max-h-60 overflow-y-auto">
          <p class="whitespace-pre-wrap">${catatan}</p>
        </div>
      `,
      icon: "info",
      confirmButtonText: "Tutup",
      confirmButtonColor: "#005BAC",
      customClass: {
        popup: "rounded-xl border-2 border-slate-300 shadow-lg",
        confirmButton: "px-5 py-2 font-bold text-xs rounded-lg",
      },
    });
  };

  return (
    <div
      className={`bg-white rounded-xl border-2 border-slate-300 shadow-xs overflow-hidden ${className}`}
    >
      {/* Table Card Header with Counter, Paket Grouping Toggle & Export Actions */}
      <div className="px-5 py-3 border-b-2 border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="text-xs font-black uppercase tracking-wider text-slate-800">
            {title}
          </span>
          <span className="text-xs font-semibold text-slate-600">
            · {totalItems.toLocaleString("id-ID")} item
            {isGrouped && paketGroups.length > 0 ? ` · ${paketGroups.length} grup` : ""}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setIsGrouped((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-2 text-xs font-bold cursor-pointer transition-colors shadow-xs ${
              isGrouped
                ? "bg-[#005BAC] border-[#005BAC] text-white hover:bg-[#004585]"
                : "bg-white border-slate-300 text-slate-700 hover:bg-slate-100"
            }`}
            title="Alihkan tampilan grup pengajuan harian"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{isGrouped ? "Grup" : "Semua"}</span>
          </button>

          {enableExport && (
            <>
              <button
                type="button"
                onClick={() => exportToCSV(items, exportFilename)}
                disabled={loading || items.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-2 border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
                title="Ekspor data ke format CSV"
              >
                <Download className="w-3.5 h-3.5 text-slate-600" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={() => exportToExcel(items, exportFilename)}
                disabled={loading || items.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-2 border-[#0F8A5F] bg-white hover:bg-[#0F8A5F] text-[#0F8A5F] hover:text-white text-xs font-bold cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
                title="Ekspor data ke format Excel"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Table Container */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="bg-slate-100 border-b-2 border-slate-200 text-slate-700 font-extrabold uppercase tracking-wider text-[11px]">
              <th className="text-center px-3 py-3 whitespace-nowrap w-10">
                No
              </th>
              <th className="px-3.5 py-3 whitespace-nowrap min-w-[260px]">
                Item &amp; Spesifikasi
              </th>
              <th className="px-3.5 py-3 whitespace-nowrap min-w-[150px]">
                Kategori &amp; Area
              </th>

              {showCabangTanggal && (
                <th className="px-3.5 py-3 whitespace-nowrap min-w-[140px]">
                  {showCabang && showTanggal
                    ? "Cabang & Tanggal"
                    : showCabang
                      ? "Cabang / Wilayah"
                      : "Tanggal"}
                </th>
              )}

              {showHarga && (
                <th className="text-right px-3.5 py-3 whitespace-nowrap">
                  Estimasi Harga
                </th>
              )}

              {showStatus && (
                <th className="px-3.5 py-3 text-center w-36 min-w-32">
                  Status
                </th>
              )}

              <th className="text-right px-3.5 py-3 whitespace-nowrap">
                Aksi
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-slate-800">
            {loading ? (
              <TableLoadingSkeleton colSpan={totalCols} rowCount={5} />
            ) : visibleItems.length === 0 ? (
              <TableEmptyState
                colSpan={totalCols}
                title={emptyTitle}
                description={emptyDescription}
                onReset={onResetFilter}
              />
            ) : (
              (() => {
                const renderItemRow = (item: PengajuanHargaItem, idx: number) => {
                  const kode = item.kode || item.kodeItem || item.noTiket || "-";
                  const nama = item.item || item.namaItem || "-";
                  const tgl = item.tanggalPengajuan || item.createdAt;
                  const cabangName =
                    item.cabang ||
                    item.namaCabang ||
                    (item.cakupanHarga === "KHUSUS_WILAYAH"
                      ? item.namaWilayah || "Wilayah"
                      : "Induk Cabang");
                  const deskripsi =
                    item.deskripsiOtomatis ||
                    `${nama} ${item.merk ? `Merk: ${item.merk}` : ""} ${item.ukuran ? `Ukuran: ${item.ukuran}` : ""}`.trim();
                  const subSpec =
                    [item.merk, item.ukuran, item.warna, item.tipe]
                      .filter(Boolean)
                      .join(" · ") || deskripsi;
                  const harga =
                    item.totalHargaSatuan ||
                    item.estimasiHarga ||
                    item.hargaAcuanPasar;
                  const isPendingBm = item.status === "PENDING_BM_MGR";
                  const catatan = item.catatanReview || item.catatanReviewTerakhir;

                  const detailLink = getDetailHref
                    ? getDetailHref(item)
                    : `${pathname}/${item.id}`;

                  return (
                    <tr
                      key={item.id || idx}
                      onClick={() => router.push(detailLink)}
                      className={`bg-white hover:bg-slate-50 transition-colors cursor-pointer ${
                        isPendingBm ? "border-l-4 border-l-amber-500" : ""
                      }`}
                    >
                      {/* 1. No */}
                      <td className="text-center px-3 py-3.5 font-bold text-slate-500 font-mono tabular-nums">
                        {idx + 1}
                      </td>

                      {/* 2. Item & Spesifikasi (2 baris padat) */}
                      <td className="px-3.5 py-3.5 min-w-[260px]">
                        <div className="flex items-center gap-2 flex-wrap">
                          <CodeBadge
                            code={kode}
                            isTrial={Boolean(item.isTrial)}
                          />
                          <span className="font-bold text-slate-900 text-xs">
                            {nama}
                          </span>
                        </div>
                        {subSpec && (
                          <p
                            className="text-[11px] text-slate-500 font-medium truncate max-w-[340px] mt-1"
                            title={deskripsi || subSpec}
                          >
                            {subSpec}
                          </p>
                        )}
                      </td>

                      {/* 3. Kategori & Area */}
                      <td className="px-3.5 py-3.5 min-w-[150px]">
                        <CategoryAreaCell
                          kategori={item.kategori}
                          implementasi={item.implementasi}
                          lokasi={item.lokasi}
                        />
                      </td>

                      {/* 4. Cabang & Tanggal (2 baris terstruktur) */}
                      {showCabangTanggal && (
                        <td className="px-3.5 py-3.5 whitespace-nowrap">
                          {showCabang ? (
                            <>
                              <div className="text-xs font-bold text-slate-800">
                                {cabangName}
                              </div>
                              {showTanggal && (
                                <div className="text-[11px] font-mono text-slate-500 tabular-nums mt-0.5">
                                  {formatTanggal(tgl)}
                                </div>
                              )}
                            </>
                          ) : (
                            <span className="text-xs font-mono text-slate-700 tabular-nums">
                              {formatTanggal(tgl)}
                            </span>
                          )}
                        </td>
                      )}

                      {/* 5. Estimasi Harga */}
                      {showHarga && (
                        <td className="px-3.5 py-3.5 text-right whitespace-nowrap">
                          <PriceCell
                            price={harga}
                            satuan={item.satuan}
                            className="items-end tabular-nums"
                          />
                        </td>
                      )}

                      {/* 6. Status Badge */}
                      {showStatus && (
                        <td className="px-3.5 py-3.5 text-center w-36 min-w-32">
                          <div className="flex items-center justify-center">
                            <StatusBadge
                              status={item.status}
                              isTrial={item.isTrial}
                            />
                          </div>
                        </td>
                      )}

                      {/* 7. Aksi (stopPropagation agar tidak memicu row-click ganda) */}
                      <td
                        className="text-right px-3.5 py-3.5 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {showCatatanReview && catatan && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (onViewCatatan) {
                                  onViewCatatan(item);
                                } else {
                                  handleDefaultViewCatatan(item);
                                }
                              }}
                              className="h-7 text-[11px] px-2.5 border-2 border-amber-600 bg-white hover:bg-amber-600 text-amber-700 hover:text-white rounded-lg inline-flex items-center gap-1 font-bold cursor-pointer shadow-xs transition-colors"
                              title="Lihat catatan review"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>Catatan</span>
                            </button>
                          )}
                          <TableActionButtons
                            item={item}
                            detailHref={getDetailHref}
                            renderCustomAction={renderAction}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                };

                if (!isGrouped) {
                  return visibleItems.map((item, idx) =>
                    renderItemRow(item, rowOffset + idx)
                  );
                }

                let runningIdx = rowOffset;
                return paketGroups.map((group) => {
                  const isCollapsed = Boolean(collapsedPakets[group.paketKey]);
                  return (
                    <React.Fragment key={group.paketKey}>
                      <tr
                        onClick={() => togglePaketCollapse(group.paketKey)}
                        className="bg-slate-100 hover:bg-slate-200 text-slate-900 cursor-pointer select-none border-b-2 border-slate-300 border-l-4 border-l-[#005BAC] transition-colors"
                      >
                        <td colSpan={totalCols} className="px-4 py-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 flex-wrap">
                              {isCollapsed ? (
                                <ChevronRight className="w-4 h-4 text-slate-600 shrink-0" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-slate-600 shrink-0" />
                              )}
                              <span className="text-xs font-extrabold text-slate-900">
                                {group.cabangLabel}
                              </span>
                              <span className="text-[11px] font-semibold text-slate-600">
                                &bull; {group.tanggalLabel}
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-[#005BAC] text-white text-[10px] font-black">
                                {group.items.length} Item
                              </span>
                            </div>
                          </div>
                        </td>
                      </tr>
                      {!isCollapsed &&
                        group.items.map((item) => {
                          const currentNo = runningIdx++;
                          return renderItemRow(item, currentNo);
                        })}
                    </React.Fragment>
                  );
                });
              })()
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer (Solid Standard) */}
      {!loading && totalItems > 0 && (
        <div className="px-4 py-3 border-t-2 border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-700">
            <span>
              Menampilkan{" "}
              <span className="font-mono font-bold text-slate-900">
                {(rowOffset + 1).toLocaleString("id-ID")}
              </span>
              –
              <span className="font-mono font-bold text-slate-900">
                {Math.min(rowOffset + visibleItems.length, totalItems).toLocaleString("id-ID")}
              </span>{" "}
              dari{" "}
              <span className="font-mono font-bold text-slate-900">
                {totalItems.toLocaleString("id-ID")}
              </span>{" "}
              item
            </span>

            {(!pagination || Boolean(pagination.onLimitChange)) && (
              <select
                aria-label="Jumlah item per halaman"
                value={activeLimit}
                onChange={(e) => handleLimitChange(Number(e.target.value))}
                className="h-8 px-2.5 rounded-lg border-2 border-slate-300 bg-white text-xs font-bold text-slate-800 focus:border-[#005BAC] focus:outline-none cursor-pointer"
              >
                {pageSizeOptions.map((size) => (
                  <option key={size} value={size}>
                    {size} / halaman
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handlePageChange(activePage - 1)}
              disabled={activePage <= 1 || loading}
              className="h-8 px-3 rounded-lg border-2 border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-800 inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Sebelumnya</span>
            </button>

            <span className="px-2.5 py-1 rounded-lg bg-[#005BAC] text-white text-xs font-black font-mono tabular-nums">
              {activePage} / {totalPages}
            </span>

            <button
              type="button"
              onClick={() => handlePageChange(activePage + 1)}
              disabled={activePage >= totalPages || loading}
              className="h-8 px-3 rounded-lg border-2 border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-800 inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span>Berikutnya</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
