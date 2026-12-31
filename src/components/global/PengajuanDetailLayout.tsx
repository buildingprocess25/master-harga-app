"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PengajuanHargaItem, RoleUser } from "@/types";
import { cn } from "@/lib/utils";
import { PengajuanTimelineBar } from "./PengajuanTimelineBar";
import { DetailSpesifikasi } from "./DetailSpesifikasi";
import { RincianSurvei3TokoCard } from "./RincianSurvei3TokoCard";
import { RingkasanBiayaMaterial } from "./RingkasanBiayaMaterial";
import { RincianKalkulasiKoefisien } from "./RincianKalkulasiKoefisien";
import { VotingKontraktorMonitorCard } from "./VotingKontraktorMonitorCard";

export interface PengajuanDetailLayoutProps {
  item: PengajuanHargaItem;
  role?: RoleUser;
  backHref?: string;
  backLabel?: string;
  actionSlot?: React.ReactNode;
  isAhspEditable?: boolean;
  onMarginChange?: (upah: number, material: number, bongkaran: number) => void;
  className?: string;
}

export function PengajuanDetailLayout({
  item,
  role,
  backHref = "/",
  backLabel = "Kembali ke Beranda",
  actionSlot,
  isAhspEditable = false,
  onMarginChange,
  className = "",
}: PengajuanDetailLayoutProps) {
  // Apakah data survei 3 toko sudah masuk
  const hasSurvei =
    item.surveiTokoList && item.surveiTokoList.some((s) => s.harga > 0);

  // Apakah koefisien AHSP sudah ada
  const hasKoefisien =
    item.koefisienItems && item.koefisienItems.length > 0;

  // Apakah sudah masuk tahap kuorum rekanan kontraktor
  const isTahapKontraktor =
    item.status === "PENDING_KONTRAKTOR" ||
    item.status === "USULAN_KONTRAKTOR" ||
    item.status === "DITOLAK_KONTRAKTOR" ||
    item.status === "RELEASED";

  return (
    <div className={cn("max-w-7xl mx-auto space-y-4 pb-10", className)}>
      {/* Top Bar Ringkas */}
      <div className="flex items-center justify-between gap-3">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-[#005BAC] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{backLabel}</span>
        </Link>

        <span className="font-mono text-xs font-bold text-slate-700 bg-white border-2 border-slate-300 px-2.5 py-1 rounded-lg">
          #{item.noTiket}
        </span>
      </div>

      {/* 1. Timeline Bar Siklus Hidup */}
      <PengajuanTimelineBar item={item} />

      {/* 2. Konten Utama & Sticky Rail Keputusan */}
      <div
        className={cn(
          actionSlot
            ? "grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-5 items-start"
            : "space-y-4"
        )}
      >
        <div className="space-y-4 min-w-0">
          {/* Kartu Spesifikasi Master Item */}
          <DetailSpesifikasi item={item} showDeskripsi={true} />

          {/* Hasil Survei Toko Pasar (Jika status sudah masuk tahap survei atau setelahnya) */}
          {(hasSurvei || item.status !== "DIAJUKAN") && (
            <div className="space-y-4">
              <RincianSurvei3TokoCard
                surveiList={item.surveiTokoList}
                readonly={role !== "BUILDING_COORDINATOR"}
              />

              {hasSurvei && (
                <RingkasanBiayaMaterial
                  surveiList={item.surveiTokoList}
                  namaMaterial={item.namaItem}
                />
              )}
            </div>
          )}

          {/* Analisa Harga Satuan Pekerjaan (AHSP) */}
          {hasKoefisien && (
            <RincianKalkulasiKoefisien
              koefisienItems={item.koefisienItems}
              mode={isAhspEditable ? "editable" : "readonly"}
              userRole={role}
              showMargin={role === "SB_SPECIALIST" || role === "ADMIN"}
              liveMarginUpah={item.liveMarginUpah}
              liveMarginMaterial={item.liveMarginMaterial}
              liveMarginBongkaran={item.liveMarginBongkaran}
              onMarginChange={onMarginChange}
            />
          )}

          {/* Pemantauan Kuorum Rekanan / Kontraktor (Jika tahap kuorum aktif) */}
          {isTahapKontraktor && item.votingKontraktorList && (
            <VotingKontraktorMonitorCard
              votingList={item.votingKontraktorList}
              deadlineVoting={item.deadlineVoting}
              kodeDivisi={item.kodeDivisi}
              namaDivisi={item.namaDivisi}
              showUsulanBanding={
                role === "SB_SPECIALIST" || role === "REGIONAL_MANAGER"
              }
            />
          )}
        </div>

        {/* Sticky Slot Action Panel (Tombol Keputusan Approval) */}
        {actionSlot && (
          <aside className="xl:sticky xl:top-20 space-y-4">{actionSlot}</aside>
        )}
      </div>
    </div>
  );
}
