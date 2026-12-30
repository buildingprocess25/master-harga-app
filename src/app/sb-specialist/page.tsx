"use client";

import React, { useState, useEffect, useMemo } from "react";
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

export default function SBSpecialistDashboardPage() {
  // Tab State: 'validasi_spek' | 'approval_harga' | 'usulan_kontraktor' | 'diproses' | 'riwayat'
  const [activeTab, setActiveTab] = useState<
    | "validasi_spek"
    | "approval_harga"
    | "usulan_kontraktor"
    | "diproses"
    | "riwayat"
  >("validasi_spek");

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
      const userRes = await fetch("/api/auth/me?role=SB_SPECIALIST");
      if (userRes.ok) {
        const userData = await userRes.json();
        if (userData.success && userData.user) {
          setUser(userData.user);
        }
      }

      // 2. Fetch Tickets from API
      const res = await fetch("/api/pengajuan?role=SB_SPECIALIST");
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

  // Filter Helper Sederhana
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

  // 1. Tab Validasi Spesifikasi (Status DIAJUKAN, PERLU_REVISI)
  const itemsValidasiSpekRaw = useMemo(() => {
    return items.filter(
      (item) => item.status === "DIAJUKAN" || item.status === "PERLU_REVISI"
    );
  }, [items]);
  const itemsValidasiSpek = useMemo(
    () => applyFilters(itemsValidasiSpekRaw),
    [itemsValidasiSpekRaw, search, kategoriFilter, cabangFilter]
  );

  // 2. Tab Persetujuan Harga Survei (Status PENDING_SB_SPECIALIST)
  const itemsApprovalHargaRaw = useMemo(() => {
    return items.filter((item) => item.status === "PENDING_SB_SPECIALIST");
  }, [items]);
  const itemsApprovalHarga = useMemo(
    () => applyFilters(itemsApprovalHargaRaw),
    [itemsApprovalHargaRaw, search, kategoriFilter, cabangFilter]
  );

  // 3. Tab Banding Kontraktor (Status USULAN_KONTRAKTOR)
  const itemsBandingKontraktorRaw = useMemo(() => {
    return items.filter((item) => item.status === "USULAN_KONTRAKTOR");
  }, [items]);
  const itemsBandingKontraktor = useMemo(
    () => applyFilters(itemsBandingKontraktorRaw),
    [itemsBandingKontraktorRaw, search, kategoriFilter, cabangFilter]
  );

  // 4. Tab Sedang Diproses di Role Lain
  const itemsDiprosesRaw = useMemo(() => {
    return items.filter(
      (item) =>
        item.status === "SIAP_SURVEI" ||
        item.status === "RETURNED_TO_BC" ||
        item.status === "PENDING_BM_MGR" ||
        item.status === "PENDING_REGIONAL_MGR" ||
        item.status === "PENDING_KONTRAKTOR"
    );
  }, [items]);
  const itemsDiproses = useMemo(
    () => applyFilters(itemsDiprosesRaw),
    [itemsDiprosesRaw, search, kategoriFilter, cabangFilter]
  );

  // 5. Tab Riwayat Final
  const itemsRiwayatRaw = useMemo(() => {
    return items.filter(
      (item) =>
        item.status === "RELEASED" ||
        item.status === "DITOLAK" ||
        item.status === "DITOLAK_KONTRAKTOR"
    );
  }, [items]);
  const itemsRiwayat = useMemo(
    () => applyFilters(itemsRiwayatRaw),
    [itemsRiwayatRaw, search, kategoriFilter, cabangFilter]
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
              count: itemsValidasiSpekRaw.length,
              icon: <ClipboardCheck className="w-4 h-4" />,
              tone: "blue",
            },
            {
              key: "approval_harga",
              label: "Persetujuan Harga Survei",
              count: itemsApprovalHargaRaw.length,
              icon: <Calculator className="w-4 h-4" />,
              tone: "amber",
            },
            {
              key: "usulan_kontraktor",
              label: "Banding Kontraktor",
              count: itemsBandingKontraktorRaw.length,
              icon: <Vote className="w-4 h-4" />,
              tone: "purple",
              alertBadge: true,
            },
            {
              key: "diproses",
              label: "Diproses",
              count: itemsDiprosesRaw.length,
              icon: <Clock className="w-4 h-4" />,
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
            setActiveTab(
              key as
                | "validasi_spek"
                | "approval_harga"
                | "usulan_kontraktor"
                | "diproses"
                | "riwayat"
            )
          }
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari kode tiket, nama item, merk, atau cabang..."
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
        {activeTab === "validasi_spek" && (
          <PengajuanHargaTable
            items={itemsValidasiSpek}
            loading={isLoading}
            title="Daftar Pengajuan Spesifikasi Baru dari Cabang"
            showTanggal={true}
            showCabang={true}
            showStatus={true}
            showHarga={false}
            showCatatanReview={true}
            emptyTitle="Tidak Ada Pengajuan Spesifikasi Baru"
            emptyDescription="Saat ini tidak ada permohonan spesifikasi material yang menunggu validasi S&B Specialist."
            onResetFilter={handleResetFilters}
            getDetailHref={(item) => `/sb-specialist/${item.id}`}
          />
        )}

        {activeTab === "approval_harga" && (
          <PengajuanHargaTable
            items={itemsApprovalHarga}
            loading={isLoading}
            title="Daftar Evaluasi Harga Satuan Pasca-Survei Pasar Cabang"
            showTanggal={true}
            showCabang={true}
            showStatus={true}
            showHarga={true}
            showCatatanReview={false}
            emptyTitle="Tidak Ada Antrean Review Harga"
            emptyDescription="Belum ada tiket survei yang selesai diinput oleh Building Coordinator dan diverifikasi BM."
            onResetFilter={handleResetFilters}
            getDetailHref={(item) => `/sb-specialist/${item.id}`}
          />
        )}

        {activeTab === "usulan_kontraktor" && (
          <PengajuanHargaTable
            items={itemsBandingKontraktor}
            loading={isLoading}
            title="Daftar Usulan Banding dari Rekanan Kontraktor"
            showTanggal={true}
            showCabang={true}
            showStatus={true}
            showHarga={true}
            showCatatanReview={true}
            emptyTitle="Tidak Ada Banding Rekanan"
            emptyDescription="Tidak ada usulan keberatan atau banding harga yang masuk dari rekanan kontraktor cabang."
            onResetFilter={handleResetFilters}
            getDetailHref={(item) => `/sb-specialist/${item.id}`}
          />
        )}

        {activeTab === "diproses" && (
          <PengajuanHargaTable
            items={itemsDiproses}
            loading={isLoading}
            title="Daftar Pengajuan Sedang Diproses"
            showTanggal={true}
            showCabang={true}
            showStatus={true}
            showHarga={true}
            showCatatanReview={true}
            emptyTitle="Tidak Ada Pengajuan Diproses"
            emptyDescription="Belum ada pengajuan yang sedang berjalan di tahap survei, approval, atau kuorum."
            onResetFilter={handleResetFilters}
            getDetailHref={(item) => `/sb-specialist/${item.id}`}
          />
        )}

        {activeTab === "riwayat" && (
          <PengajuanHargaTable
            items={itemsRiwayat}
            loading={isLoading}
            title="Riwayat Pengajuan Selesai"
            showTanggal={true}
            showCabang={true}
            showStatus={true}
            showHarga={true}
            showCatatanReview={true}
            emptyTitle="Belum Ada Riwayat"
            emptyDescription="Belum ada pengajuan yang selesai atau ditolak."
            onResetFilter={handleResetFilters}
            getDetailHref={(item) => `/sb-specialist/${item.id}`}
          />
        )}
      </div>
    </AppLayoutShell>
  );
}
