"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Loader2,
  Package,
  Save,
  Send,
  X,
} from "lucide-react";
import Swal from "sweetalert2";
import { RincianSurvei3TokoCard } from "@/components/global/RincianSurvei3TokoCard";
import { hitungAhsp } from "@/lib/kalkulasi-ahsp";
import {
  MAX_TOKO_SURVEI,
  MIN_TOKO_SURVEI,
  buatTokoKosong,
  hitungRataRataTokoSurvei,
  isKomponenHargaEditableWilayah,
  makeThreeStores,
  type StoreSurveiWilayahInput,
} from "@/lib/wilayah-ahsp";
import { cn, formatRupiah } from "@/lib/utils";
import type {
  KomponenTemplateSurveiTahunan,
  SlotSurveiUlangItem,
  TemplateSurveiTahunanData,
} from "@/lib/services/survei-tahunan-service";

export interface ModalSurveiTahunanProps {
  slot: SlotSurveiUlangItem | null;
  onClose: () => void;
  onSaved: () => void;
}

export function ModalSurveiTahunan({
  slot,
  onClose,
  onSaved,
}: ModalSurveiTahunanProps) {
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState<"draft" | "submit" | null>(null);
  const [error, setError] = useState("");
  const [template, setTemplate] = useState<TemplateSurveiTahunanData | null>(null);
  const [storeById, setStoreById] = useState<Record<string, StoreSurveiWilayahInput[]>>({});
  const [openIds, setOpenIds] = useState<string[]>([]);
  const [catatan, setCatatan] = useState("");

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!slot) {
      setTemplate(null);
      setStoreById({});
      setOpenIds([]);
      setCatatan("");
      setError("");
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError("");

    const q = new URLSearchParams({
      cakupanHarga: slot.cakupanHarga,
      masterHargaCabangId: slot.masterHargaCabangId,
      ...(slot.masterHargaWilayahId ? { masterHargaWilayahId: slot.masterHargaWilayahId } : {}),
    });

    fetch(`/api/bm-manager/survei-ulang-tahunan?${q.toString()}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok || !json?.success) {
          throw new Error(json?.message || "Gagal memuat template survei tahunan.");
        }
        return json.data as TemplateSurveiTahunanData;
      })
      .then((data) => {
        if (cancelled) return;
        setTemplate(data);
        setCatatan(data.catatanDraft || "");
        const map: Record<string, StoreSurveiWilayahInput[]> = {};
        const editableIds: string[] = [];
        for (const k of data.komponen) {
          if (isKomponenHargaEditableWilayah(k.kategori)) {
            map[k.id] = makeThreeStores(k.surveiTokoAwal);
            editableIds.push(k.id);
          }
        }
        setStoreById(map);
        setOpenIds(editableIds.slice(0, 1));
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Gagal memuat data survei.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slot]);

  const komponenUpah = useMemo(
    () => (template?.komponen ?? []).filter((k) => !isKomponenHargaEditableWilayah(k.kategori)),
    [template]
  );

  const komponenMaterial = useMemo(
    () => (template?.komponen ?? []).filter((k) => isKomponenHargaEditableWilayah(k.kategori)),
    [template]
  );

  const kalkulasi = useMemo(() => {
    if (!template) return { hpp: 0, hargaFinal: 0, lengkap: 0, totalMaterial: 0 };
    const margin = template.marginTotalPersen || 15;
    let lengkap = 0;

    const rows = template.komponen.map((k) => {
      const isEdit = isKomponenHargaEditableWilayah(k.kategori);
      if (!isEdit) {
        return {
          kategori: k.kategori,
          koefisien: k.nilaiKoefisien,
          hargaAcuan: k.hargaAcuanSatuan,
        };
      }
      const stores = storeById[k.id] ?? [];
      const { validCount, rataRata } = hitungRataRataTokoSurvei(stores);
      if (validCount >= MIN_TOKO_SURVEI) lengkap++;
      return {
        kategori: k.kategori,
        koefisien: k.nilaiKoefisien,
        hargaAcuan: rataRata,
      };
    });

    const res = hitungAhsp(rows, { upah: margin, material: margin, bongkaran: margin });
    return {
      hpp: res.hpp,
      hargaFinal: res.hargaFinal,
      lengkap,
      totalMaterial: komponenMaterial.length,
    };
  }, [template, storeById, komponenMaterial.length]);

  const semuaLengkap =
    kalkulasi.totalMaterial === 0 || kalkulasi.lengkap === kalkulasi.totalMaterial;

  const toggleOpen = (id: string) => {
    setOpenIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleChangeToko = (kompId: string, index: number, updated: StoreSurveiWilayahInput) => {
    setStoreById((prev) => {
      const list = [...(prev[kompId] ?? makeThreeStores())];
      list[index] = updated;
      return { ...prev, [kompId]: list };
    });
  };

  const handleAddStore = (kompId: string) => {
    setStoreById((prev) => {
      const list = [...(prev[kompId] ?? makeThreeStores())];
      if (list.length >= MAX_TOKO_SURVEI) return prev;
      list.push(buatTokoKosong(list.length + 1));
      return { ...prev, [kompId]: list };
    });
  };

  const handleRemoveStore = (kompId: string, index: number) => {
    setStoreById((prev) => {
      const list = (prev[kompId] ?? []).filter((_, i) => i !== index);
      return {
        ...prev,
        [kompId]: list.map((s, idx) => ({ ...s, noToko: idx + 1 })),
      };
    });
  };

  const handleSubmit = async (ajukanLangsung: boolean) => {
    if (!template || !slot || saving) return;

    if (ajukanLangsung && !semuaLengkap) {
      await Swal.fire({
        icon: "warning",
        title: "Survei Belum Lengkap",
        text: `Lengkapi minimal ${MIN_TOKO_SURVEI} toko valid pada seluruh komponen material/alat sebelum mengajukan.`,
        confirmButtonColor: "#005BAC",
      });
      return;
    }

    if (ajukanLangsung) {
      const confirm = await Swal.fire({
        title: "Ajukan ke S&B Specialist?",
        text: `Tiket survei tahunan "${template.item.namaItem}" akan langsung dikirim ke Approval S&B Controlling Specialist.`,
        icon: "question",
        showCancelButton: true,
        confirmButtonText: "Ya, Ajukan",
        cancelButtonText: "Batal",
        confirmButtonColor: "#005BAC",
        cancelButtonColor: "#64748B",
      });
      if (!confirm.isConfirmed) return;
    }

    setSaving(ajukanLangsung ? "submit" : "draft");
    try {
      const komponenInput = komponenMaterial.map((k: KomponenTemplateSurveiTahunan) => ({
        rincianId: k.id,
        masterKoefisienId: k.masterKoefisienId,
        surveyToko: storeById[k.id] ?? [],
      }));

      const res = await fetch("/api/bm-manager/survei-ulang-tahunan", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cakupanHarga: slot.cakupanHarga,
          masterHargaCabangId: slot.masterHargaCabangId,
          masterHargaWilayahId: slot.masterHargaWilayahId,
          komponenInput,
          catatan: catatan.trim() || undefined,
          ajukanLangsung,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || "Gagal menyimpan survei tahunan.");
      }

      await Swal.fire({
        icon: "success",
        title: ajukanLangsung ? "Berhasil Diajukan" : "Draft Tersimpan",
        text: json.message,
        confirmButtonColor: "#005BAC",
      });
      onSaved();
      onClose();
    } catch (err) {
      await Swal.fire({
        icon: "error",
        title: "Gagal Menyimpan",
        text: err instanceof Error ? err.message : "Terjadi kesalahan sistem.",
        confirmButtonColor: "#ED1C24",
      });
    } finally {
      setSaving(null);
    }
  };

  if (!mounted || !slot) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="judul-modal-survei-tahunan"
      className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4"
      style={{ zIndex: 1050 }}
      onKeyDown={(e) => e.key === "Escape" && !saving && onClose()}
    >
      <div className="bg-white rounded-2xl border-2 border-slate-300 shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header Solid */}
        <div className="px-5 py-4 bg-white border-b-2 border-slate-200 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="judul-modal-survei-tahunan"
                className="text-sm font-black text-slate-900"
              >
                Survei Ulang Tahunan — {slot.namaItem}
              </h2>
              <span className="px-2 py-0.5 rounded bg-[#005BAC] text-white text-[10px] font-bold">
                {slot.kodeMaster}
              </span>
              {slot.namaWilayah && (
                <span className="px-2 py-0.5 rounded bg-[#EA580C] text-white text-[10px] font-bold">
                  {slot.namaWilayah}
                </span>
              )}
              {template?.draftNomorTiket && (
                <span className="px-2 py-0.5 rounded bg-amber-600 text-white text-[10px] font-bold">
                  DRAFT
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-600 mt-1">
              {slot.kategori} · {slot.namaDivisi} · Satuan {slot.satuan}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(saving)}
            aria-label="Tutup modal"
            className="p-1.5 rounded-lg border-2 border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-600 text-xs font-semibold">
              <Loader2 className="w-6 h-6 animate-spin text-[#005BAC]" />
              <span>Memuat komponen AHSP...</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl border-2 border-[#ED1C24] bg-white text-[#990F14] text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : template ? (
            <>
              {/* Ringkasan Harga */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border-2 border-slate-300 bg-white p-3">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    Harga Aktif Saat Ini
                  </span>
                  <span className="text-base font-black font-mono text-slate-900">
                    {formatRupiah(template.hargaAktif)}
                  </span>
                  <span className="text-[11px] text-slate-500 ml-1">/ {template.item.satuan}</span>
                </div>
                <div className="rounded-xl border-2 border-[#005BAC] bg-white p-3">
                  <span className="text-[10px] font-bold uppercase text-[#005BAC] block">
                    Estimasi Baru (+Margin {template.marginTotalPersen}%)
                  </span>
                  <span className="text-base font-black font-mono text-[#005BAC]">
                    {formatRupiah(kalkulasi.hargaFinal)}
                  </span>
                  <span className="text-[11px] text-slate-500 ml-1">/ {template.item.satuan}</span>
                </div>
                <div className="rounded-xl border-2 border-emerald-600 bg-white p-3">
                  <span className="text-[10px] font-bold uppercase text-emerald-700 block">
                    Kelengkapan Survei
                  </span>
                  <span className="text-base font-black font-mono text-emerald-700">
                    {kalkulasi.lengkap} / {kalkulasi.totalMaterial}
                  </span>
                  <span className="text-[11px] text-slate-600 ml-1">komponen material</span>
                </div>
              </div>

              {/* Komponen Upah (Read-Only) */}
              {komponenUpah.length > 0 && (
                <div className="rounded-xl border-2 border-slate-300 bg-white overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-100 border-b-2 border-slate-200 text-[11px] font-black uppercase text-slate-700">
                    Komponen Tenaga Kerja ({komponenUpah.length})
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <tbody className="divide-y divide-slate-200">
                        {komponenUpah.map((u) => (
                          <tr key={u.id}>
                            <td className="py-2 px-4 font-semibold text-slate-900">
                              {u.namaKomponen}
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-slate-600 whitespace-nowrap">
                              {u.nilaiKoefisien} {u.satuan}
                            </td>
                            <td className="py-2 px-4 text-right font-mono font-bold text-slate-800 whitespace-nowrap">
                              {formatRupiah(u.hargaAcuanSatuan)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Komponen Material / Alat (Editable 3-10 Toko) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h3 className="text-xs font-black uppercase text-slate-800 flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-[#005BAC]" />
                    <span>Survei Komponen Material &amp; Alat (Min. 3 Toko)</span>
                  </h3>
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setOpenIds(komponenMaterial.map((k) => k.id))}
                      className="font-bold text-[#005BAC] hover:underline cursor-pointer"
                    >
                      Buka Semua
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() => setOpenIds([])}
                      className="font-semibold text-slate-600 hover:underline cursor-pointer"
                    >
                      Tutup Semua
                    </button>
                  </div>
                </div>

                {komponenMaterial.length === 0 ? (
                  <div className="p-4 rounded-xl border-2 border-slate-300 bg-white text-xs text-slate-600 font-medium">
                    Item ini tidak memiliki komponen material/alat. Dapat langsung diajukan ke S&amp;B Specialist.
                  </div>
                ) : (
                  komponenMaterial.map((k, idx) => {
                    const stores = storeById[k.id] ?? makeThreeStores();
                    const { validCount, rataRata } = hitungRataRataTokoSurvei(stores);
                    const isComplete = validCount >= MIN_TOKO_SURVEI;
                    const isOpen = openIds.includes(k.id);

                    return (
                      <div
                        key={k.id}
                        className="rounded-xl border-2 border-slate-300 bg-white overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => toggleOpen(k.id)}
                          className="w-full px-4 py-3 bg-white hover:bg-slate-50 flex items-center justify-between gap-3 text-left border-b border-slate-200 cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-6 h-6 rounded-lg bg-[#005BAC] text-white text-xs font-black flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-bold text-slate-900">
                                  {k.namaKomponen}
                                </span>
                                <span
                                  className={cn(
                                    "inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold text-white",
                                    isComplete ? "bg-emerald-600" : "bg-amber-600"
                                  )}
                                >
                                  {isComplete && <CheckCircle2 className="w-3 h-3" />}
                                  <span>
                                    {validCount}/{stores.length} Toko
                                  </span>
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                                Koef: {k.nilaiKoefisien} {k.satuan}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <div className="text-right">
                              <span className="text-[10px] text-slate-500 block">Rata-Rata</span>
                              <span className="text-xs font-black font-mono text-[#005BAC]">
                                {rataRata > 0 ? formatRupiah(rataRata) : "-"}
                              </span>
                            </div>
                            <ChevronDown
                              className={cn(
                                "w-4 h-4 text-slate-500 transition-transform",
                                isOpen && "rotate-180"
                              )}
                            />
                          </div>
                        </button>

                        {isOpen && (
                          <div className="p-4 bg-slate-50">
                            <RincianSurvei3TokoCard
                              mode="edit"
                              readonly={false}
                              hideHeader
                              surveyToko={stores}
                              satuan={k.satuan}
                              materialName={k.namaKomponen}
                              masterTokoList={template.masterTokoList}
                              maxStores={MAX_TOKO_SURVEI}
                              onChangeToko={(sIdx, updated) =>
                                handleChangeToko(k.id, sIdx, updated)
                              }
                              onAddStore={() => handleAddStore(k.id)}
                              onRemoveStore={(sIdx) => handleRemoveStore(k.id, sIdx)}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Catatan */}
              <div className="rounded-xl border-2 border-slate-300 bg-white p-4">
                <label
                  htmlFor="catatan-survei-tahunan"
                  className="block text-xs font-bold text-slate-800 mb-1.5"
                >
                  Catatan untuk S&amp;B Specialist (Opsional)
                </label>
                <textarea
                  id="catatan-survei-tahunan"
                  rows={2}
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  maxLength={500}
                  placeholder="Catatan hasil survei tahunan..."
                  className="w-full px-3 py-2 rounded-lg border-2 border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#005BAC]"
                />
              </div>
            </>
          ) : null}
        </div>

        {/* Footer Solid */}
        <div className="px-5 py-3.5 bg-white border-t-2 border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(saving)}
            className="px-4 py-2 rounded-xl border-2 border-slate-300 bg-white text-slate-700 hover:bg-slate-100 text-xs font-bold cursor-pointer"
          >
            Batal
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleSubmit(false)}
              disabled={loading || Boolean(saving) || !template}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border-2 border-[#005BAC] bg-white text-[#005BAC] hover:bg-[#005BAC] hover:text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {saving === "draft" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>Simpan Draft</span>
            </button>
            <button
              type="button"
              onClick={() => handleSubmit(true)}
              disabled={loading || Boolean(saving) || !template || !semuaLengkap}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#005BAC] hover:bg-[#004585] text-white text-xs font-bold cursor-pointer disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed"
            >
              {saving === "submit" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>Ajukan ke S&amp;B</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
