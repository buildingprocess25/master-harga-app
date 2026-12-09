"use client";

import React from "react";
import { HardHat, Building2, Store } from "lucide-react";

interface BuildingCoordHeroProps {
  countSiapSurvei: number;
  countRevisi: number;
  countDiproses: number;
  countSelesai: number;
  userCabang?: string;
}

export function BuildingCoordHero({
  countSiapSurvei,
  countRevisi,
  countDiproses,
  countSelesai,
  userCabang = "Cikokol",
}: BuildingCoordHeroProps) {
  // Bersihkan semua kemunculan kata "Cabang" untuk mencegah redundansi
  const cleanBranch = (userCabang || "Cikokol")
    .replace(/\bcabang\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  const displayCabang = `Cabang ${cleanBranch || "Cikokol"}`;

  return (
    <div className="bg-white border-2 border-slate-300 rounded-xl p-4 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="flex items-center gap-3.5">
        <div className="w-10 h-10 rounded-xl bg-amber-500 border-2 border-amber-600 text-white flex items-center justify-center shrink-0 shadow-xs">
          <HardHat className="w-5 h-5 stroke-[2.2]" />
        </div>
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-base md:text-lg font-black text-slate-900 tracking-tight">
              Building Coordinator
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#005BAC] text-white">
              <Building2 className="w-3 h-3" />
              <span>{displayCabang}</span>
            </span>
          </div>
          <p className="text-xs text-slate-600 font-medium mt-0.5">
            Survei pasar material cabang (minimal 3 toko).
          </p>
        </div>
      </div>

      {/* Quick Metrics (Solid Standard Tenang) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="bg-white border-2 border-slate-300 rounded-xl px-3 py-1.5 text-center min-w-[88px]">
          <span className="text-[10px] text-slate-600 font-bold block uppercase tracking-wider">
            Siap Survei
          </span>
          <span className="text-lg font-black text-amber-600 leading-tight font-mono tabular-nums">
            {countSiapSurvei}
          </span>
        </div>

        <div className="bg-white border-2 border-slate-300 rounded-xl px-3 py-1.5 text-center min-w-[88px]">
          <span className="text-[10px] text-slate-600 font-bold block uppercase tracking-wider">
            Perlu Revisi
          </span>
          <span className="text-lg font-black text-[#ED1C24] leading-tight font-mono tabular-nums">
            {countRevisi}
          </span>
        </div>

        <div className="bg-white border-2 border-slate-300 rounded-xl px-3 py-1.5 text-center min-w-[88px]">
          <span className="text-[10px] text-slate-600 font-bold block uppercase tracking-wider">
            Diproses
          </span>
          <span className="text-lg font-black text-[#005BAC] leading-tight font-mono tabular-nums">
            {countDiproses}
          </span>
        </div>

        <div className="bg-white border-2 border-slate-300 rounded-xl px-3 py-1.5 text-center min-w-[88px]">
          <span className="text-[10px] text-slate-600 font-bold block uppercase tracking-wider">
            Selesai
          </span>
          <span className="text-lg font-black text-emerald-700 leading-tight font-mono tabular-nums">
            {countSelesai}
          </span>
        </div>
      </div>
    </div>
  );
}
