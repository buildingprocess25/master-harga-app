import { Suspense } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Package, Search } from "lucide-react";
import { AppLayoutShell, TableSectionSkeleton } from "@/components/global";
import { HeaderHalaman } from "@/components/pengajuan/HeaderHalaman";
import { KelolaMasterItem } from "@/components/sb-specialist/KelolaMasterItem";
import { requireRolePage } from "@/lib/auth/require-role";
import { parsePaginationParams } from "@/lib/pagination";
import {
  daftarKategoriItem,
  daftarMasterItemPaginated,
} from "@/lib/services/master-item-service";
import { getDivisiKelola } from "@/lib/services/pustaka-service";

type SP = {
  divisi?: string;
  kategori?: string;
  q?: string;
  page?: string;
  limit?: string;
};

async function MasterItemContent({
  divisiUser,
  sp,
}: {
  divisiUser: string | null | undefined;
  sp: SP;
}) {
  const divisiList = await getDivisiKelola(divisiUser);
  const divisiIds = divisiList.map((d) => d.id);
  const q = sp.q?.trim() || undefined;
  const { page, limit } = parsePaginationParams(
    { page: sp.page, limit: sp.limit },
    { defaultLimit: 25, maxLimit: 100 }
  );

  const [pagedResult, kategoriList] = await Promise.all([
    divisiIds.length
      ? daftarMasterItemPaginated({
          divisiIds,
          divisiId: sp.divisi,
          kategori: sp.kategori || undefined,
          q,
          page,
          limit,
        })
      : Promise.resolve({
          items: [],
          pagination: {
            page: 1,
            limit,
            total: 0,
            totalPages: 1,
            skip: 0,
            startRow: 0,
            endRow: 0,
          },
        }),
    divisiIds.length ? daftarKategoriItem(divisiIds) : Promise.resolve([]),
  ]);

  const { items: rows, pagination } = pagedResult;

  const buildPageHref = (nextPage: number) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (sp.divisi) p.set("divisi", sp.divisi);
    if (sp.kategori) p.set("kategori", sp.kategori);
    if (limit !== 25) p.set("limit", String(limit));
    if (nextPage > 1) p.set("page", String(nextPage));
    return `/sb-specialist/master-item${p.size ? `?${p.toString()}` : ""}`;
  };

  return (
    <section className="bg-white border-2 border-slate-300 rounded-2xl overflow-hidden shadow-2xs">
      <form
        method="get"
        action="/sb-specialist/master-item"
        role="search"
        className="flex flex-wrap items-center gap-2 px-4 py-3 bg-slate-50 border-b-2 border-slate-200"
      >
        <div className="relative flex-1 min-w-48 sm:max-w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            name="q"
            defaultValue={q}
            placeholder="Cari nama item, kode master, merk"
            aria-label="Cari item"
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border-2 border-slate-300 bg-white text-xs font-medium focus:outline-none focus:border-[#005BAC]"
          />
        </div>
        {divisiList.length > 1 && (
          <select
            name="divisi"
            defaultValue={sp.divisi ?? ""}
            aria-label="Divisi"
            className="px-2.5 py-1.5 rounded-lg border-2 border-slate-300 text-xs font-bold bg-white"
          >
            <option value="">Semua divisi</option>
            {divisiList.map((d) => (
              <option key={d.id} value={d.id}>
                {d.namaDivisi}
              </option>
            ))}
          </select>
        )}
        <select
          name="kategori"
          defaultValue={sp.kategori ?? ""}
          aria-label="Kategori"
          className="px-2.5 py-1.5 rounded-lg border-2 border-slate-300 text-xs font-bold bg-white"
        >
          <option value="">Semua kategori</option>
          {kategoriList.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="px-3.5 py-1.5 rounded-lg border-2 border-[#005BAC] bg-white text-[#005BAC] hover:bg-[#005BAC] hover:text-white text-xs font-bold cursor-pointer transition-colors"
        >
          Terapkan
        </button>
        <span className="ml-auto text-xs font-bold text-slate-600">
          {pagination.total.toLocaleString("id-ID")} item
        </span>
      </form>

      <div className="pb-2">
        <KelolaMasterItem rows={rows} divisiList={divisiList} />
      </div>

      {pagination.total > 0 && (
        <div className="px-4 py-3 border-t-2 border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-700 font-semibold">
          <span>
            Menampilkan{" "}
            <span className="font-mono font-bold text-slate-900">
              {pagination.startRow.toLocaleString("id-ID")}
            </span>
            –
            <span className="font-mono font-bold text-slate-900">
              {pagination.endRow.toLocaleString("id-ID")}
            </span>{" "}
            dari{" "}
            <span className="font-mono font-bold text-slate-900">
              {pagination.total.toLocaleString("id-ID")}
            </span>{" "}
            item
          </span>
          <div className="flex items-center gap-2">
            {pagination.page > 1 ? (
              <Link
                href={buildPageHref(pagination.page - 1)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border-2 border-slate-300 bg-white text-slate-800 hover:border-[#005BAC] hover:text-[#005BAC] font-bold"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Sebelumnya</span>
              </Link>
            ) : (
              <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border-2 border-slate-200 bg-slate-100 text-slate-400 font-bold">
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Sebelumnya</span>
              </span>
            )}
            <span className="px-2.5 py-1 rounded-lg bg-[#005BAC] text-white text-xs font-black font-mono tabular-nums">
              {pagination.page} / {pagination.totalPages}
            </span>
            {pagination.page < pagination.totalPages ? (
              <Link
                href={buildPageHref(pagination.page + 1)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border-2 border-slate-300 bg-white text-slate-800 hover:border-[#005BAC] hover:text-[#005BAC] font-bold"
              >
                <span>Berikutnya</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            ) : (
              <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border-2 border-slate-200 bg-slate-100 text-slate-400 font-bold">
                <span>Berikutnya</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export default async function MasterItemPage({
  searchParams,
}: {
  searchParams: Promise<SP>;
}) {
  const user = await requireRolePage(["SB_SPECIALIST"]);
  const sp = await searchParams;
  const suspenseKey = JSON.stringify(sp);

  return (
    <AppLayoutShell
      user={user}
      breadcrumbs={[{ label: "S&B Specialist" }, { label: "Master Item Spek" }]}
    >
      <HeaderHalaman
        icon={Package}
        judul="Master Item Spesifikasi"
        deskripsi="Direktori spesifikasi item pekerjaan dan material yang menjadi acuan pengajuan harga, resep AHSP, dan katalog harga resmi."
      />
      <Suspense key={suspenseKey} fallback={<TableSectionSkeleton />}>
        <MasterItemContent divisiUser={user.divisiId} sp={sp} />
      </Suspense>
    </AppLayoutShell>
  );
}
