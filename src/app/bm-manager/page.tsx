"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Layers,
  ShieldCheck,
  RotateCcw,
  Plus,
  ChevronDown,
} from "lucide-react";
import Swal from "sweetalert2";
import { AppLayoutShell } from "@/components/global/AppLayoutShell";
import {
  WorkspacePageHeader,
  WorkspaceToolbar,
} from "@/components/global/WorkspaceToolbar";
import { PengajuanHargaTable } from "@/components/global/table/PengajuanHargaTable";
import {
  TambahPengajuanModal,
  BulkPengajuanPayloadItem,
  type ActivationTemplatePayload,
} from "@/components/bm-manager/TambahPengajuanModal";
import { ReviewUlangSpesifikasiModal } from "@/components/bm-manager/ReviewUlangSpesifikasiModal";
import { ModalCatatanReview } from "@/components/bm-manager/ModalCatatanReview";
import {
  PengajuanHargaItem,
  PengajuanHargaFilterState,
  getKodeData,
} from "@/types/pengajuan";
import {
  getStoredPengajuan,
  saveStoredPengajuan,
} from "@/lib/pengajuanStorage";
import { submitBulkPengajuanApi } from "@/lib/client/submit-pengajuan";
import type { UserSessionProfile } from "@/types";

export default function BMManagerPage() {
  // Tab State: 'materials' (Pengajuan Spesifikasi) vs 'approvals' (Persetujuan Harga Layer 1)
  const [activeTab, setActiveTab] = useState<"materials" | "approvals">("materials");

  // Master Data State
  const [items, setItems] = useState<PengajuanHargaItem[]>([]);
  const [isTambahModalOpen, setIsTambahModalOpen] = useState(false);
  const [isReviewUlangModalOpen, setIsReviewUlangModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PengajuanHargaItem | null>(null);
  const [activationTemplate, setActivationTemplate] = useState<ActivationTemplatePayload | null>(null);
  const [viewingCatatanItem, setViewingCatatanItem] = useState<PengajuanHargaItem | null>(null);
  const [isCatatanModalOpen, setIsCatatanModalOpen] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  // Cabang & Profil Sesi Terkunci Sesuai Akun B&M Manager
  const [userCabang, setUserCabang] = useState<string>("Cikokol");
  const [sessionUser, setSessionUser] = useState<UserSessionProfile | null>(null);

  // Filter & Search State (Tanpa Filter Cabang)
  const [filters, setFilters] = useState<PengajuanHargaFilterState>({
    search: "",
    kategori: "all",
    merk: "all",
    implementasi: "all",
  });

  // Loading state & Server-side Pagination
  const [isLoading, setIsLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [categories, setCategories] = useState<string[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(filters.search.trim()), 250);
    return () => clearTimeout(timer);
  }, [filters.search]);

  // Helper normalisasi nama cabang agar "Cabang Cikokol" dan "Cikokol" selalu saling cocok
  const normalizeCabang = (val?: string | null) => {
    if (!val) return "";
    return val
      .toLowerCase()
      .replace(/^(cabang\s*)+/i, "")
      .replace(/\s+/g, " ")
      .trim();
  };

  const isBranchMatch = (item: PengajuanHargaItem, userBranch: string) => {
    const cleanUser = normalizeCabang(userBranch);
    if (!cleanUser) return true;

    const cleanItemCabang = normalizeCabang(item.cabang);
    const cleanItemNamaCabang = normalizeCabang(item.namaCabang);

    if (cleanItemCabang && cleanItemCabang === cleanUser) return true;
    if (cleanItemNamaCabang && cleanItemNamaCabang === cleanUser) return true;

    // Jika item tidak mencantumkan nama cabang sama sekali, tetap izinkan tampil
    if (!cleanItemCabang && !cleanItemNamaCabang) return true;

    return false;
  };

  // Ambil profil sesi untuk mengetahui cabang operasional & info akun B&M Manager
  useEffect(() => {
    async function fetchUserSession() {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        const json = await res.json();
        if (json.success && json.user) {
          setSessionUser(json.user as UserSessionProfile);
          if (json.user.namaCabang) {
            const cleanName = json.user.namaCabang.replace(/^(cabang\s*)+/i, "").trim();
            setUserCabang(cleanName || json.user.namaCabang);
          }
        }
      } catch (err) {
        console.warn("Gagal mengambil sesi user B&M Manager:", err);
      }
    }
    fetchUserSession();
  }, []);

  // Load Data dari Route Handler /api/pengajuan (server-side pagination)
  const fetchItems = useCallback(async () => {
    setIsLoading(true);
    try {
      const qs = new URLSearchParams();
      qs.set("page", String(page));
      qs.set("limit", String(limit));
      if (activeTab === "approvals") {
        qs.set("status", "PENDING_BM_MGR");
      }
      if (filters.kategori !== "all") qs.set("kategori", filters.kategori);
      if (filters.merk && filters.merk !== "all") qs.set("merk", filters.merk);
      if (debouncedSearch) qs.set("q", debouncedSearch);
      if (categories.length === 0 || brands.length === 0) {
        qs.set("includeFilters", "1");
      }

      const res = await fetch(`/api/pengajuan?${qs.toString()}`, {
        cache: "no-store",
      });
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
            setCategories(json.filterOptions.kategori);
          }
          if (Array.isArray(json.filterOptions.merk)) {
            setBrands(json.filterOptions.merk);
          }
        }
        saveStoredPengajuan(json.data);
        setIsLoading(false);
        return;
      }
    } catch (err) {
      console.warn("API route handler fetch warning, menggunakan penyimpanan lokal:", err);
    }

    const stored = getStoredPengajuan().filter((i) => i.status !== "DRAFT");
    setItems(stored);
    setTotal(stored.length);
    setTotalPages(Math.max(1, Math.ceil(stored.length / limit)));
    setIsLoading(false);
  }, [
    activeTab,
    page,
    limit,
    filters.kategori,
    filters.merk,
    debouncedSearch,
    categories.length,
    brands.length,
  ]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  // Tangkap query ?aktivasiMasterItemId=... dari halaman Katalog Harga BNM
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const aktivasiMasterItemId = params.get("aktivasiMasterItemId")?.trim();
    const targetDivisiId = params.get("targetDivisiId")?.trim() || undefined;
    if (!aktivasiMasterItemId) return;

    fetch(
      `/api/bm-manager/aktivasi-template?masterItemId=${encodeURIComponent(aktivasiMasterItemId)}`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!json?.success || !json.data) return;
        setEditingItem(null);
        setActivationTemplate({
          ...json.data,
          targetDivisiId,
        });
        setIsTambahModalOpen(true);
        // Bersihkan query URL setelah modal aktivasi terbuka
        window.history.replaceState({}, "", "/bm-manager");
      })
      .catch((err) => {
        console.warn("Gagal memuat template aktivasi item:", err);
      });
  }, []);

  const totalMaterialsCount = useMemo(() => {
    const vals = Object.entries(statusCounts)
      .filter(([status]) => status !== "DRAFT")
      .map(([, cnt]) => cnt);
    if (vals.length === 0) return total;
    return vals.reduce((acc, n) => acc + n, 0);
  }, [statusCounts, total]);

  const totalApprovalsCount = statusCounts.PENDING_BM_MGR || 0;

  // Filtered Items untuk Tab "Pengajuan Spesifikasi" (Ketat hanya cabang B&M Manager)
  const filteredMaterials = useMemo(() => {
    return items.filter((item) => {
      if (item.status === "DRAFT") {
        return false;
      }
      if (!isBranchMatch(item, userCabang)) {
        return false;
      }
      if (filters.implementasi && filters.implementasi !== "all") {
        const impStr = Array.isArray(item.implementasi)
          ? item.implementasi.join(", ")
          : item.implementasi || "";
        if (!impStr.toLowerCase().includes(filters.implementasi.toLowerCase())) {
          return false;
        }
      }
      return true;
    });
  }, [items, filters.implementasi, userCabang]);

  const filteredPendingApprovals = useMemo(() => {
    return items.filter((i) => {
      if (i.status !== "PENDING_BM_MGR") return false;
      return isBranchMatch(i, userCabang);
    });
  }, [items, userCabang]);

  // Handlers
  const handleOpenCatatanModal = (item: PengajuanHargaItem) => {
    setViewingCatatanItem(item);
    setIsCatatanModalOpen(true);
  };

  const handleAddItem = async (newItem: PengajuanHargaItem) => {
    const itemsToCheck = editingItem
      ? items.filter((i) => i.id !== editingItem.id && i.id !== newItem.id)
      : items.filter((i) => i.id !== newItem.id);

    const check = getKodeData({
      kategori: newItem.kategori,
      item: newItem.item || newItem.namaItem,
      implementasi: newItem.implementasi,
      lokasi: newItem.lokasi || "",
      ukuran: newItem.ukuran,
      merk: newItem.merk,
      warna: newItem.warna,
      tipe: newItem.tipe,
      permukaan: newItem.permukaan,
      tebal: newItem.tebal,
      toleransi: newItem.toleransi,
      existingItems: itemsToCheck,
    });

    if (check.isDuplicate && !editingItem) {
      Swal.fire({
        icon: "warning",
        title: "Perhatian",
        text: "Data spesifikasi material sudah terdaftar.",
        confirmButtonColor: "#ED1C24",
      });
      return;
    }

    const actualCabang = userCabang || "Cikokol";

    if (editingItem || items.some((i) => i.id === newItem.id)) {
      // Mode Edit / Resubmit via PATCH Route Handler
      try {
        const patchRes = await fetch(`/api/pengajuan/${newItem.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kelompokKode: newItem.kelompokKode,
            item: newItem.item || newItem.namaItem,
            namaItem: newItem.namaItem || newItem.item,
            kategori: newItem.kategori,
            jenisCor: newItem.jenisCor,
            merk: newItem.merk,
            ukuran: newItem.ukuran,
            tipe: newItem.tipe,
            warna: newItem.warna,
            permukaan: newItem.permukaan,
            tebal: newItem.tebal,
            toleransi: newItem.toleransi,
            lokasi: newItem.lokasi,
            satuan: newItem.satuan,
            jenisPengajuan: newItem.satuan === "ls" ? "Hanya Jasa" : "Material",
            komponenMaterial: (newItem.koefisienItems || []).map((k) => ({
              masterKoefisienId: k.masterKoefisienId,
              kategori: k.kategori,
              namaKomponen: k.namaKomponen,
              satuan: k.satuan,
            })),
            cakupanHarga: newItem.cakupanHarga || "INDUK_CABANG",
            alasanPengajuan: newItem.alasanPengajuan,
          }),
        });
        const patchJson = await patchRes.json();
        if (patchRes.ok && patchJson.success) {
          await fetchItems();
          setEditingItem(null);
          Swal.fire({
            icon: "success",
            title: "Berhasil",
            text: "Pengajuan berhasil diajukan ulang ke server.",
            confirmButtonColor: "#ED1C24",
          });
          return;
        }
      } catch (err) {
        console.warn("PATCH API error, fallback ke penyimpanan lokal:", err);
      }

      // Fallback lokal
      const updated = items.map((i) => (i.id === newItem.id ? newItem : i));
      setItems(updated);
      saveStoredPengajuan(updated);
      setEditingItem(null);
      Swal.fire({
        icon: "success",
        title: "Berhasil",
        text: "Pengajuan berhasil diajukan ulang.",
        confirmButtonColor: "#ED1C24",
      });
      return;
    }

    // New item via POST Route Handler
    try {
      const postRes = await fetch("/api/pengajuan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "new",
          kelompokKode: newItem.kelompokKode,
          kodeItem: newItem.kodeItem,
          kodeMaster: newItem.kodeMaster,
          item: newItem.item || newItem.namaItem,
          namaItem: newItem.namaItem || newItem.item,
          kategori: newItem.kategori,
          jenisCor: newItem.jenisCor,
          merk: newItem.merk,
          ukuran: newItem.ukuran,
          tipe: newItem.tipe,
          warna: newItem.warna,
          permukaan: newItem.permukaan,
          tebal: newItem.tebal,
          toleransi: newItem.toleransi,
          lokasi: newItem.lokasi,
          satuan: newItem.satuan,
          jenisPengajuan: newItem.satuan === "ls" ? "Hanya Jasa" : "Material",
          komponenMaterial: (newItem.koefisienItems || []).map((k) => ({
            masterKoefisienId: k.masterKoefisienId,
            kategori: k.kategori,
            namaKomponen: k.namaKomponen,
            satuan: k.satuan,
          })),
          cabang: actualCabang,
          cakupanHarga: newItem.cakupanHarga || "INDUK_CABANG",
          alasanPengajuan: newItem.alasanPengajuan,
        }),
      });

      const postJson = await postRes.json();
      if (postRes.ok && postJson.success) {
        await fetchItems();
        Swal.fire({
          icon: "success",
          title: "Material Diajukan",
          text:
            postJson.message ||
            "Material baru berhasil diajukan ke antrean verifikasi S&B Controller.",
          confirmButtonColor: "#ED1C24",
        });
        return;
      }
    } catch (err) {
      console.warn("POST API error, fallback ke penyimpanan lokal:", err);
    }

    // Fallback lokal
    const itemWithStatus: PengajuanHargaItem = {
      ...newItem,
      cabang: actualCabang,
      namaCabang: actualCabang,
      kode: newItem.kode || check.kodeItem,
      kodeMaster: newItem.kodeMaster || check.kodeMaster,
      status: "DIAJUKAN",
      tanggalPengajuan:
        newItem.tanggalPengajuan || new Date().toISOString().slice(0, 10),
    };

    const updated = [itemWithStatus, ...items];
    setItems(updated);
    saveStoredPengajuan(updated);

    Swal.fire({
      icon: "success",
      title: "Material Diajukan",
      text: "Material baru berhasil diajukan ke antrean verifikasi S&B Controller.",
      confirmButtonColor: "#ED1C24",
    });
  };

  const handleBulkAddItems = async (bulkItems: BulkPengajuanPayloadItem[]) => {
    await submitBulkPengajuanApi({
      bulkItems,
      defaultCabang: userCabang || "Cikokol",
      onCreated: fetchItems,
    });
  };

  const handleResetFilters = () => {
    setFilters({
      search: "",
      kategori: "all",
      merk: "all",
      implementasi: "all",
    });
    setDebouncedSearch("");
    setPage(1);
  };

  return (
    <AppLayoutShell
      user={sessionUser}
      breadcrumbs={[
        { label: "Dashboard", href: "/" },
        { label: "B&M Manager" },
      ]}
    >
      <div className="space-y-4">
        <WorkspacePageHeader
          title="Pengajuan Harga"
          subtitle="Kelola spesifikasi material dan persetujuan survei cabang."
          actions={
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsDropdownOpen((prev) => !prev)}
                className="h-9 px-3.5 rounded-lg text-xs font-bold text-white bg-[#ED1C24] hover:bg-red-700 flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Pengajuan</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {isDropdownOpen && (
                <div className="absolute right-0 top-11 w-64 bg-white border-2 border-slate-300 rounded-xl shadow-xl z-30 p-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingItem(null);
                      setIsTambahModalOpen(true);
                      setIsDropdownOpen(false);
                    }}
                    className="w-full text-left p-2 hover:bg-slate-100 rounded-lg flex items-center gap-2.5 cursor-pointer"
                  >
                    <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <Plus className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 text-xs">Pengajuan Baru</div>
                      <div className="text-[11px] text-slate-500 font-normal">Input spesifikasi material baru</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsReviewUlangModalOpen(true);
                      setIsDropdownOpen(false);
                    }}
                    className="w-full text-left p-2 hover:bg-slate-100 rounded-lg flex items-center gap-2.5 cursor-pointer"
                  >
                    <div className="w-7 h-7 rounded-lg bg-[#005BAC] text-white flex items-center justify-center shrink-0">
                      <RotateCcw className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 text-xs">Review Ulang Spesifikasi</div>
                      <div className="text-[11px] text-slate-500 font-normal">Dari katalog master harga resmi</div>
                    </div>
                  </button>
                </div>
              )}
            </div>
          }
        />

        <WorkspaceToolbar
          tabs={[
            {
              key: "materials",
              label: "Pengajuan Spesifikasi",
              count: totalMaterialsCount,
              icon: <Layers className="w-4 h-4" />,
              tone: "red",
            },
            {
              key: "approvals",
              label: "Persetujuan Harga",
              count: totalApprovalsCount,
              icon: <ShieldCheck className="w-4 h-4" />,
              tone: "amber",
              alertBadge: true,
            },
          ]}
          activeTab={activeTab}
          onTabChange={(key) => {
            setActiveTab(key as "materials" | "approvals");
            setPage(1);
          }}
          searchValue={filters.search}
          onSearchChange={(val) => {
            setFilters((prev) => ({ ...prev, search: val }));
            setPage(1);
          }}
          searchPlaceholder="Cari kode, material, merk, kategori..."
          hasActiveFilters={Boolean(
            filters.search ||
              filters.kategori !== "all" ||
              filters.merk !== "all" ||
              filters.implementasi !== "all"
          )}
          onResetFilters={handleResetFilters}
          filters={
            activeTab === "materials" ? (
              <>
                <select
                  value={filters.kategori}
                  onChange={(e) => {
                    setFilters((prev) => ({ ...prev, kategori: e.target.value }));
                    setPage(1);
                  }}
                  className="h-9 px-3 rounded-lg text-xs border-2 border-slate-300 bg-white text-slate-800 font-bold focus:border-[#005BAC] focus:outline-none cursor-pointer"
                >
                  <option value="all">Semua Kategori</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>

                <select
                  value={filters.merk}
                  onChange={(e) => {
                    setFilters((prev) => ({ ...prev, merk: e.target.value }));
                    setPage(1);
                  }}
                  className="h-9 px-3 rounded-lg text-xs border-2 border-slate-300 bg-white text-slate-800 font-bold focus:border-[#005BAC] focus:outline-none cursor-pointer"
                >
                  <option value="all">Semua Merk</option>
                  {brands.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>

                <select
                  value={filters.implementasi}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      implementasi: e.target.value,
                    }))
                  }
                  className="h-9 px-3 rounded-lg text-xs border-2 border-slate-300 bg-white text-slate-800 font-bold focus:border-[#005BAC] focus:outline-none cursor-pointer"
                >
                  <option value="all">Semua Posisi</option>
                  <option value="Lantai">Lantai</option>
                  <option value="Dinding">Dinding</option>
                  <option value="Lantai Gerai">Lantai Gerai</option>
                  <option value="Dinding Gerai">Dinding Gerai</option>
                </select>
              </>
            ) : undefined
          }
        />

        {/* TAB 1: Daftar Spesifikasi Material */}
        {activeTab === "materials" && (
          <PengajuanHargaTable
            items={filteredMaterials}
            loading={isLoading}
            showStatus={true}
            showHarga={false}
            title={`Daftar Spesifikasi Material - ${userCabang}`}
            getDetailHref={(item) => `/bm-manager/${item.id}`}
            onResetFilter={handleResetFilters}
            onViewCatatan={handleOpenCatatanModal}
            exportFilename={`Spesifikasi_Material_Cabang_${userCabang}`}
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
        )}

        {/* TAB 2: Review Approval Layer 1 Persetujuan Harga */}
        {activeTab === "approvals" && (
          <PengajuanHargaTable
            items={filteredPendingApprovals}
            loading={isLoading}
            showStatus={true}
            showHarga={true}
            title={`Daftar Persetujuan Harga - ${userCabang}`}
            onResetFilter={handleResetFilters}
            getDetailHref={(item) => `/bm-manager/${item.id}`}
            onViewCatatan={handleOpenCatatanModal}
            exportFilename={`Persetujuan_Harga_Cabang_${userCabang}`}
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
        )}
      </div>

      {/* Modal Tambah Spesifikasi Baru / Edit Resubmit / Aktivasi Divisi */}
      <TambahPengajuanModal
        isOpen={isTambahModalOpen}
        onClose={() => {
          setIsTambahModalOpen(false);
          setActivationTemplate(null);
        }}
        onSubmit={handleAddItem}
        onBulkSubmit={handleBulkAddItems}
        nextIndex={items.length + 1}
        existingItems={items}
        itemToEdit={editingItem}
        activationTemplate={activationTemplate}
        defaultCabang={userCabang}
      />

      {/* Modal Review Ulang Spesifikasi (Khusus Item Aktif dari Katalog Cabang) */}
      <ReviewUlangSpesifikasiModal
        isOpen={isReviewUlangModalOpen}
        onClose={() => setIsReviewUlangModalOpen(false)}
        onSubmitted={fetchItems}
        defaultCabang={userCabang}
      />

      {/* Modal Catatan S&B (Ringkas) */}
      <ModalCatatanReview
        isOpen={isCatatanModalOpen}
        onClose={() => setIsCatatanModalOpen(false)}
        item={viewingCatatanItem}
      />
    </AppLayoutShell>
  );
}
