"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  MapPin,
  Package,
  Save,
  Send,
  Store,
  Wrench,
} from "lucide-react";
import Swal from "sweetalert2";
import { DetailSpesifikasi } from "@/components/global/DetailSpesifikasi";
import { RingkasanBiayaMaterial } from "@/components/global/RingkasanBiayaMaterial";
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
import { cn, formatNamaDivisiRingkas, formatRupiah, formatTanggal } from "@/lib/utils";
import type { PengajuanHargaItem } from "@/types";
import type {
  KomponenTemplateSurveiTahunan,
  TemplateSurveiTahunanData,
} from "@/lib/services/survei-tahunan-service";

export function DetailSurveiTahunanClient({
  template,
}: {
  template: TemplateSurveiTahunanData;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState<"draft" | "submit" | null>(null);
  const [catatan, setCatatan] = useState(template.catatanDraft || "");
  const [storeById, setStoreById] = useState<Record<string, StoreSurveiWilayahInput[]>>(() => {
    const map: Record<string, StoreSurveiWilayahInput[]> = {};
    for (const k of template.komponen) {
      if (isKomponenHargaEditableWilayah(k.kategori)) {
        map[k.id] = makeThreeStores(k.surveiTokoAwal);
      }
    }
    return map;
  });

  const komponenUpah = useMemo(
    () => template.komponen.filter((k) => !isKomponenHargaEditableWilayah(k.kategori)),
    [template.komponen]
  );

  const komponenMaterial = useMemo(
    () => template.komponen.filter((k) => isKomponenHargaEditableWilayah(k.kategori)),
    [template.komponen]
  );

  const materialStats = useMemo(() => {
    let lengkap = 0;
    for (const k of komponenMaterial) {
      const { validCount } = hitungRataRataTokoSurvei(storeById[k.id] ?? []);
      if (validCount >= MIN_TOKO_SURVEI) lengkap++;
    }
    return {
      lengkap,
      total: komponenMaterial.length,
      semuaLengkap: komponenMaterial.length === 0 || lengkap === komponenMaterial.length,
    };
  }, [komponenMaterial, storeById]);

  const estimasiHargaBaru = useMemo(() => {
    const baris = template.komponen.map((k) => {
      const isEditable = isKomponenHargaEditableWilayah(k.kategori);
      const harga = isEditable
        ? hitungRataRataTokoSurvei(storeById[k.id] ?? []).rataRata
        : k.hargaAcuanSatuan;
      return {
        kategori: k.kategori,
        koefisien: k.nilaiKoefisien,
        hargaAcuan: harga,
      };
    });
    const upahMargin =
      komponenUpah[0]?.marginPersen ?? template.marginTotalPersen ?? 5;
    const matMargin =
      komponenMaterial[0]?.marginPersen ?? template.marginTotalPersen ?? 8;
    return hitungAhsp(baris, { upah: upahMargin, material: matMargin, bongkaran: 0 }).hargaFinal;
  }, [template, komponenUpah, komponenMaterial, storeById]);

  const specItem: PengajuanHargaItem = useMemo(
    () =>
      ({
        id: template.draftTiketId ?? template.masterHargaCabangId,
        noTiket:
          template.draftNomorTiket ??
          template.nomorTiketProses ??
          template.nomorTiketTerakhir ??
          template.item.kodeItem,
        kode: template.item.kodeItem,
        kodeItem: template.item.kodeItem,
        kodeMaster: template.item.kodeMaster,
        item: template.item.namaItem,
        namaItem: template.item.namaItem,
        kategori: template.item.kategori,
        jenisCor: template.item.jenisCor ?? "",
        ukuran: template.item.ukuran ?? "-",
        merk: template.item.merk ?? "-",
        warna: template.item.warna ?? "-",
        tipe: template.item.tipe ?? "-",
        permukaan: template.item.permukaan ?? "-",
        tebal: template.item.tebal ?? "-",
        toleransi: template.item.toleransi ?? "-",
        lokasi: template.item.lokasi ?? "-",
        satuan: template.item.satuan,
        cabang: template.cabang.namaCabang,
        namaCabang: template.cabang.namaCabang,
        tanggalPengajuan: formatTanggal(template.berlakuSejak),
        deskripsiOtomatis: template.item.deskripsiOtomatis ?? template.item.namaItem,
        kelompokKode: template.item.kodeItem.toUpperCase().startsWith("ME-") ? "ME" : "SIP",
        status: template.sedangDiproses ? "PENDING_SB_SPECIALIST" : "DRAFT",
      }) as PengajuanHargaItem,
    [template]
  );

  const handleChangeToko = (
    kompId: string,
    storeIndex: number,
    updated: StoreSurveiWilayahInput
  ) => {
    setStoreById((prev) => {
      const list = [...(prev[kompId] ?? makeThreeStores())];
      list[storeIndex] = updated;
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
    if (template.sedangDiproses || saving) return;

    if (ajukanLangsung && !materialStats.semuaLengkap) {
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
        text: `Tiket survei tahunan "${template.item.namaItem}" akan dikirim ke Approval S&B Specialist.`,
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
          cakupanHarga: template.cakupanHarga,
          masterHargaCabangId: template.masterHargaCabangId,
          masterHargaWilayahId: template.masterHargaWilayahId,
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

      if (ajukanLangsung) {
        router.push("/bm-manager/survei-tahunan");
      } else {
        router.refresh();
      }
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

  return (
    <div className="space-y-4">
      {/* Header Aksi Atas */}
      <div className="bg-white border-2 border-slate-300 rounded-2xl p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <Link
            href="/bm-manager/survei-tahunan"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 border-slate-300 bg-white text-slate-800 hover:border-[#005BAC] hover:text-[#005BAC] text-xs font-bold transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="font-mono text-xs font-black text-slate-900">
              {template.item.kodeMaster}
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-800 text-white text-[10px] font-bold">
              {formatNamaDivisiRingkas(template.divisi.namaDivisi)}
            </span>
            {template.cakupanHarga === "KHUSUS_WILAYAH" && template.namaWilayah && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#EA580C] text-white text-[10px] font-bold">
                <MapPin className="w-3 h-3" />
                {template.namaWilayah}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {template.sedangDiproses ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#005BAC] text-white text-[11px] font-black uppercase">
              <ClipboardCheck className="w-3.5 h-3.5" />
              Sedang Diproses {template.nomorTiketProses ? `· ${template.nomorTiketProses}` : ""}
            </span>
          ) : materialStats.semuaLengkap ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-black uppercase">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Siap Ajukan
            </span>
          ) : template.draftTiketId ? (
            <span className="px-3 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-black uppercase">
              Draft ({materialStats.lengkap}/{materialStats.total})
            </span>
          ) : (
            <span className="px-3 py-1 rounded-lg bg-[#ED1C24] text-white text-[11px] font-black uppercase">
              Belum Disurvei
            </span>
          )}
        </div>
      </div>

      {/* 3 Kartu Ringkasan Solid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border-2 border-slate-300 rounded-2xl p-4 shadow-2xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
            Harga Aktif Saat Ini
          </span>
          <div className="mt-1 text-xl font-black font-mono tabular-nums text-slate-900">
            {formatRupiah(template.hargaAktif)}{" "}
            <span className="text-xs font-sans font-bold text-slate-500">
              / {template.item.satuan}
            </span>
          </div>
        </div>

        <div className="bg-white border-2 border-[#005BAC] rounded-2xl p-4 shadow-2xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#005BAC] block">
            Estimasi Harga Baru
          </span>
          <div className="mt-1 text-xl font-black font-mono tabular-nums text-[#005BAC]">
            {estimasiHargaBaru > 0 ? formatRupiah(estimasiHargaBaru) : "-"}{" "}
            <span className="text-xs font-sans font-bold text-slate-500">
              / {template.item.satuan}
            </span>
          </div>
        </div>

        <div
          className={cn(
            "bg-white border-2 rounded-2xl p-4 shadow-2xs",
            materialStats.semuaLengkap ? "border-emerald-600" : "border-amber-600"
          )}
        >
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
            Kelengkapan Survei
          </span>
          <div
            className={cn(
              "mt-1 text-xl font-black font-mono tabular-nums",
              materialStats.semuaLengkap ? "text-emerald-700" : "text-amber-700"
            )}
          >
            {materialStats.lengkap} / {materialStats.total}{" "}
            <span className="text-xs font-sans font-bold text-slate-500">
              komponen (min. {MIN_TOKO_SURVEI} toko)
            </span>
          </div>
        </div>
      </div>

      {/* Reuse Global DetailSpesifikasi */}
      <DetailSpesifikasi item={specItem} showDeskripsi={true} />

      {/* Komponen Upah (Read-Only) */}
      {komponenUpah.length > 0 && (
        <div className="rounded-2xl border-2 border-slate-300 bg-white overflow-hidden shadow-2xs">
          <div className="bg-[#005BAC] px-4 py-3 text-white flex items-center gap-2">
            <Wrench className="w-4 h-4" />
            <span className="text-xs font-black uppercase tracking-wide">
              A. Tenaga Kerja / Upah (Tetap)
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-50 border-b-2 border-slate-200 text-[11px] font-black uppercase text-slate-600">
                <tr>
                  <th className="py-2.5 pl-4 pr-2 w-10 text-center">No</th>
                  <th className="py-2.5 px-2">Komponen</th>
                  <th className="py-2.5 px-2">Satuan</th>
                  <th className="py-2.5 px-2 text-right">Koefisien</th>
                  <th className="py-2.5 px-2 text-right">Harga Acuan</th>
                  <th className="py-2.5 pl-2 pr-4 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {komponenUpah.map((k, idx) => (
                  <tr key={k.id}>
                    <td className="py-2.5 pl-4 pr-2 text-center font-mono text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-2 font-bold text-slate-900">{k.namaKomponen}</td>
                    <td className="py-2.5 px-2 text-slate-600">{k.satuan}</td>
                    <td className="py-2.5 px-2 text-right font-mono">{k.nilaiKoefisien}</td>
                    <td className="py-2.5 px-2 text-right font-mono">
                      {formatRupiah(k.hargaAcuanSatuan)}
                    </td>
                    <td className="py-2.5 pl-2 pr-4 text-right font-mono font-bold text-slate-900">
                      {formatRupiah(Math.round(k.nilaiKoefisien * k.hargaAcuanSatuan))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Komponen Material / Alat — Kartu Survei 3–10 Toko per Komponen */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Store className="w-4 h-4 text-[#005BAC]" />
          <h2 className="text-xs font-black uppercase tracking-wide text-slate-900">
            Survei Harga Komponen Material &amp; Alat (Min. {MIN_TOKO_SURVEI} Toko)
          </h2>
        </div>

        {komponenMaterial.length === 0 ? (
          <div className="bg-white border-2 border-slate-300 rounded-2xl p-5 text-xs font-semibold text-slate-600 flex items-center gap-2">
            <Package className="w-4 h-4 text-slate-400 shrink-0" />
            <span>Tidak ada komponen material/alat. Item dapat langsung diajukan ke S&amp;B Specialist.</span>
          </div>
        ) : (
          komponenMaterial.map((k) => {
            const stores = storeById[k.id] ?? makeThreeStores();
            const { validCount } = hitungRataRataTokoSurvei(stores);
            const isComplete = validCount >= MIN_TOKO_SURVEI;
            const ringkasanSurveiList = stores.map((s, sIdx) => ({
              id: `${k.id}-toko-${sIdx}`,
              noToko: s.noToko ?? sIdx + 1,
              namaToko: s.namaToko,
              alamatToko: s.alamatToko,
              harga: s.hargaSatuan,
              hargaSatuan: s.hargaSatuan,
              hargaSatuanSurvei: s.hargaSatuan,
              tanggalSurvei: s.tanggalSurvei ?? "",
              catatan: s.catatan,
              lampiranList: [],
            }));

            return (
              <div
                key={k.id}
                className="rounded-2xl border-2 border-slate-300 bg-white overflow-hidden shadow-2xs"
              >
                <div className="bg-[#005BAC] px-4 py-3 text-white flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded text-[10px] font-black uppercase shrink-0",
                        k.kategori === "ALAT"
                          ? "bg-indigo-900 text-white"
                          : "bg-white text-[#005BAC]"
                      )}
                    >
                      {k.kategori}
                    </span>
                    <span className="text-xs font-black text-white truncate">
                      {k.namaKomponen}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] font-semibold text-blue-100 whitespace-nowrap">
                      Koef: <strong className="font-mono text-white">{k.nilaiKoefisien}</strong> ·{" "}
                      <strong className="font-mono text-white">{k.satuan}</strong>
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black text-white",
                        isComplete ? "bg-emerald-600" : "bg-amber-600"
                      )}
                    >
                      {isComplete && <CheckCircle2 className="w-3 h-3" />}
                      {validCount}/{stores.length} Toko
                    </span>
                  </div>
                </div>

                <div className="p-4 bg-slate-50 space-y-3">
                  <RingkasanBiayaMaterial
                    surveiList={ringkasanSurveiList}
                    namaMaterial={k.namaKomponen}
                  />
                  <RincianSurvei3TokoCard
                    mode={template.sedangDiproses ? "readonly" : "edit"}
                    readonly={template.sedangDiproses}
                    hideHeader
                    surveyToko={stores}
                    satuan={k.satuan}
                    materialName={k.namaKomponen}
                    masterTokoList={template.masterTokoList}
                    maxStores={MAX_TOKO_SURVEI}
                    onChangeToko={(sIdx, updated) => handleChangeToko(k.id, sIdx, updated)}
                    onAddStore={() => handleAddStore(k.id)}
                    onRemoveStore={(sIdx) => handleRemoveStore(k.id, sIdx)}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Panel Aksi Bawah (Full Width) */}
      <div className="bg-white border-2 border-slate-300 rounded-2xl p-5 shadow-2xs space-y-4">
        <div>
          <label
            htmlFor="catatan-detail-survei"
            className="block text-xs font-black uppercase tracking-wide text-slate-800 mb-1.5"
          >
            Catatan untuk S&amp;B Specialist (Opsional)
          </label>
          <textarea
            id="catatan-detail-survei"
            rows={3}
            value={catatan}
            disabled={template.sedangDiproses || saving !== null}
            onChange={(e) => setCatatan(e.target.value)}
            placeholder="Tambahkan catatan survei tahunan jika ada..."
            className="w-full rounded-xl border-2 border-slate-300 bg-white p-3 text-xs font-medium text-slate-900 focus:outline-none focus:border-[#005BAC] disabled:bg-slate-100 disabled:text-slate-500"
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t-2 border-slate-200">
          <Link
            href="/bm-manager/survei-tahunan"
            className="px-4 py-2 rounded-xl border-2 border-slate-300 bg-white text-slate-700 hover:bg-slate-100 text-xs font-bold"
          >
            Kembali
          </Link>

          {!template.sedangDiproses && (
            <>
              <button
                type="button"
                onClick={() => handleSubmit(false)}
                disabled={saving !== null}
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
                disabled={saving !== null || !materialStats.semuaLengkap}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#005BAC] hover:bg-[#004585] text-white text-xs font-black cursor-pointer disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed"
              >
                {saving === "submit" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Ajukan ke S&amp;B</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
