"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  ClipboardCheck,
  Vote,
  Search,
  RotateCcw,
  Building2,
  AlertTriangle,
} from "lucide-react";
import { AppLayoutShell } from "@/components/global/AppLayoutShell";
import { PengajuanHargaTable } from "@/components/global/table/PengajuanHargaTable";
import { PengajuanHargaItem, UserSessionProfile } from "@/types";
import { getStoredPengajuan } from "@/lib/pengajuanStorage";
import {
  kelompokkanTiketRegional,
  ringkasStatusPenolakan,
} from "@/lib/regional-dashboard-util";

export default function RegionalManagerDashboardPage() {
  // Tab State: 'approval' | 'ditolak' | 'kuorum'
  const [activeTab, setActiveTab] = useState<"approval" | "ditolak" | "kuorum">("approval");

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
      <div className="space-y-6">
        {/* Hero Section Bersih & Tegas */}
        <div className="bg-white border-2 border-slate-300 rounded-2xl p-5 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#005BAC] text-white flex items-center justify-center shrink-0 shadow-xs">
              <ShieldCheck className="w-6 h-6 stroke-[2.2]" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg md:text-xl font-black text-slate-900 tracking-tight">
                  B&amp;M Regional Manager
                </h1>
              </div>
              <p className="text-xs text-slate-600 font-medium mt-1">
                Persetujuan harga satuan dan penawaran kontraktor.
              </p>
            </div>
          </div>

          {/* Quick Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => setActiveTab("approval")}
              className="bg-white border-2 border-rose-400 hover:border-rose-600 rounded-xl px-3.5 py-2 text-center min-w-[110px] shadow-2xs transition-colors cursor-pointer"
            >
              <span className="text-[11px] text-rose-800 font-extrabold block uppercase tracking-wider">
                Perlu Persetujuan
              </span>
              <span className="text-xl font-black text-rose-900 leading-tight">
                {itemsApprovalRaw.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("ditolak")}
              className={`bg-white border-2 rounded-xl px-3.5 py-2 text-center min-w-[110px] shadow-2xs transition-colors cursor-pointer ${
                itemsDitolakRaw.length > 0
                  ? "border-[#ED1C24] hover:border-[#C4141B]"
                  : "border-slate-300 hover:border-slate-400"
              }`}
            >
              <span
                className={`text-[11px] font-extrabold block uppercase tracking-wider ${
                  itemsDitolakRaw.length > 0 ? "text-[#990F14]" : "text-slate-600"
                }`}
              >
                Ditolak Kontraktor
              </span>
              <span
                className={`text-xl font-black leading-tight ${
                  itemsDitolakRaw.length > 0 ? "text-[#990F14]" : "text-slate-900"
                }`}
              >
                {itemsDitolakRaw.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("kuorum")}
              className="bg-white border-2 border-blue-400 hover:border-blue-600 rounded-xl px-3.5 py-2 text-center min-w-[110px] shadow-2xs transition-colors cursor-pointer"
            >
              <span className="text-[11px] text-blue-800 font-extrabold block uppercase tracking-wider">
                Penawaran Berjalan
              </span>
              <span className="text-xl font-black text-blue-900 leading-tight">
                {itemsKuorumRaw.length}
              </span>
            </button>
          </div>
        </div>

        {/* Alert Banner Penolakan Kontraktor (Tampil hanya jika ada >= 1 tiket ditolak/banding) */}
        {!isLoading && itemsDitolakRaw.length > 0 && (
          <div
            role="alert"
            className="bg-white border-2 border-[#ED1C24] rounded-2xl p-4 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3"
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
                  className="inline-flex items-center px-3 py-1.5 rounded-xl bg-white border-2 border-slate-300 text-xs font-bold text-slate-800 hover:border-[#005BAC] hover:text-[#005BAC] transition-colors"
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
                  className="inline-flex items-center px-3.5 py-1.5 rounded-xl bg-[#ED1C24] hover:bg-[#C4141B] text-white text-xs font-black transition-colors cursor-pointer"
                >
                  Lihat Semua
                </button>
              )}
            </div>
          </div>
        )}

        {/* Tab Selector & Toolbar Pencarian */}
        <div className="bg-white border-2 border-slate-300 rounded-2xl p-4 shadow-2xs space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            {/* 3 Tab Utama */}
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setActiveTab("approval")}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-black transition-all border-2 cursor-pointer ${
                  activeTab === "approval"
                    ? "bg-white border-[#005BAC] text-[#005BAC] shadow-xs"
                    : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200"
                }`}
              >
                <ClipboardCheck className="w-4 h-4 text-rose-600" />
                <span>Menunggu Persetujuan</span>
                <span
                  className={`text-[11px] px-2 py-0.5 rounded-full font-bold ${
                    activeTab === "approval"
                      ? "bg-rose-600 text-white"
                      : "bg-slate-300 text-slate-800"
                  }`}
                >
                  {itemsApprovalRaw.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("ditolak")}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-black transition-all border-2 cursor-pointer ${
                  activeTab === "ditolak"
                    ? "bg-white border-[#ED1C24] text-[#990F14] shadow-xs"
                    : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200"
                }`}
              >
                <AlertTriangle className="w-4 h-4 text-[#ED1C24]" />
                <span>Ditolak Kontraktor (Masuk S&amp;B)</span>
                <span
                  className={`text-[11px] px-2 py-0.5 rounded-full font-bold ${
                    itemsDitolakRaw.length > 0
                      ? "bg-[#ED1C24] text-white"
                      : "bg-slate-300 text-slate-800"
                  }`}
                >
                  {itemsDitolakRaw.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("kuorum")}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-black transition-all border-2 cursor-pointer ${
                  activeTab === "kuorum"
                    ? "bg-white border-[#005BAC] text-[#005BAC] shadow-xs"
                    : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200"
                }`}
              >
                <Vote className="w-4 h-4 text-blue-600" />
                <span>Penawaran Kontraktor</span>
                <span
                  className={`text-[11px] px-2 py-0.5 rounded-full font-bold ${
                    activeTab === "kuorum"
                      ? "bg-blue-600 text-white"
                      : "bg-slate-300 text-slate-800"
                  }`}
                >
                  {itemsKuorumRaw.length}
                </span>
              </button>
            </div>
          </div>

          {/* Toolbar Pencarian & Filter Sederhana */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-3 border-t-2 border-slate-200">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari tiket, nama item, atau cabang..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-white border-2 border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#005BAC] outline-none"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Filter Cabang */}
              <div className="flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                <select
                  value={cabangFilter}
                  onChange={(e) => setCabangFilter(e.target.value)}
                  className="bg-white border-2 border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-700 outline-none focus:border-[#005BAC]"
                >
                  <option value="all">Semua Cabang</option>
                  {cabangOptions.map((c) => (
                    <option key={c} value={c}>
                      Cabang {c}
                    </option>
                  ))}
                </select>
              </div>

              {/* Filter Kategori */}
              <select
                value={kategoriFilter}
                onChange={(e) => setKategoriFilter(e.target.value)}
                className="bg-white border-2 border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-700 outline-none focus:border-[#005BAC]"
              >
                <option value="all">Semua Kategori</option>
                {kategoriOptions.map((kat) => (
                  <option key={kat} value={kat}>
                    {kat}
                  </option>
                ))}
              </select>

              {(search || kategoriFilter !== "all" || cabangFilter !== "all") && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-slate-700 bg-white border-2 border-slate-300 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                  title="Reset Filter"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>
        </div>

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
      </div>
    </AppLayoutShell>
  );
}
