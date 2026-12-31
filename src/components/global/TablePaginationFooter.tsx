"use client";

import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PAGE_SIZE_OPTIONS } from "@/lib/pagination";
import { cn } from "@/lib/utils";

export interface TablePaginationFooterProps {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  visibleCount?: number;
  loading?: boolean;
  onPageChange: (page: number) => void;
  onLimitChange?: (limit: number) => void;
  pageSizeOptions?: readonly number[];
  itemLabel?: string;
  className?: string;
}

export function TablePaginationFooter({
  page,
  limit,
  total,
  totalPages,
  visibleCount,
  loading = false,
  onPageChange,
  onLimitChange,
  pageSizeOptions = PAGE_SIZE_OPTIONS,
  itemLabel = "item",
  className,
}: TablePaginationFooterProps) {
  if (loading || total <= 0) {
    return null;
  }

  const safeTotalPages = Math.max(1, totalPages);
  const safePage = Math.min(Math.max(1, page), safeTotalPages);
  const startRow = (safePage - 1) * limit + 1;
  const endRow =
    visibleCount !== undefined
      ? Math.min((safePage - 1) * limit + visibleCount, total)
      : Math.min(safePage * limit, total);

  return (
    <div
      className={cn(
        "px-4 py-3 border-t-2 border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3",
        className
      )}
    >
      <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-700">
        <span>
          Menampilkan{" "}
          <span className="font-mono font-bold text-slate-900">
            {startRow.toLocaleString("id-ID")}
          </span>
          –
          <span className="font-mono font-bold text-slate-900">
            {endRow.toLocaleString("id-ID")}
          </span>{" "}
          dari{" "}
          <span className="font-mono font-bold text-slate-900">
            {total.toLocaleString("id-ID")}
          </span>{" "}
          {itemLabel}
        </span>

        {onLimitChange && (
          <select
            aria-label={`Jumlah ${itemLabel} per halaman`}
            value={limit}
            onChange={(e) => onLimitChange(Number(e.target.value))}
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
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1 || loading}
          className="h-8 px-3 rounded-lg border-2 border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-800 inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Sebelumnya</span>
        </button>

        <span className="px-2.5 py-1 rounded-lg bg-[#005BAC] text-white text-xs font-black font-mono tabular-nums">
          {safePage} / {safeTotalPages}
        </span>

        <button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= safeTotalPages || loading}
          className="h-8 px-3 rounded-lg border-2 border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-800 inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <span>Berikutnya</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
