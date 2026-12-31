import { Suspense } from "react";
import Link from "next/link";
import { BookOpenCheck, Search } from "lucide-react";
import { AppLayoutShell, MetricsAndTableSkeleton } from "@/components/global";
import { HeaderHalaman } from "@/components/pengajuan/HeaderHalaman";
import { KelolaPustaka } from "@/components/sb-specialist/KelolaPustaka";
import {
  LABEL_KATEGORI,
  URUTAN_KATEGORI,
} from "@/components/sb-specialist/worksheet-util";
import { requireRolePage } from "@/lib/auth/require-role";
import {
  daftarPustakaKoefisien,
  getDaftarCabangPustaka,
  getDivisiKelola,
  getOpsiPustakaMaterial,
} from "@/lib/services/pustaka-service";
import { cn } from "@/lib/utils";

type SP = {
  divisi?: string;
  kategori?: string;
  q?: string;
  nonaktif?: string;
  page?: string;
};

async function PustakaKoefisienContent({
  divisiUser,
  sp,
}: {
  divisiUser: string | null | undefined;
  sp: SP;
}) {
  const divisiList = await getDivisiKelola(divisiUser);
  const divisiId =
    divisiList.find((d) => d.id === sp.divisi)?.id ?? divisiList[0]?.id;
  const kategori =
    sp.kategori && (URUTAN_KATEGORI as string[]).includes(sp.kategori)
      ? sp.kategori
      : undefined;
  const q = sp.q?.trim() || undefined;
  const termasukNonaktif = sp.nonaktif === "1";
  const pageNum = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);

  const [pustaka, opsiMaterial, cabangList] = divisiId
    ? await Promise.all([
        daftarPustakaKoefisien({
          divisiId,
          kategori,
          q,
          termasukNonaktif,
          page: pageNum,
        }),
        getOpsiPustakaMaterial(divisiId),
        getDaftarCabangPustaka(),
      ])
    : [
        {
          rows: [],
          total: 0,
          halaman: 1,
          jumlahHalaman: 1,
          ukuranHalaman: 50,
          stats: { aktifTotal: 0, upahCount: 0, materialCount: 0, alatCount: 0 },
        },
        {
          kategoriMaterialList: [],
          subKategoriList: [],
          merekList: [],
          satuanList: [],
        },
        [],
      ];
  const { aktifTotal, upahCount, materialCount, alatCount } = pustaka.stats;

  const href = (ubah: Partial<SP>) => {
    const p = new URLSearchParams();
    const gabung = {
      divisi: divisiId,
      kategori,
      q,
      nonaktif: termasukNonaktif ? "1" : undefined,
      ...ubah,
    };
    for (const [k, v] of Object.entries(gabung)) if (v) p.set(k, v);
    return `/sb-specialist/master-koefisien${p.size ? `?${p}` : ""}`;
  };

  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border-2 border-slate-300 bg-white p-4 shadow-2xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
            Komponen Aktif
          </span>
          <span className="mt-1 text-2xl font-black font-mono text-slate-900 block">
            {aktifTotal}
          </span>
        </div>
        <div className="rounded-2xl border-2 border-[#005BAC] bg-white p-4 shadow-2xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#005BAC] block">
            Upah Kerja
          </span>
          <span className="mt-1 text-2xl font-black font-mono text-[#005BAC] block">
            {upahCount}
          </span>
        </div>
        <div className="rounded-2xl border-2 border-emerald-600 bg-white p-4 shadow-2xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 block">
            Material Bahan
          </span>
          <span className="mt-1 text-2xl font-black font-mono text-emerald-600 block">
            {materialCount}
          </span>
        </div>
        <div className="rounded-2xl border-2 border-indigo-600 bg-white p-4 shadow-2xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 block">
            Peralatan Kerja
          </span>
          <span className="mt-1 text-2xl font-black font-mono text-indigo-600 block">
            {alatCount}
          </span>
        </div>
      </div>

      <section className="bg-white border-2 border-slate-300 rounded-2xl overflow-hidden pb-2 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200">
          <nav
            className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-lg text-xs font-semibold"
            aria-label="Filter kategori"
          >
            {[undefined, ...URUTAN_KATEGORI].map((k) => (
              <Link
                key={k ?? "semua"}
                href={href({ kategori: k, page: undefined })}
                aria-current={kategori === k ? "page" : undefined}
                className={cn(
                  "px-3 py-1.5 rounded-md transition-colors",
                  kategori === k
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                {k ? LABEL_KATEGORI[k] : "Semua"}
              </Link>
            ))}
          </nav>
          <form
            method="get"
            action="/sb-specialist/master-koefisien"
            className="flex flex-wrap items-center gap-2"
            role="search"
          >
            {divisiList.length > 1 ? (
              <select
                name="divisi"
                defaultValue={divisiId}
                aria-label="Divisi"
                className="px-2 py-1.5 rounded-md border border-slate-300 text-xs bg-white"
              >
                {divisiList.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.namaDivisi}
                  </option>
                ))}
              </select>
            ) : (
              <input type="hidden" name="divisi" value={divisiId ?? ""} />
            )}
            {kategori && <input type="hidden" name="kategori" value={kategori} />}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                name="q"
                defaultValue={q}
                placeholder="Cari komponen"
                aria-label="Cari komponen"
                className="w-48 pl-8 pr-3 py-1.5 rounded-md border-2 border-slate-300 bg-white text-xs focus:outline-hidden focus:border-[#005BAC]"
              />
            </div>
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
              <input
                type="checkbox"
                name="nonaktif"
                value="1"
                defaultChecked={termasukNonaktif}
                className="accent-[#005BAC]"
              />
              Tampilkan nonaktif
            </label>
            <button
              type="submit"
              className="px-3 py-1.5 rounded-md border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Terapkan
            </button>
          </form>
        </div>

        {divisiId ? (
          <KelolaPustaka
            rows={pustaka.rows}
            divisiId={divisiId}
            opsiMaterial={opsiMaterial}
            cabangList={cabangList}
            pagination={{
              total: pustaka.total,
              halaman: pustaka.halaman,
              jumlahHalaman: pustaka.jumlahHalaman,
              ukuranHalaman: pustaka.ukuranHalaman,
            }}
            pageHrefQuery={{
              divisi: divisiId,
              kategori,
              q,
              nonaktif: termasukNonaktif ? "1" : undefined,
            }}
          />
        ) : (
          <p className="py-10 text-center text-xs text-slate-500">
            Belum ada divisi aktif yang dapat dikelola.
          </p>
        )}
      </section>
    </>
  );
}

export default async function PustakaKoefisienPage({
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
      breadcrumbs={[
        { label: "S&B Specialist", href: "/sb-specialist" },
        { label: "Master Koefisien" },
      ]}
    >
      <div className="space-y-5">
        <HeaderHalaman
          icon={BookOpenCheck}
          judul="Master Koefisien Baku"
          deskripsi="Pustaka komponen Upah Kerja, Material Bahan, Peralatan Kerja, dan Bongkaran yang dipilih saat menyusun resep AHSP."
        />
        <Suspense key={suspenseKey} fallback={<MetricsAndTableSkeleton />}>
          <PustakaKoefisienContent divisiUser={user.divisiId} sp={sp} />
        </Suspense>
      </div>
    </AppLayoutShell>
  );
}
