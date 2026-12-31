import { Suspense } from "react";
import Link from "next/link";
import { CalendarClock, ChevronLeft, ChevronRight } from "lucide-react";
import prisma from "@/lib/prisma";
import { AppLayoutShell, MetricsAndTableSkeleton } from "@/components/global";
import { HeaderHalaman } from "@/components/pengajuan/HeaderHalaman";
import { FilterKatalog } from "@/components/katalog/FilterKatalog";
import { SurveiUlangTahunanClient } from "@/components/bm-manager/SurveiUlangTahunanClient";
import { requireRolePage } from "@/lib/auth/require-role";
import {
  getOpsiFilterKatalog,
  parseFilterKatalog,
  UKURAN_HALAMAN_KATALOG,
} from "@/lib/services/master-harga-service";
import { getDaftarSurveiUlangCabang } from "@/lib/services/survei-tahunan-service";
import { parsePaginationParams } from "@/lib/pagination";

type SP = Record<string, string | string[] | undefined>;

function queryTanpaPage(sp: SP) {
  const p = new URLSearchParams();
  for (const k of ["q", "kelompok", "divisi", "kategori", "status"]) {
    const v = sp[k];
    const s = Array.isArray(v) ? v[0] : v;
    if (s) p.set(k, s);
  }
  return p;
}

async function SurveiTahunanContent({
  cabangIdUser,
  sp,
}: {
  cabangIdUser: string | null | undefined;
  sp: SP;
}) {
  const filter = parseFilterKatalog(sp);
  const { page: pageParam, limit: limitParam } = parsePaginationParams(
    {
      page: Array.isArray(sp.page) ? sp.page[0] : sp.page,
      limit: Array.isArray(sp.limit) ? sp.limit[0] : sp.limit,
    },
    { defaultLimit: UKURAN_HALAMAN_KATALOG, maxLimit: 100 }
  );

  let resolvedCabangId = cabangIdUser;
  if (!resolvedCabangId) {
    const fallback = await prisma.cabang.findFirst({
      where: { isActive: true },
      orderBy: { kodeCabang: "asc" },
      select: { id: true },
    });
    resolvedCabangId = fallback?.id ?? null;
  }

  const [surveiUlang, opsi] = await Promise.all([
    resolvedCabangId
      ? getDaftarSurveiUlangCabang(
          resolvedCabangId,
          filter,
          pageParam,
          new Date(),
          limitParam
        )
      : Promise.resolve({
          rows: [],
          isPeriodeNovember: true,
          tahunPeriode: new Date().getFullYear(),
          labelPeriodeBerikutnya: `Tahun ${new Date().getFullYear()}`,
          totalItems: 0,
          totalPerluSurveiTanpaProses: 0,
          totalWajibSurvei: 0,
          totalSedangDiproses: 0,
          totalDraftSiapAjukan: 0,
          halaman: 1,
          jumlahHalaman: 1,
        }),
    getOpsiFilterKatalog(),
  ]);

  const qs = queryTanpaPage(sp);
  const adaFilterAktif = ["q", "kelompok", "divisi", "kategori", "status"].some(
    (k) => qs.has(k)
  );
  const hrefHalaman = (n: number) => {
    const p = new URLSearchParams(qs);
    if (limitParam !== UKURAN_HALAMAN_KATALOG) p.set("limit", String(limitParam));
    if (n > 1) p.set("page", String(n));
    return `/bm-manager/survei-tahunan${p.size ? `?${p}` : ""}`;
  };
  const nomorAwal = (surveiUlang.halaman - 1) * limitParam + 1;

  return (
    <>
      {/* 3 Kartu Metrik Solid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl border-2 border-[#ED1C24] p-4 bg-white shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Total Survei Tahunan
            </span>
            <span className="px-2 py-0.5 rounded bg-[#ED1C24] text-white text-[10px] font-black uppercase">
              {surveiUlang.tahunPeriode}
            </span>
          </div>
          <span className="mt-1 text-2xl font-black font-mono tabular-nums text-[#ED1C24] block">
            {surveiUlang.totalWajibSurvei.toLocaleString("id-ID")}
          </span>
        </div>

        <div className="rounded-2xl border-2 border-emerald-600 p-4 bg-white shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Draft Siap Ajukan
            </span>
            <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-black uppercase">
              SIAP
            </span>
          </div>
          <span className="mt-1 text-2xl font-black font-mono tabular-nums text-emerald-700 block">
            {surveiUlang.totalDraftSiapAjukan.toLocaleString("id-ID")}
          </span>
        </div>

        <div className="rounded-2xl border-2 border-[#005BAC] p-4 bg-white shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Sedang Diproses
            </span>
            <span className="px-2 py-0.5 rounded bg-[#005BAC] text-white text-[10px] font-black uppercase">
              PROSES
            </span>
          </div>
          <span className="mt-1 text-2xl font-black font-mono tabular-nums text-[#005BAC] block">
            {surveiUlang.totalSedangDiproses.toLocaleString("id-ID")}
          </span>
        </div>
      </div>

      <section className="bg-white rounded-2xl border-2 border-slate-300 overflow-hidden shadow-2xs">
        <div className="px-4 py-3 bg-slate-50 border-b-2 border-slate-200">
          <FilterKatalog
            opsi={opsi}
            tampilFilterCabang={false}
            tampilFilterOverride={false}
            tampilStatusCabangSaya={false}
          />
        </div>

        {surveiUlang.rows.length === 0 ? (
          <div className="py-14 text-center px-4">
            <CalendarClock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-bold text-slate-800">
              {adaFilterAktif
                ? "Tidak ada item yang cocok dengan filter"
                : `Semua item sudah diperbarui untuk tahun ${surveiUlang.tahunPeriode}`}
            </p>
            <p className="text-xs text-slate-500 font-medium mt-1">
              {adaFilterAktif
                ? "Ubah kata kunci atau reset filter untuk melihat daftar survei tahunan."
                : "Seluruh item aktif cabang sudah memiliki harga rilis pada tahun berjalan."}
            </p>
          </div>
        ) : (
          <SurveiUlangTahunanClient
            rows={surveiUlang.rows}
            nomorAwal={nomorAwal}
            tahunPeriode={surveiUlang.tahunPeriode}
            totalWajibSurvei={surveiUlang.totalWajibSurvei}
            totalSedangDiproses={surveiUlang.totalSedangDiproses}
          />
        )}

        {surveiUlang.jumlahHalaman > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t-2 border-slate-200 bg-slate-50 text-xs text-slate-700 font-semibold">
            <span>
              Menampilkan {nomorAwal}–{nomorAwal + surveiUlang.rows.length - 1}{" "}
              dari {surveiUlang.totalItems} slot harga
            </span>
            <div className="flex items-center gap-2">
              {surveiUlang.halaman > 1 ? (
                <Link
                  href={hrefHalaman(surveiUlang.halaman - 1)}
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
              <span className="px-2 font-mono font-bold text-slate-900">
                {surveiUlang.halaman} / {surveiUlang.jumlahHalaman}
              </span>
              {surveiUlang.halaman < surveiUlang.jumlahHalaman ? (
                <Link
                  href={hrefHalaman(surveiUlang.halaman + 1)}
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
    </>
  );
}

export default async function SurveiTahunanBmPage({
  searchParams,
}: {
  searchParams: Promise<SP>;
}) {
  const user = await requireRolePage(["BM_MANAGER", "PP_MANAGER"]);
  const sp = await searchParams;
  const cleanCabangName = (user.namaCabang || "Cabang").replace(
    /^Cabang\s+/i,
    ""
  );
  const suspenseKey = JSON.stringify(sp);

  return (
    <AppLayoutShell
      user={user}
      breadcrumbs={[
        { label: "B&M Manager", href: "/bm-manager" },
        { label: "Survei Tahunan" },
      ]}
    >
      <div className="space-y-5">
        <HeaderHalaman
          icon={CalendarClock}
          judul={`Survei Tahunan (Cabang ${cleanCabangName})`}
          deskripsi={`Isi survei harga 3–10 toko, simpan sebagai draft, lalu ajukan langsung ke S&B Specialist.`}
        />
        <Suspense key={suspenseKey} fallback={<MetricsAndTableSkeleton />}>
          <SurveiTahunanContent cabangIdUser={user.cabangId} sp={sp} />
        </Suspense>
      </div>
    </AppLayoutShell>
  );
}
