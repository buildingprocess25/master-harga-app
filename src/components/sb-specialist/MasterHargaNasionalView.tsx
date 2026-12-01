import Link from "next/link";
import { BookOpen, ChevronLeft, ChevronRight, LayoutList, Table2, Tag } from "lucide-react";
import { HeaderHalaman } from "@/components/pengajuan/HeaderHalaman";
import { FilterKatalog, type OpsiFilter } from "@/components/katalog/FilterKatalog";
import { MasterHargaClient } from "@/components/sb-specialist/MasterHargaClient";
import {
  UKURAN_HALAMAN_SNB,
  type FilterKatalog as FilterKatalogParams,
  type getMasterHargaPerItem,
} from "@/lib/services/master-harga-service";
import { cn } from "@/lib/utils";

type SP = Record<string, string | string[] | undefined>;
type KatalogData = Awaited<ReturnType<typeof getMasterHargaPerItem>>;

function queryTanpaPage(sp: SP) {
  const p = new URLSearchParams();
  for (const k of ["q", "kelompok", "cabang", "divisi", "kategori", "override"]) {
    const v = sp[k];
    const s = Array.isArray(v) ? v[0] : v;
    if (s) p.set(k, s);
  }
  return p;
}

/**
 * Tampilan Master Harga Resmi (Rilis) terpadu per item dengan drill-down
 * cabang/divisi/wilayah. Dapat di-render dalam mode `readonly` untuk Regional Manager.
 */
export function MasterHargaNasionalView({
  katalog,
  opsi,
  filter,
  sp,
  basePath,
  readonly = false,
  judul = "Master Harga Resmi (Rilis)",
  deskripsi = "Daftar item SIP & ME yang sudah dinyatakan rilis beserta rincian harga aktif per cabang, per divisi, dan wilayah.",
}: {
  katalog: KatalogData;
  opsi: OpsiFilter;
  filter: FilterKatalogParams;
  sp: SP;
  basePath: string;
  readonly?: boolean;
  judul?: string;
  deskripsi?: string;
}) {
  const { rows, totalItems, totalSlotAktif, totalOverride, totalCabang, halaman, jumlahHalaman } =
    katalog;

  const qs = queryTanpaPage(sp);
  const hrefHalaman = (n: number) => {
    const p = new URLSearchParams(qs);
    if (n > 1) p.set("page", String(n));
    return `${basePath}${p.size ? `?${p}` : ""}`;
  };
  const nomorAwal = (halaman - 1) * UKURAN_HALAMAN_SNB + 1;

  return (
    <div className="space-y-4">
      <HeaderHalaman icon={Tag} judul={judul} deskripsi={deskripsi} />

      {/* Switcher Tampilan: Ringkasan per Item vs Matriks Perbandingan Cabang */}
      <div className="bg-white border-2 border-slate-300 rounded-xl px-3 sm:px-4 flex items-center gap-1 overflow-x-auto shadow-2xs">
        <span className="inline-flex items-center gap-2 px-3 py-2.5 text-xs font-bold border-b-2 -mb-[2px] border-[#005BAC] text-[#005BAC] whitespace-nowrap">
          <LayoutList className="w-4 h-4" />
          <span>Ringkasan per Item</span>
        </span>
        <Link
          href={`${basePath}/matriks`}
          className="inline-flex items-center gap-2 px-3 py-2.5 text-xs font-bold border-b-2 border-transparent text-slate-600 hover:text-slate-900 whitespace-nowrap"
        >
          <Table2 className="w-4 h-4" />
          <span>Matriks Cabang</span>
        </Link>
      </div>

      {/* Kartu Metrik Solid Ringkas */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border-2 border-slate-300 px-4 py-3 bg-white">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
            Total Item Rilis (SIP &amp; ME)
          </span>
          <span className="mt-0.5 text-xl font-black font-mono tabular-nums text-slate-900 block">
            {totalItems.toLocaleString("id-ID")}
          </span>
          <span className="text-[11px] text-slate-500 font-medium mt-0.5 block">
            {totalSlotAktif.toLocaleString("id-ID")} kombinasi cabang &amp; divisi
          </span>
        </div>
        <div className="rounded-xl border-2 border-slate-300 px-4 py-3 bg-white">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
            Harga Wilayah
          </span>
          <span className="mt-0.5 text-xl font-black font-mono tabular-nums text-amber-600 block">
            {totalOverride.toLocaleString("id-ID")}
          </span>
        </div>
        <div className="rounded-xl border-2 border-slate-300 px-4 py-3 bg-white">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
            Cabang Aktif
          </span>
          <span className="mt-0.5 text-xl font-black font-mono tabular-nums text-[#005BAC] block">
            {totalCabang.toLocaleString("id-ID")}
          </span>
        </div>
      </div>

      <section className="bg-white rounded-2xl border-2 border-slate-300 overflow-hidden shadow-2xs">
        <div className="px-4 py-3 bg-slate-50 border-b-2 border-slate-200">
          <FilterKatalog opsi={opsi} />
        </div>

        {rows.length === 0 ? (
          <div className="py-14 text-center">
            <BookOpen className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-bold text-slate-800">
              {totalItems === 0 && qs.size === 0
                ? "Belum ada harga resmi yang dinyatakan rilis"
                : "Tidak ada harga rilis yang cocok"}
            </p>
            <p className="text-xs text-slate-500 font-medium mt-1">
              {qs.size === 0
                ? "Harga akan otomatis masuk ke sini setelah pengajuan disetujui kuorum vendor (RELEASED)."
                : "Ubah kata kunci atau reset filter untuk melihat seluruh harga rilis."}
            </p>
          </div>
        ) : (
          <MasterHargaClient
            rows={rows}
            nomorAwal={nomorAwal}
            opsiCabang={opsi.cabangList}
            opsiDivisi={opsi.divisiList}
            initialModalFilter={{
              cabangId: filter.cabangId ?? "",
              divisiId: filter.divisiId ?? "",
              hanyaOverride: Boolean(filter.hanyaOverride),
            }}
            readonly={readonly}
          />
        )}

        {jumlahHalaman > 1 && (
          <div className="flex items-center justify-between gap-3 px-4 py-3 border-t-2 border-slate-200 text-xs">
            <span className="text-slate-600 font-medium">
              Menampilkan {nomorAwal} sampai {nomorAwal + rows.length - 1} dari {totalItems} item
            </span>
            <div className="flex items-center gap-1">
              {halaman <= 1 ? (
                <span
                  aria-disabled="true"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-xl border-2 border-slate-200 text-slate-300 cursor-not-allowed"
                >
                  <ChevronLeft className="w-4 h-4" />
                </span>
              ) : (
                <Link
                  href={hrefHalaman(halaman - 1)}
                  className="inline-flex items-center justify-center w-8 h-8 rounded-xl border-2 border-slate-300 text-slate-700 bg-white hover:border-[#005BAC] hover:bg-[#005BAC] hover:text-white transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </Link>
              )}
              <span className="px-2 font-mono font-bold text-slate-800">
                {halaman} / {jumlahHalaman}
              </span>
              {halaman >= jumlahHalaman ? (
                <span
                  aria-disabled="true"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-xl border-2 border-slate-200 text-slate-300 cursor-not-allowed"
                >
                  <ChevronRight className="w-4 h-4" />
                </span>
              ) : (
                <Link
                  href={hrefHalaman(halaman + 1)}
                  className={cn(
                    "inline-flex items-center justify-center w-8 h-8 rounded-xl border-2 border-slate-300 text-slate-700 bg-white hover:border-[#005BAC] hover:bg-[#005BAC] hover:text-white transition-colors"
                  )}
                >
                  <ChevronRight className="w-4 h-4" />
                </Link>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
