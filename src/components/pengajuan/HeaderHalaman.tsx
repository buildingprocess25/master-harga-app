import type { LucideIcon } from "lucide-react";

/** Kartu judul halaman workspace: ikon, judul, deskripsi, dan slot aksi di kanan. */
export function HeaderHalaman({
  icon: Icon,
  judul,
  deskripsi,
  aksi,
}: {
  icon: LucideIcon;
  judul: string;
  deskripsi: string;
  aksi?: React.ReactNode;
}) {
  return (
    <div className="bg-white border-2 border-slate-300 rounded-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-lg bg-[#005BAC] text-white flex items-center justify-center shrink-0">
          <Icon className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-black text-slate-900">{judul}</h1>
          <p className="text-xs text-slate-600 mt-0.5 max-w-2xl">{deskripsi}</p>
        </div>
      </div>
      {aksi}
    </div>
  );
}
