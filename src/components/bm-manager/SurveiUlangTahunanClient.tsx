"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardEdit,
  Eye,
  Loader2,
  MapPin,
  Send,
} from "lucide-react";
import Swal from "sweetalert2";
import { ModalSurveiTahunan } from "@/components/bm-manager/ModalSurveiTahunan";
import type { SlotSurveiUlangItem } from "@/lib/services/survei-tahunan-service";
import { cn, formatNamaDivisiRingkas, formatRupiah, formatTanggal } from "@/lib/utils";

export function SurveiUlangTahunanClient({
  rows,
  nomorAwal = 1,
  tahunPeriode,
  totalWajibSurvei,
  totalSedangDiproses,
}: {
  rows: SlotSurveiUlangItem[];
  nomorAwal?: number;
  tahunPeriode: number;
  totalWajibSurvei: number;
  totalSedangDiproses: number;
}) {
  const router = useRouter();
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [activeSlot, setActiveSlot] = useState<SlotSurveiUlangItem | null>(null);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const groupedByKodeItem = useMemo(() => {
    const map = new Map<
      string,
      {
        kodeItem: string;
        namaItem: string;
        kategori: string;
        satuan: string;
        slots: SlotSurveiUlangItem[];
      }
    >();
    for (const r of rows) {
      const existing = map.get(r.kodeItem);
      if (existing) {
        existing.slots.push(r);
      } else {
        map.set(r.kodeItem, {
          kodeItem: r.kodeItem,
          namaItem: r.namaItem,
          kategori: r.kategori,
          satuan: r.satuan,
          slots: [r],
        });
      }
    }
    return Array.from(map.values());
  }, [rows]);

  const buildDetailHref = (r: SlotSurveiUlangItem) =>
    `/bm-manager/survei-tahunan/${r.masterHargaCabangId}${
      r.cakupanHarga === "KHUSUS_WILAYAH" && r.masterHargaWilayahId
        ? `?wilayah=${r.masterHargaWilayahId}`
        : ""
    }`;

  const toggleGroupCollapse = (kodeItem: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [kodeItem]: !prev[kodeItem] }));
  };

  const toggleGroupSelection = (groupSlots: SlotSurveiUlangItem[]) => {
    const groupSelectable = groupSlots
      .filter((r) => !r.sedangDiproses && r.draftSiapAjukan)
      .map((r) => r.slotKey);
    if (groupSelectable.length === 0) return;
    const allInGroupSelected = groupSelectable.every((k) => selectedSet.has(k));
    if (allInGroupSelected) {
      setSelectedKeys((prev) => prev.filter((k) => !groupSelectable.includes(k)));
    } else {
      setSelectedKeys((prev) => Array.from(new Set([...prev, ...groupSelectable])));
    }
  };

  const selectableKeys = useMemo(
    () =>
      rows
        .filter((r) => !r.sedangDiproses && r.draftSiapAjukan)
        .map((r) => r.slotKey),
    [rows]
  );

  const selectedSet = useMemo(() => new Set(selectedKeys), [selectedKeys]);
  const activeSelectedRows = useMemo(
    () =>
      rows.filter(
        (r) => !r.sedangDiproses && r.draftSiapAjukan && selectedSet.has(r.slotKey)
      ),
    [rows, selectedSet]
  );

  const allSelected =
    selectableKeys.length > 0 && selectableKeys.every((k) => selectedSet.has(k));

  const toggleAll = () => {
    if (allSelected) {
      setSelectedKeys((prev) => prev.filter((k) => !selectableKeys.includes(k)));
    } else {
      setSelectedKeys((prev) => Array.from(new Set([...prev, ...selectableKeys])));
    }
  };

  const toggleRow = (slotKey: string) => {
    setSelectedKeys((prev) =>
      prev.includes(slotKey) ? prev.filter((k) => k !== slotKey) : [...prev, slotKey]
    );
  };

  const handleAjukanBulk = async () => {
    if (submitting || activeSelectedRows.length === 0) return;

    const confirm = await Swal.fire({
      title: `Ajukan ke S&B (${activeSelectedRows.length} Item)?`,
      html: `<p style="font-size:13px;color:#334155;margin-bottom:8px;">Pengajuan periode <strong>Tahun ${tahunPeriode}</strong> dikirim langsung ke <strong>Approval S&amp;B Controlling Specialist</strong> (<code>PENDING_SB_SPECIALIST</code>).</p>`,
      input: "textarea",
      inputLabel: "Catatan untuk S&B Specialist (opsional)",
      inputPlaceholder: `Survei tahunan ${tahunPeriode}`,
      inputAttributes: { maxlength: "300" },
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Ya, Ajukan ke S&B",
      cancelButtonText: "Batal",
      confirmButtonColor: "#005BAC",
      cancelButtonColor: "#64748B",
    });

    if (!confirm.isConfirmed) return;

    setSubmitting(true);
    try {
      const res = await fetch("/api/bm-manager/survei-ulang-tahunan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          catatan: typeof confirm.value === "string" ? confirm.value : undefined,
          slots: activeSelectedRows.map((r) => ({
            cakupanHarga: r.cakupanHarga,
            masterHargaCabangId: r.masterHargaCabangId,
            masterHargaWilayahId: r.masterHargaWilayahId,
          })),
        }),
      });

      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || "Gagal mengajukan survei tahunan.");
      }

      setSelectedKeys([]);
      router.refresh();

      await Swal.fire({
        icon: "success",
        title: "Berhasil Diajukan",
        text: json.message,
        confirmButtonColor: "#005BAC",
      });
    } catch (err: unknown) {
      await Swal.fire({
        icon: "error",
        title: "Pengajuan Gagal",
        text:
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat mengirim pengajuan.",
        confirmButtonColor: "#ED1C24",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Toolbar Aksi Bulk & Ringkasan Periode */}
      <div className="px-4 py-3 bg-slate-50 border-b-2 border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 text-white">
            <CalendarClock className="w-3.5 h-3.5" />
            Periode Tahun {tahunPeriode}
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#ED1C24] text-white">
            Survei Tahunan {tahunPeriode}: {totalWajibSurvei}
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#005BAC] text-white">
            Sedang Diproses: {totalSedangDiproses}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {activeSelectedRows.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedKeys([])}
              disabled={submitting}
              className="px-3 py-1.5 rounded-xl border-2 border-slate-300 bg-white text-slate-700 hover:bg-slate-100 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              Batal Pilih
            </button>
          )}
          <button
            type="button"
            onClick={handleAjukanBulk}
            disabled={submitting || activeSelectedRows.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#005BAC] hover:bg-[#004585] text-white text-xs font-bold cursor-pointer transition-colors disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed"
          >
            {submitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>
              {submitting
                ? "Mengirim..."
                : `Ajukan ke S&B (${activeSelectedRows.length})`}
            </span>
          </button>
        </div>
      </div>

      {/* Tabel Slot Harga Survei Tahunan */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b-2 border-slate-200 text-[11px] font-black uppercase tracking-wider text-slate-600 bg-slate-50">
              <th className="py-3 pl-4 pr-2 w-10 text-center">
                <input
                  type="checkbox"
                  aria-label="Pilih semua draft yang siap diajukan"
                  checked={allSelected}
                  onChange={toggleAll}
                  disabled={selectableKeys.length === 0 || submitting}
                  className="w-4 h-4 accent-[#005BAC] cursor-pointer disabled:cursor-not-allowed"
                />
              </th>
              <th className="py-3 px-2 w-12 text-center">No</th>
              <th className="py-3 px-2">Item &amp; Kode</th>
              <th className="py-3 px-2">Divisi</th>
              <th className="py-3 px-2">Harga Aktif</th>
              <th className="py-3 px-2">Rilis Terakhir</th>
              <th className="py-3 px-2">Status Survei</th>
              <th className="py-3 pl-2 pr-4 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-xs">
            {(() => {
              let runningNo = nomorAwal;
              return groupedByKodeItem.map((group) => {
                const isCollapsed = Boolean(collapsedGroups[group.kodeItem]);
                const groupSelectableKeys = group.slots
                  .filter((r) => !r.sedangDiproses && r.draftSiapAjukan)
                  .map((r) => r.slotKey);
                const groupAllSelected =
                  groupSelectableKeys.length > 0 &&
                  groupSelectableKeys.every((k) => selectedSet.has(k));
                const groupReadyCount = group.slots.filter(
                  (r) => !r.sedangDiproses && r.draftSiapAjukan
                ).length;
                const groupInProcessCount = group.slots.filter((r) => r.sedangDiproses).length;

                return (
                  <React.Fragment key={group.kodeItem}>
                    {/* Header Kelompok Induk (kodeItem, mis. SIP-011) */}
                    <tr className="bg-[#005BAC] text-white border-t-2 border-[#004585]">
                      <td className="py-2.5 pl-4 pr-2 text-center">
                        <input
                          type="checkbox"
                          aria-label={`Pilih semua item dalam kelompok ${group.kodeItem}`}
                          checked={groupAllSelected}
                          disabled={groupSelectableKeys.length === 0 || submitting}
                          onChange={() => toggleGroupSelection(group.slots)}
                          className="w-4 h-4 accent-white cursor-pointer disabled:cursor-not-allowed"
                        />
                      </td>
                      <td colSpan={7} className="py-2.5 pr-4">
                        <button
                          type="button"
                          onClick={() => toggleGroupCollapse(group.kodeItem)}
                          className="w-full flex flex-wrap items-center justify-between gap-2 text-left cursor-pointer"
                        >
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            {isCollapsed ? (
                              <ChevronRight className="w-4 h-4 text-white shrink-0" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-white shrink-0" />
                            )}
                            <span className="px-2 py-0.5 rounded bg-white text-[#005BAC] font-mono font-black text-[11px] shrink-0">
                              {group.kodeItem}
                            </span>
                            <span className="font-black text-xs text-white truncate max-w-xl">
                              {group.namaItem}
                            </span>
                            <span className="text-[11px] font-semibold text-blue-100 whitespace-nowrap">
                              {group.kategori} · {group.satuan}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="px-2 py-0.5 rounded bg-[#004585] text-white text-[10px] font-bold">
                              {group.slots.length} item
                            </span>
                            {groupReadyCount > 0 && (
                              <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">
                                {groupReadyCount} siap
                              </span>
                            )}
                            {groupInProcessCount > 0 && (
                              <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold">
                                {groupInProcessCount} proses
                              </span>
                            )}
                          </div>
                        </button>
                      </td>
                    </tr>

                    {!isCollapsed &&
                      group.slots.map((r) => {
                        const rowNo = runningNo++;
                        const bisaPilih = !r.sedangDiproses && r.draftSiapAjukan;
                        const checked = bisaPilih && selectedSet.has(r.slotKey);

                        return (
                          <tr
                            key={r.slotKey}
                            className={cn(
                              "transition-colors",
                              r.sedangDiproses
                                ? "bg-slate-50"
                                : checked
                                  ? "bg-slate-100 border-l-4 border-l-[#005BAC]"
                                  : "bg-white hover:bg-slate-50"
                            )}
                          >
                            <td className="py-3.5 pl-4 pr-2 text-center">
                              <input
                                type="checkbox"
                                aria-label={`Pilih ${r.namaItem} (${formatNamaDivisiRingkas(r.namaDivisi)})`}
                                checked={checked}
                                disabled={!bisaPilih || submitting}
                                onChange={() => toggleRow(r.slotKey)}
                                className="w-4 h-4 accent-[#005BAC] cursor-pointer disabled:cursor-not-allowed"
                              />
                            </td>
                            <td className="py-3.5 px-2 text-center font-mono text-slate-500">
                              {rowNo}
                            </td>
                            <td className="py-3.5 px-2 min-w-56">
                              <Link
                                href={buildDetailHref(r)}
                                className="font-bold text-slate-900 hover:text-[#005BAC] hover:underline block"
                              >
                                {r.namaItem}
                              </Link>
                              <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                                {r.kodeMaster}
                              </div>
                            </td>
                            <td className="py-3.5 px-2 whitespace-nowrap">
                              <div className="font-semibold text-slate-800">
                                {formatNamaDivisiRingkas(r.namaDivisi)}
                              </div>
                              {r.cakupanHarga === "KHUSUS_WILAYAH" && r.namaWilayah && (
                                <span className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#EA580C] text-white text-[10px] font-bold">
                                  <MapPin className="w-3 h-3" />
                                  {r.namaWilayah}
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-2 font-mono font-bold text-slate-900 whitespace-nowrap">
                              <div>{formatRupiah(r.hargaAktif)}</div>
                              <span className="text-[10px] font-sans font-semibold text-slate-500">
                                / {r.satuan}
                              </span>
                              {r.draftHargaEstimasi && (
                                <div className="mt-0.5 text-[10px] font-bold text-[#005BAC]">
                                  Draft: {formatRupiah(r.draftHargaEstimasi)}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-2 whitespace-nowrap">
                              <div className="font-semibold text-slate-800">
                                {formatTanggal(r.berlakuSejak)}
                              </div>
                              <div className="text-[10px] text-slate-500 mt-0.5">{r.labelUmur}</div>
                            </td>
                            <td className="py-3.5 px-2 whitespace-nowrap">
                              {r.sedangDiproses ? (
                                <span className="inline-block px-2.5 py-1 rounded-lg bg-[#005BAC] text-white text-[10px] font-bold uppercase">
                                  Sedang Diproses
                                </span>
                              ) : r.draftSiapAjukan ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold uppercase">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Siap Ajukan
                                </span>
                              ) : r.draftTiketId ? (
                                <span className="inline-block px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[10px] font-bold uppercase">
                                  Draft ({r.jumlahKomponenMaterialLengkap}/{r.jumlahKomponenMaterial})
                                </span>
                              ) : (
                                <span className="inline-block px-2.5 py-1 rounded-lg bg-[#ED1C24] text-white text-[10px] font-bold uppercase">
                                  Belum Disurvei
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 pl-2 pr-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <Link
                                  href={buildDetailHref(r)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border-2 border-slate-300 bg-white text-slate-800 hover:border-[#005BAC] hover:text-[#005BAC] text-[11px] font-bold transition-colors"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Detail</span>
                                </Link>
                                {!r.sedangDiproses && (
                                  <button
                                    type="button"
                                    onClick={() => setActiveSlot(r)}
                                    className={cn(
                                      "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-2 text-[11px] font-bold cursor-pointer transition-colors",
                                      r.draftTiketId
                                        ? "border-emerald-600 bg-white text-emerald-700 hover:bg-emerald-600 hover:text-white"
                                        : "border-[#005BAC] bg-white text-[#005BAC] hover:bg-[#005BAC] hover:text-white"
                                    )}
                                  >
                                    <ClipboardEdit className="w-3.5 h-3.5" />
                                    <span>{r.draftTiketId ? "Edit Draft" : "Isi Survei"}</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                  </React.Fragment>
                );
              });
            })()}
          </tbody>
        </table>
      </div>

      <ModalSurveiTahunan
        slot={activeSlot}
        onClose={() => setActiveSlot(null)}
        onSaved={() => router.refresh()}
      />
    </div>
  );
}
