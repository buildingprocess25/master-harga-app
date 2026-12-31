"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  ClipboardCheck,
  Calculator,
  Vote,
  Clock,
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

type SbTabKey =
  | "validasi_spek"
  | "approval_harga"
  | "usulan_kontraktor"
  | "diproses"
  | "riwayat";

const TAB_STATUS_MAP: Record<SbTabKey, string> = {
  validasi_spek: "DIAJUKAN,PERLU_REVISI",
  approval_harga: "PENDING_SB_SPECIALIST",
  usulan_kontraktor: "USULAN_KONTRAKTOR",
  diproses:
    "SIAP_SURVEI,RETURNED_TO_BC,PENDING_BM_MGR,PENDING_REGIONAL_MGR,PENDING_KONTRAKTOR",
  riwayat: "RELEASED,DITOLAK,DITOLAK_KONTRAKTOR",
};

const TAB_META: Record<
  SbTabKey,
  {
    title: string;
    showHarga: boolean;
    showCatatanReview: boolean;
    emptyTitle: string;
    emptyDescription: string;
  }
> = {
  validasi_spek: {
    title: "Daftar Pengajuan Spesifikasi Baru dari Cabang",
    showHarga: false,
    showCatatanReview: true,
    emptyTitle: "Tidak Ada Pengajuan Spesifikasi Baru",
    emptyDescription:
      "Saat ini tidak ada permohonan spesifikasi material yang menunggu validasi S&B Specialist.",
  },
  approval_harga: {
    title: "Daftar Evaluasi Harga Satuan Pasca-Survei Pasar Cabang",
    showHarga: true,
    showCatatanReview: false,
    emptyTitle: "Tidak Ada Antrean Review Harga",
    emptyDescription:
      "Belum ada tiket survei yang selesai diinput oleh Building Coordinator dan diverifikasi BM.",
  },
  usulan_kontraktor: {
    title: "Daftar Usulan Banding dari Rekanan Kontraktor",
    showHarga: true,
    showCatatanReview: true,
    emptyTitle: "Tidak Ada Banding Rekanan",
    emptyDescription:
      "Tidak ada usulan keberatan atau banding harga yang masuk dari rekanan kontraktor cabang.",
  },
  diproses: {
    title: "Daftar Pengajuan Sedang Diproses",
    showHarga: true,
    showCatatanReview: true,
    emptyTitle: "Tidak Ada Pengajuan Diproses",
    emptyDescription:
      "Belum ada pengajuan yang sedang berjalan di tahap survei, approval, atau kuorum.",
  },
  riwayat: {
    title: "Riwayat Pengajuan Selesai",
    showHarga: true,
    showCatatanReview: true,
    emptyTitle: "Belum Ada Riwayat",
    emptyDescription: "Belum ada pengajuan yang selesai atau ditolak.",
  },
};

export default function SBSpecialistDashboardPage() {
  const [activeTab, setActiveTab] = useState<SbTabKey>("validasi_spek");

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
        const userRes = await fetch("/api/auth/me?role=SB_SPECIALIST");
        if (userRes.ok) {
          const userData = await userRes.json();
          if (userData.success && userData.user) {
            setUser(userData.user);
          }
        }
      } catch (err) {
        console.warn("Gagal memuat sesi S&B Specialist:", err);
      }
    }
    fetchUser();
  }, []);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const qs = new URLSearchParams();
      qs.set("role", "SB_SPECIALIST");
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

  const tabCounts = useMemo(() => {
    const c = (k: string) => statusCounts[k] || 0;
    return {
      validasi_spek: c("DIAJUKAN") + c("PERLU_REVISI"),
      approval_harga: c("PENDING_SB_SPECIALIST"),
      usulan_kontraktor: c("USULAN_KONTRAKTOR"),
      diproses:
        c("SIAP_SURVEI") +
        c("RETURNED_TO_BC") +
        c("PENDING_BM_MGR") +
        c("PENDING_REGIONAL_MGR") +
        c("PENDING_KONTRAKTOR"),
      riwayat: c("RELEASED") + c("DITOLAK") + c("DITOLAK_KONTRAKTOR"),
    };
  }, [statusCounts]);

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
        { label: "S&B Specialist", href: "/sb-specialist" },
        { label: "Dashboard Alur Pengajuan" },
      ]}
    >
      <div className="space-y-4">
        <WorkspacePageHeader
          title="Pengajuan & Evaluasi AHSP"
          subtitle="Validasi spesifikasi, evaluasi harga survei, dan banding kontraktor."
        />

        <WorkspaceToolbar
          tabs={[
            {
              key: "validasi_spek",
              label: "Pengajuan Spesifikasi",
              count: tabCounts.validasi_spek,
              icon: <ClipboardCheck className="w-4 h-4" />,
              tone: "blue",
            },
            {
              key: "approval_harga",
              label: "Persetujuan Harga Survei",
              count: tabCounts.approval_harga,
              icon: <Calculator className="w-4 h-4" />,
              tone: "amber",
            },
            {
              key: "usulan_kontraktor",
              label: "Banding Kontraktor",
              count: tabCounts.usulan_kontraktor,
              icon: <Vote className="w-4 h-4" />,
              tone: "purple",
              alertBadge: true,
            },
            {
              key: "diproses",
              label: "Diproses",
              count: tabCounts.diproses,
              icon: <Clock className="w-4 h-4" />,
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
            setActiveTab(key as SbTabKey);
            setPage(1);
          }}
          searchValue={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          searchPlaceholder="Cari kode tiket, nama item, merk, atau cabang..."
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
          showHarga={activeMeta.showHarga}
          showCatatanReview={activeMeta.showCatatanReview}
          emptyTitle={activeMeta.emptyTitle}
          emptyDescription={activeMeta.emptyDescription}
          onResetFilter={handleResetFilters}
          getDetailHref={(item) => `/sb-specialist/${item.id}`}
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
