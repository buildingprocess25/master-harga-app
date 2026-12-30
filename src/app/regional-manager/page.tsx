"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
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
import {
  kelompokkanTiketRegional,
  ringkasStatusPenolakan,
} from "@/lib/regional-dashboard-util";

export default function RegionalManagerDashboardPage() {
  // Tab State: 'approval' | 'ditolak' | 'kuorum' | 'riwayat'
  const [activeTab, setActiveTab] = useState<
    "approval" | "ditolak" | "kuorum" | "riwayat"
  >("approval");

  // User & Data State
  const [user, setUser] = useState<UserSessionProfile | null>(null);
  const [items, setItems] = useState<PengajuanHargaItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Search & Filter State
  const [search, setSearch] = useState("");
  const [kategoriFilter, setKategoriFilter] = useState("all");
  const [cabangFilter, setCabangFilter] = useState("all");

  const fetchData = async () => {
    setIsLoading(true);
    try {
      // 1. Fetch User Session
      const userRes = await fetch("/api/auth/me?role=REGIONAL_MANAGER");
      if (userRes.ok) {
        const userData = await userRes.json();
        if (userData.success && userData.user) {
          setUser(userData.user);
        }
      }

      // 2. Fetch Tickets from API
      const res = await fetch("/api/pengajuan?role=REGIONAL_MANAGER");
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data) && json.data.length > 0) {
          setItems(json.data);
          setIsLoading(false);
          return;
        }
      }

      // Fallback local storage
      const localData = getStoredPengajuan();
      setItems(localData);
    } catch (err) {
      console.warn("Gagal memuat data pengajuan:", err);
      const localData = getStoredPengajuan();
      setItems(localData);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Filter Helper
  const applyFilters = (itemList: PengajuanHargaItem[]) => {
    return itemList.filter((item) => {
      if (kategoriFilter !== "all" && item.kategori !== kategoriFilter) {
        return false;
      }
      if (cabangFilter !== "all") {
        const cName = (item.namaCabang || item.cabang || "").toLowerCase();
        if (!cName.includes(cabangFilter.toLowerCase())) {
          return false;
        }
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const noTiket = (item.noTiket || "").toLowerCase();
        const nama = (item.namaItem || item.item || "").toLowerCase();
        const merk = (item.merk || "").toLowerCase();
        const kode = (item.kodeItem || item.kode || "").toLowerCase();
        const cabang = (item.namaCabang || item.cabang || "").toLowerCase();

        if (
          !noTiket.includes(q) &&
          !nama.includes(q) &&
          !merk.includes(q) &&
          !kode.includes(q) &&
          !cabang.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  };

  const {
    approval: itemsApprovalRaw,
    ditolakKontraktor: itemsDitolakRaw,
    kuorumAktif: itemsKuorumRaw,
    riwayat: itemsRiwayatRaw,
    masukSnbCount,
    gagalKuorumCount,
  } = useMemo(() => kelompokkanTiketRegional(items), [items]);

  // 1. Tab Menunggu Persetujuan Layer 3 (Status PENDING_REGIONAL_MGR)
  const itemsApproval = useMemo(
    () => applyFilters(itemsApprovalRaw),
    [itemsApprovalRaw, search, kategoriFilter, cabangFilter]
  );

  // 2. Tab Ditolak Kontraktor / Masuk Evaluasi S&B (USULAN_KONTRAKTOR & DITOLAK_KONTRAKTOR)
  const itemsDitolak = useMemo(
    () => applyFilters(itemsDitolakRaw),
    [itemsDitolakRaw, search, kategoriFilter, cabangFilter]
  );

  // 3. Tab Penawaran Kontraktor Berjalan (Status PENDING_KONTRAKTOR)
  const itemsKuorum = useMemo(
    () => applyFilters(itemsKuorumRaw),
    [itemsKuorumRaw, search, kategoriFilter, cabangFilter]
  );

  // 4. Tab Riwayat Final (RELEASED & DITOLAK)
  const itemsRiwayat = useMemo(
    () => applyFilters(itemsRiwayatRaw),
    [itemsRiwayatRaw, search, kategoriFilter, cabangFilter]
  );

  const ringkasanPenolakan = useMemo(
    () => ringkasStatusPenolakan(masukSnbCount, gagalKuorumCount),
    [masukSnbCount, gagalKuorumCount]
  );

  // Ekstrak Opsi Filter Kategori & Cabang
  const kategoriOptions = useMemo(() => {
    const setKat = new Set<string>();
    items.forEach((i) => {
      if (i.kategori) setKat.add(i.kategori);
    });
    return Array.from(setKat);
  }, [items]);

  const cabangOptions = useMemo(() => {
    const setCab = new Set<string>();
    items.forEach((i) => {
      const c = i.namaCabang || i.cabang;
      if (c) setCab.add(c.replace(/^(cabang\s*)+/i, "").trim());
    });
    return Array.from(setCab);
  }, [items]);

  const handleResetFilters = () => {
    setSearch("");
    setKategoriFilter("all");
    setCabangFilter("all");
  };

  return (
    <AppLayoutShell
      user={user}
      breadcrumbs={[
        { label: "Regional Manager", href: "/regional-manager" },
        { label: "Persetujuan" },
      ]}
    >
      <div className="space-y-4">
        <WorkspacePageHeader
          title="Persetujuan Regional"
          subtitle="Review harga satuan dan pantau penawaran kontraktor."
        />

        {/* Alert Banner Penolakan Kontraktor (Tampil hanya jika ada >= 1 tiket ditolak/banding) */}
        {!isLoading && itemsDitolakRaw.length > 0 && (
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
                  Penolakan Kontraktor ({itemsDitolakRaw.length} Tiket)
                </p>
                {ringkasanPenolakan && (
                  <p className="text-xs font-semibold text-slate-700 mt-0.5">
                    {ringkasanPenolakan}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {itemsDitolakRaw.slice(0, 3).map((tiket) => (
                <Link
                  key={tiket.id}
                  href={`/regional-manager/${tiket.id}`}
                  className="inline-flex items-center px-3 py-1.5 rounded-lg bg-white border-2 border-slate-300 text-xs font-bold text-slate-800 hover:border-[#005BAC] hover:text-[#005BAC] transition-colors"
                >
                  <span className="truncate max-w-[200px]">
                    {tiket.namaItem || tiket.item} · {tiket.cabang}
                  </span>
                </Link>
              ))}
              {activeTab !== "ditolak" && (
                <button
                  type="button"
                  onClick={() => setActiveTab("ditolak")}
                  className="inline-flex items-center px-3.5 py-1.5 rounded-lg bg-[#ED1C24] hover:bg-[#C4141B] text-white text-xs font-black transition-colors cursor-pointer"
                >
                  Lihat Semua
                </button>
              )}
            </div>
          </div>
        )}

        <WorkspaceToolbar
          tabs={[
            {
              key: "approval",
              label: "Menunggu Persetujuan",
              count: itemsApprovalRaw.length,
              icon: <ClipboardCheck className="w-4 h-4" />,
              tone: "blue",
            },
            {
              key: "ditolak",
              label: "Ditolak Kontraktor (Masuk S&B)",
              count: itemsDitolakRaw.length,
              icon: <AlertTriangle className="w-4 h-4" />,
              tone: "red",
              alertBadge: true,
            },
            {
              key: "kuorum",
              label: "Penawaran Kontraktor",
              count: itemsKuorumRaw.length,
              icon: <Vote className="w-4 h-4" />,
              tone: "blue",
            },
            {
              key: "riwayat",
              label: "Riwayat",
              count: itemsRiwayatRaw.length,
              icon: <CheckCircle2 className="w-4 h-4" />,
              tone: "emerald",
            },
          ]}
          activeTab={activeTab}
          onTabChange={(key) =>
            setActiveTab(key as "approval" | "ditolak" | "kuorum" | "riwayat")
          }
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari tiket, nama item, atau cabang..."
          hasActiveFilters={Boolean(
            search || kategoriFilter !== "all" || cabangFilter !== "all"
          )}
          onResetFilters={handleResetFilters}
          filters={
            <>
              <select
                value={cabangFilter}
                onChange={(e) => setCabangFilter(e.target.value)}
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
                onChange={(e) => setKategoriFilter(e.target.value)}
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

        {/* Tabel Data Sesuai Tab Aktif */}
        {activeTab === "approval" && (
          <PengajuanHargaTable
            items={itemsApproval}
            loading={isLoading}
            title="Pengajuan Menunggu Persetujuan"
            showTanggal={true}
            showCabang={true}
            showStatus={true}
            showHarga={true}
            showCatatanReview={false}
            emptyTitle="Tidak Ada Pengajuan"
            emptyDescription="Belum ada pengajuan harga yang perlu disetujui."
            onResetFilter={handleResetFilters}
            getDetailHref={(item) => `/regional-manager/${item.id}`}
          />
        )}

        {activeTab === "ditolak" && (
          <PengajuanHargaTable
            items={itemsDitolak}
            loading={isLoading}
            title="Ditolak Kontraktor (Masuk S&B)"
            showTanggal={true}
            showCabang={true}
            showStatus={true}
            showHarga={true}
            showCatatanReview={true}
            emptyTitle="Tidak Ada Penolakan"
            emptyDescription="Tidak ada penawaran yang ditolak kontraktor."
            onResetFilter={handleResetFilters}
            getDetailHref={(item) => `/regional-manager/${item.id}`}
          />
        )}

        {activeTab === "kuorum" && (
          <PengajuanHargaTable
            items={itemsKuorum}
            loading={isLoading}
            title="Penawaran Kontraktor"
            showTanggal={true}
            showCabang={true}
            showStatus={true}
            showHarga={true}
            showCatatanReview={true}
            emptyTitle="Tidak Ada Data"
            emptyDescription="Belum ada penawaran kontraktor yang sedang berjalan."
            onResetFilter={handleResetFilters}
            getDetailHref={(item) => `/regional-manager/${item.id}`}
          />
        )}

        {activeTab === "riwayat" && (
          <PengajuanHargaTable
            items={itemsRiwayat}
            loading={isLoading}
            title="Riwayat Pengajuan"
            showTanggal={true}
            showCabang={true}
            showStatus={true}
            showHarga={true}
            showCatatanReview={true}
            emptyTitle="Belum Ada Riwayat"
            emptyDescription="Belum ada pengajuan yang selesai atau ditolak."
            onResetFilter={handleResetFilters}
            getDetailHref={(item) => `/regional-manager/${item.id}`}
          />
        )}
      </div>
    </AppLayoutShell>
  );
}
