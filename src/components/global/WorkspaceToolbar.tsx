"use client";

import React from "react";
import { RotateCcw, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export interface WorkspacePageHeaderProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

/**
 * Header halaman terbuka tanpa box ganda dan tanpa overflow-hidden
 * agar menu dropdown aksi (mis. Tambah Pengajuan) dapat tampil bebas.
 */
export function WorkspacePageHeader({
  title,
  subtitle,
  icon,
  badge,
  actions,
  className = "",
}: WorkspacePageHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-col sm:flex-row sm:items-center justify-between gap-3",
        className
      )}
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        {icon && <div className="shrink-0">{icon}</div>}
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-lg md:text-xl font-black text-slate-900 tracking-tight">
              {title}
            </h1>
            {badge}
          </div>
          {subtitle && (
            <p className="text-xs font-medium text-slate-600 mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {actions && (
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {actions}
        </div>
      )}
    </div>
  );
}

export interface WorkspaceTabItem {
  key: string;
  label: string;
  count?: number;
  icon?: React.ReactNode;
  tone?: "blue" | "red" | "amber" | "emerald" | "purple";
  /** Jika true, badge tetap solid mencolok walau tab tidak aktif (mis. penolakan kontraktor > 0) */
  alertBadge?: boolean;
}

export interface WorkspaceToolbarProps {
  tabs: WorkspaceTabItem[];
  activeTab: string;
  onTabChange: (key: string) => void;
  searchValue: string;
  onSearchChange: (val: string) => void;
  searchPlaceholder?: string;
  filters?: React.ReactNode;
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
  rightActions?: React.ReactNode;
  className?: string;
}

const ACTIVE_TAB_BORDER_TONES: Record<
  NonNullable<WorkspaceTabItem["tone"]>,
  string
> = {
  blue: "border-[#005BAC] text-[#005BAC]",
  red: "border-[#ED1C24] text-[#ED1C24]",
  amber: "border-amber-600 text-amber-700",
  emerald: "border-emerald-600 text-emerald-700",
  purple: "border-purple-700 text-purple-700",
};

const SOLID_BADGE_TONES: Record<
  NonNullable<WorkspaceTabItem["tone"]>,
  string
> = {
  blue: "bg-[#005BAC] text-white",
  red: "bg-[#ED1C24] text-white",
  amber: "bg-amber-600 text-white",
  emerald: "bg-emerald-600 text-white",
  purple: "bg-purple-700 text-white",
};

/**
 * Toolbar terpadu berisi strip tab underline (atas) dan pencarian + filter (bawah).
 */
export function WorkspaceToolbar({
  tabs,
  activeTab,
  onTabChange,
  searchValue,
  onSearchChange,
  searchPlaceholder = "Cari data...",
  filters,
  hasActiveFilters = false,
  onResetFilters,
  rightActions,
  className = "",
}: WorkspaceToolbarProps) {
  return (
    <div
      className={cn(
        "bg-white border-2 border-slate-300 rounded-xl shadow-2xs",
        className
      )}
    >
      {/* Strip Tab Atas */}
      <div className="px-3 sm:px-4 border-b-2 border-slate-200 flex items-center gap-1 overflow-x-auto">
        {tabs.map((tab) => {
          const isActive = tab.key === activeTab;
          const tone = tab.tone ?? "blue";
          const showSolidBadge =
            isActive || (Boolean(tab.alertBadge) && (tab.count ?? 0) > 0);

          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => onTabChange(tab.key)}
              className={cn(
                "relative inline-flex items-center gap-2 px-3 py-2.5 text-xs font-bold whitespace-nowrap border-b-2 -mb-[2px] transition-colors cursor-pointer shrink-0",
                isActive
                  ? ACTIVE_TAB_BORDER_TONES[tone]
                  : "border-transparent text-slate-600 hover:text-slate-900"
              )}
            >
              {tab.icon && <span className="shrink-0">{tab.icon}</span>}
              <span>{tab.label}</span>
              {typeof tab.count === "number" && (
                <span
                  className={cn(
                    "text-[11px] px-2 py-0.5 rounded-full font-extrabold tabular-nums",
                    showSolidBadge
                      ? SOLID_BADGE_TONES[tone]
                      : "bg-slate-200 text-slate-800"
                  )}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Strip Pencarian & Filter Bawah */}
      <div className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 flex-wrap">
          <div className="relative flex-1 min-w-[200px] sm:max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full h-9 pl-9 pr-3 text-xs font-medium rounded-lg bg-white border-2 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-[#005BAC] outline-none"
            />
          </div>

          {filters}

          {hasActiveFilters && onResetFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="h-9 px-3 rounded-lg text-xs font-bold bg-white border-2 border-slate-300 text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Reset Filter"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {rightActions && (
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {rightActions}
          </div>
        )}
      </div>
    </div>
  );
}
