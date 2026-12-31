"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  ClipboardList,
  AlertCircle,
  Clock,
  CheckCircle2,
} from "lucide-react";
import { AppLayoutShell } from "@/components/global/AppLayoutShell";
import {
  WorkspacePageHeader,
  WorkspaceToolbar,
} from "@/components/global/WorkspaceToolbar";
import { PengajuanHargaTable } from "@/components/global/table/PengajuanHargaTable";
import { ModalCatatanApprover } from "@/components/building-coordinator/ModalCatatanApprover";
import { PengajuanHargaItem, UserSessionProfile } from "@/types";
import { getStoredPengajuan } from "@/lib/pengajuanStorage";

type BcTabKey = "siap_survei" | "revisi" | "diproses" | "selesai";

const TAB_STATUS_MAP: Record<BcTabKey, string> = {
  siap_survei: "SIAP_SURVEI",
  revisi: "RETURNED_TO_BC",
  diproses:
    "PENDING_BM_MGR,PENDING_SB_SPECIALIST,PENDING_REGIONAL_MGR,PENDING_KONTRAKTOR,USULAN_KONTRAKTOR",
  selesai: "RELEASED,DITOLAK,DITOLAK_KONTRAKTOR",
};

const TAB_META: Record<
  BcTabKey,
  {
    title: string;
    showHarga: boolean;
    showCatatanReview: boolean;
    emptyTitle: string;
    emptyDescription: string;
  }
> = {
  siap_survei: {
    title: "Daftar Material Menunggu Survei Fisik 3 Toko",
    showHarga: false,
    showCatatanReview: false,
    emptyTitle: "Tidak Ada Material Menunggu Survei",
    emptyDescription:
      "Semua material di cabang ini sudah disurvei atau belum diverifikasi oleh S&B Specialist.",
  },
  revisi: {
    title: "Daftar Pengajuan Perlu Perbaikan Survei dari B&M Manager",
    showHarga: true,
    showCatatanReview: true,
    emptyTitle: "Tidak Ada Tiket Revisi Survei",
    emptyDescription:
      "Tidak ada data survei toko yang dikembalikan oleh B&M Manager untuk diperbaiki.",
  },
  diproses: {
    title: "Daftar Pengajuan Harga Sedang Diproses (Layer 1 - 4 Approval)",
    showHarga: true,
    showCatatanReview: false,
    emptyTitle: "Belum Ada Pengajuan Diproses",
    emptyDescription:
      "Tidak ada survei harga yang sedang berjalan dalam rantai verifikasi bertingkat.",
  },
  selesai: {
    title: "Daftar Harga Resmi Selesai & Rilis Master Katalog",
    showHarga: true,
    showCatatanReview: false,
    emptyTitle: "Belum Ada Harga Selesai",
    emptyDescription:
      "Belum ada material yang telah menyelesaikan seluruh kuorum rekanan dan disahkan.",
  },
};

export default function BuildingCoordinatorDashboardPage() {
  const [activeTab, setActiveTab] = useState<BcTabKey>("siap_survei");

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
  const [merkOptions, setMerkOptions] = useState<string[]>([]);

  // Modal Catatan Review Approver State
  const [selectedCatatanItem, setSelectedCatatanItem] =
    useState<PengajuanHargaItem | null>(null);
  const [isCatatanModalOpen, setIsCatatanModalOpen] = useState(false);

  // Search & Filter State (strictly locked to user's branch, no branch dropdown)
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [kategoriFilter, setKategoriFilter] = useState("all");
  const [merkFilter, setMerkFilter] = useState("all");

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    async function fetchUser() {
      try {
        const userRes = await fetch("/api/auth/me?role=BUILDING_COORDINATOR");
        if (userRes.ok) {
          const userData = await userRes.json();
          if (userData.success && userData.user) {
            setUser(userData.user);
          }
        }
      } catch (err) {
        console.warn("Gagal memuat sesi Building Coordinator:", err);
      }
    }
    fetchUser();
  }, []);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const qs = new URLSearchParams();
      qs.set("role", "BUILDING_COORDINATOR");
      qs.set("statuses", TAB_STATUS_MAP[activeTab]);
      qs.set("page", String(page));
      qs.set("limit", String(limit));
      if (kategoriFilter !== "all") qs.set("kategori", kategoriFilter);
      if (merkFilter !== "all") qs.set("merk", merkFilter);
      if (debouncedSearch) qs.set("q", debouncedSearch);
      if (kategoriOptions.length === 0 || merkOptions.length === 0) {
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
            if (Array.isArray(json.filterOptions.kategori)) {
              setKategoriOptions(json.filterOptions.kategori);
            }
            if (Array.isArray(json.filterOptions.merk)) {
              setMerkOptions(json.filterOptions.merk);
            }
          }
          setIsLoading(false);
          return;
        }
      }

      // Fallback ke localStorage jika API offline
      const localData = getStoredPengajuan().filter((i) => i.status !== "DRAFT");
      setItems(localData);
      setTotal(localData.length);
      setTotalPages(Math.max(1, Math.ceil(localData.length / limit)));
    } catch (err) {
      console.warn("Gagal fetch data pengajuan:", err);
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
    kategoriFilter,
    merkFilter,
    debouncedSearch,
    kategoriOptions.length,
    merkOptions.length,
  ]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const tabCounts = useMemo(() => {
    const c = (k: string) => statusCounts[k] || 0;
    return {
      siap_survei: c("SIAP_SURVEI"),
      revisi: c("RETURNED_TO_BC"),
      diproses:
        c("PENDING_BM_MGR") +
        c("PENDING_SB_SPECIALIST") +
        c("PENDING_REGIONAL_MGR") +
        c("PENDING_KONTRAKTOR") +
        c("USULAN_KONTRAKTOR"),
      selesai: c("RELEASED") + c("DITOLAK") + c("DITOLAK_KONTRAKTOR"),
    };
  }, [statusCounts]);

  const handleResetFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setKategoriFilter("all");
    setMerkFilter("all");
    setPage(1);
  };

  const handleOpenCatatan = (item: PengajuanHargaItem) => {
    setSelectedCatatanItem(item);
    setIsCatatanModalOpen(true);
  };

  const activeMeta = TAB_META[activeTab];

  return (
    <AppLayoutShell
      user={user}
      breadcrumbs={[
        { label: "Building Coordinator", href: "/building-coordinator" },
        { label: "Survei Pasar" },
      ]}
    >
      <div className="space-y-4">
        <WorkspacePageHeader
          title="Survei Pasar"
          subtitle="Input dan perbarui hasil survei harga material di cabang."
        />

        <WorkspaceToolbar
          tabs={[
            {
              key: "siap_survei",
              label: "Siap Survei",
              count: tabCounts.siap_survei,
              icon: <ClipboardList className="w-4 h-4" />,
              tone: "amber",
            },
            {
              key: "revisi",
              label: "Perlu Revisi",
              count: tabCounts.revisi,
              icon: <AlertCircle className="w-4 h-4" />,
              tone: "red",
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
              key: "selesai",
              label: "Selesai",
              count: tabCounts.selesai,
              icon: <CheckCircle2 className="w-4 h-4" />,
              tone: "emerald",
            },
          ]}
          activeTab={activeTab}
          onTabChange={(key) => {
            setActiveTab(key as BcTabKey);
            setPage(1);
          }}
          searchValue={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          searchPlaceholder="Cari kode tiket, nama material, merk..."
          hasActiveFilters={Boolean(
            search || kategoriFilter !== "all" || merkFilter !== "all"
          )}
          onResetFilters={handleResetFilters}
          filters={
            <>
              <select
                value={kategoriFilter}
                onChange={(e) => {
                  setKategoriFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 px-3 text-xs font-bold rounded-lg bg-white border-2 border-slate-300 text-slate-800 focus:border-[#005BAC] outline-none cursor-pointer"
              >
                <option value="all">Semua Kategori</option>
                {kategoriOptions.map((kat) => (
                  <option key={kat} value={kat}>
                    {kat}
                  </option>
                ))}
              </select>

              <select
                value={merkFilter}
                onChange={(e) => {
                  setMerkFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 px-3 text-xs font-bold rounded-lg bg-white border-2 border-slate-300 text-slate-800 focus:border-[#005BAC] outline-none cursor-pointer"
              >
                <option value="all">Semua Merk</option>
                {merkOptions.map((m) => (
                  <option key={m} value={m}>
                    {m}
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
          showCabang={false}
          showStatus={true}
          showHarga={activeMeta.showHarga}
          showCatatanReview={activeMeta.showCatatanReview}
          onViewCatatan={
            activeTab === "revisi" ? (item) => handleOpenCatatan(item) : undefined
          }
          emptyTitle={activeMeta.emptyTitle}
          emptyDescription={activeMeta.emptyDescription}
          onResetFilter={handleResetFilters}
          getDetailHref={(item) => `/building-coordinator/${item.id}`}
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

      {/* Modal Catatan Pengembalian Survei */}
      <ModalCatatanApprover
        isOpen={isCatatanModalOpen}
        onClose={() => setIsCatatanModalOpen(false)}
        item={selectedCatatanItem}
      />
    </AppLayoutShell>
  );
}
