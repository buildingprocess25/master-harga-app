"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  ClipboardCheck,
  Vote,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import { AppLayoutShell } from "@/components/global/AppLayoutShell";
import {
  WorkspacePageHeader,
  WorkspaceToolbar,
} from "@/components/global/WorkspaceToolbar";
import { PengajuanHargaTable } from "@/components/global/table/PengajuanHargaTable";
import { PengajuanHargaItem, UserSessionProfile } from "@/types";
import { getStoredPengajuan } from "@/lib/pengajuanStorage";
import { ringkasStatusPenolakan } from "@/lib/regional-dashboard-util";

type RegionalTabKey = "approval" | "ditolak" | "kuorum" | "riwayat";

const TAB_STATUS_MAP: Record<RegionalTabKey, string> = {
  approval: "PENDING_REGIONAL_MGR",
  ditolak: "USULAN_KONTRAKTOR,DITOLAK_KONTRAKTOR",
  kuorum: "PENDING_KONTRAKTOR",
  riwayat: "RELEASED,DITOLAK",
};

const TAB_META: Record<
  RegionalTabKey,
  {
    title: string;
    showCatatanReview: boolean;
    emptyTitle: string;
    emptyDescription: string;
  }
> = {
  approval: {
    title: "Pengajuan Menunggu Persetujuan",
    showCatatanReview: false,
    emptyTitle: "Tidak Ada Pengajuan",
    emptyDescription: "Belum ada pengajuan harga yang perlu disetujui.",
  },
  ditolak: {
    title: "Ditolak Kontraktor (Masuk S&B)",
    showCatatanReview: true,
    emptyTitle: "Tidak Ada Penolakan",
    emptyDescription: "Tidak ada penawaran yang ditolak kontraktor.",
  },
  kuorum: {
    title: "Penawaran Kontraktor",
    showCatatanReview: true,
    emptyTitle: "Tidak Ada Data",
    emptyDescription: "Belum ada penawaran kontraktor yang sedang berjalan.",
  },
  riwayat: {
    title: "Riwayat Pengajuan",
    showCatatanReview: true,
    emptyTitle: "Belum Ada Riwayat",
    emptyDescription: "Belum ada pengajuan yang selesai atau ditolak.",
  },
};

export default function RegionalManagerDashboardPage() {
  const [activeTab, setActiveTab] = useState<RegionalTabKey>("approval");

  // User & Data State
  const [user, setUser] = useState<UserSessionProfile | null>(null);
  const [items, setItems] = useState<PengajuanHargaItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Server-side Pagination & Counts
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [kategoriOptions, setKategoriOptions] = useState<string[]>([]);
  const [cabangOptions, setCabangOptions] = useState<string[]>([]);

  // Search & Filter State
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [kategoriFilter, setKategoriFilter] = useState("all");
  const [cabangFilter, setCabangFilter] = useState("all");

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    async function fetchUser() {
      try {
        const userRes = await fetch("/api/auth/me?role=REGIONAL_MANAGER");
        if (userRes.ok) {
          const userData = await userRes.json();
          if (userData.success && userData.user) {
            setUser(userData.user);
          }
        }
      } catch (err) {
        console.warn("Gagal memuat sesi Regional Manager:", err);
      }
    }
    fetchUser();
  }, []);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const qs = new URLSearchParams();
      qs.set("role", "REGIONAL_MANAGER");
      qs.set("statuses", TAB_STATUS_MAP[activeTab]);
      qs.set("page", String(page));
      qs.set("limit", String(limit));
      if (cabangFilter !== "all") qs.set("cabang", cabangFilter);
      if (kategoriFilter !== "all") qs.set("kategori", kategoriFilter);
      if (debouncedSearch) qs.set("q", debouncedSearch);
      if (cabangOptions.length === 0 || kategoriOptions.length === 0) {
        qs.set("includeFilters", "1");
      }

      const res = await fetch(`/api/pengajuan?${qs.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          setItems(json.data);
          if (json.pagination) {
            setTotal(json.pagination.total ?? json.data.length);
            setTotalPages(Math.max(1, json.pagination.totalPages ?? 1));
          } else {
            setTotal(json.data.length);
            setTotalPages(1);
          }
          if (json.statusCounts && typeof json.statusCounts === "object") {
            setStatusCounts(json.statusCounts);
          }
          if (json.filterOptions) {
            if (Array.isArray(json.filterOptions.cabang)) {
              setCabangOptions(json.filterOptions.cabang);
            }
            if (Array.isArray(json.filterOptions.kategori)) {
              setKategoriOptions(json.filterOptions.kategori);
            }
          }
          setIsLoading(false);
          return;
        }
      }

      // Fallback local storage
      const localData = getStoredPengajuan().filter((i) => i.status !== "DRAFT");
      setItems(localData);
      setTotal(localData.length);
      setTotalPages(Math.max(1, Math.ceil(localData.length / limit)));
    } catch (err) {
      console.warn("Gagal memuat data pengajuan:", err);
      const localData = getStoredPengajuan().filter((i) => i.status !== "DRAFT");
      setItems(localData);
      setTotal(localData.length);
      setTotalPages(Math.max(1, Math.ceil(localData.length / limit)));
    } finally {
      setIsLoading(false);
    }
  }, [
    activeTab,
    page,
    limit,
    cabangFilter,
    kategoriFilter,
    debouncedSearch,
    cabangOptions.length,
    kategoriOptions.length,
  ]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const masukSnbCount = statusCounts.USULAN_KONTRAKTOR || 0;
  const gagalKuorumCount = statusCounts.DITOLAK_KONTRAKTOR || 0;
  const ditolakTotalCount = masukSnbCount + gagalKuorumCount;

  const tabCounts = useMemo(() => {
    const c = (k: string) => statusCounts[k] || 0;
    return {
      approval: c("PENDING_REGIONAL_MGR"),
      ditolak: ditolakTotalCount,
      kuorum: c("PENDING_KONTRAKTOR"),
      riwayat: c("RELEASED") + c("DITOLAK"),
    };
  }, [statusCounts, ditolakTotalCount]);

  const ringkasanPenolakan = useMemo(
    () => ringkasStatusPenolakan(masukSnbCount, gagalKuorumCount),
    [masukSnbCount, gagalKuorumCount]
  );

  const handleResetFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setKategoriFilter("all");
    setCabangFilter("all");
    setPage(1);
  };

  const activeMeta = TAB_META[activeTab];

  return (
    <AppLayoutShell
      user={user}
      breadcrumbs={[
        { label: "Regional Manager", href: "/regional-manager" },
        { label: "Persetujuan Harga" },
      ]}
    >
      <div className="space-y-4">
        <WorkspacePageHeader
          title="Persetujuan Harga"
          subtitle="Tinjau harga survei dan pantau penawaran kontraktor."
        />

        {/* Banner Peringatan Penolakan / Banding Kontraktor */}
        {!isLoading && ditolakTotalCount > 0 && (
          <div
            role="alert"
            className="bg-white border-2 border-[#ED1C24] rounded-xl p-4 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3"
          >
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#ED1C24] text-white flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 stroke-[2.2]" />
              </div>
              <div>
                <p className="text-sm font-black text-slate-900">
                  Penolakan Kontraktor ({ditolakTotalCount} Tiket)
                </p>
                {ringkasanPenolakan && (
                  <p className="text-xs font-semibold text-slate-700 mt-0.5">
                    {ringkasanPenolakan}
                  </p>
                )}
              </div>
            </div>

            {activeTab !== "ditolak" && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab("ditolak");
                  setPage(1);
                }}
                className="inline-flex items-center px-3.5 py-1.5 rounded-lg bg-[#ED1C24] hover:bg-[#C4141B] text-white text-xs font-black transition-colors cursor-pointer"
              >
                Lihat Semua
              </button>
            )}
          </div>
        )}

        <WorkspaceToolbar
          tabs={[
            {
              key: "approval",
              label: "Menunggu Persetujuan",
              count: tabCounts.approval,
              icon: <ClipboardCheck className="w-4 h-4" />,
              tone: "blue",
            },
            {
              key: "ditolak",
              label: "Ditolak Kontraktor (Masuk S&B)",
              count: tabCounts.ditolak,
              icon: <AlertTriangle className="w-4 h-4" />,
              tone: "red",
              alertBadge: true,
            },
            {
              key: "kuorum",
              label: "Penawaran Kontraktor",
              count: tabCounts.kuorum,
              icon: <Vote className="w-4 h-4" />,
              tone: "blue",
            },
            {
              key: "riwayat",
              label: "Riwayat",
              count: tabCounts.riwayat,
              icon: <CheckCircle2 className="w-4 h-4" />,
              tone: "emerald",
            },
          ]}
          activeTab={activeTab}
          onTabChange={(key) => {
            setActiveTab(key as RegionalTabKey);
            setPage(1);
          }}
          searchValue={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          searchPlaceholder="Cari tiket, nama item, atau cabang..."
          hasActiveFilters={Boolean(
            search || kategoriFilter !== "all" || cabangFilter !== "all"
          )}
          onResetFilters={handleResetFilters}
          filters={
            <>
              <select
                value={cabangFilter}
                onChange={(e) => {
                  setCabangFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 bg-white border-2 border-slate-300 rounded-lg px-3 text-xs font-bold text-slate-800 outline-none focus:border-[#005BAC] cursor-pointer"
              >
                <option value="all">Semua Cabang</option>
                {cabangOptions.map((c) => (
                  <option key={c} value={c}>
                    Cabang {c}
                  </option>
                ))}
              </select>

              <select
                value={kategoriFilter}
                onChange={(e) => {
                  setKategoriFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 bg-white border-2 border-slate-300 rounded-lg px-3 text-xs font-bold text-slate-800 outline-none focus:border-[#005BAC] cursor-pointer"
              >
                <option value="all">Semua Kategori</option>
                {kategoriOptions.map((kat) => (
                  <option key={kat} value={kat}>
                    {kat}
                  </option>
                ))}
              </select>
            </>
          }
        />

        <PengajuanHargaTable
          items={items}
          loading={isLoading}
          title={activeMeta.title}
          showTanggal={true}
          showCabang={true}
          showStatus={true}
          showHarga={true}
          showCatatanReview={activeMeta.showCatatanReview}
          emptyTitle={activeMeta.emptyTitle}
          emptyDescription={activeMeta.emptyDescription}
          onResetFilter={handleResetFilters}
          getDetailHref={(item) => `/regional-manager/${item.id}`}
          pagination={{
            page,
            limit,
            total,
            totalPages,
            onPageChange: setPage,
            onLimitChange: (nextLimit) => {
              setLimit(nextLimit);
              setPage(1);
            },
          }}
        />
      </div>
    </AppLayoutShell>
  );
}
