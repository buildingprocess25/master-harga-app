import { Suspense } from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft } from "lucide-react";
import prisma from "@/lib/prisma";
import { AppLayoutShell, DetailPengajuanSkeleton } from "@/components/global";
import { DetailSurveiTahunanClient } from "@/components/bm-manager/DetailSurveiTahunanClient";
import { requireRolePage } from "@/lib/auth/require-role";
import { getTemplateSurveiTahunan } from "@/lib/services/survei-tahunan-service";

type SP = Record<string, string | string[] | undefined>;

async function DetailSurveiTahunanContent({
  cabangIdUser,
  id,
  masterHargaWilayahId,
}: {
  cabangIdUser: string | null | undefined;
  id: string;
  masterHargaWilayahId: string | null;
}) {
  let resolvedCabangId = cabangIdUser;
  if (!resolvedCabangId) {
    const fallback = await prisma.cabang.findFirst({
      where: { isActive: true },
      orderBy: { kodeCabang: "asc" },
      select: { id: true },
    });
    resolvedCabangId = fallback?.id ?? null;
  }

  let template = null;
  let errorMsg = "";

  if (!resolvedCabangId) {
    errorMsg = "Cabang pengguna tidak ditemukan.";
  } else {
    try {
      template = await getTemplateSurveiTahunan({
        cabangId: resolvedCabangId,
        cakupanHarga: masterHargaWilayahId ? "KHUSUS_WILAYAH" : "INDUK_CABANG",
        masterHargaCabangId: id,
        masterHargaWilayahId,
      });
    } catch (err) {
      errorMsg =
        err instanceof Error
          ? err.message
          : "Data item survei tahunan tidak ditemukan.";
    }
  }

  if (!template) {
    return (
      <div className="bg-white border-2 border-slate-300 rounded-2xl p-10 text-center space-y-4 max-w-lg mx-auto">
        <div className="w-12 h-12 rounded-xl bg-[#ED1C24] text-white flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-black text-slate-900">
            Item Tidak Ditemukan
          </h2>
          <p className="text-xs font-medium text-slate-600">{errorMsg}</p>
        </div>
        <Link
          href="/bm-manager/survei-tahunan"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#005BAC] text-white text-xs font-bold"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Kembali ke Survei Tahunan
        </Link>
      </div>
    );
  }

  return <DetailSurveiTahunanClient template={template} />;
}

export default async function DetailSurveiTahunanPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SP>;
}) {
  const user = await requireRolePage(["BM_MANAGER", "PP_MANAGER"]);
  const { id } = await params;
  const sp = await searchParams;
  const wilayahParam = Array.isArray(sp.wilayah) ? sp.wilayah[0] : sp.wilayah;
  const masterHargaWilayahId = wilayahParam?.trim() || null;

  return (
    <AppLayoutShell
      user={user}
      breadcrumbs={[
        { label: "B&M Manager", href: "/bm-manager" },
        { label: "Survei Tahunan", href: "/bm-manager/survei-tahunan" },
        { label: "Detail" },
      ]}
    >
      <Suspense
        key={`${id}:${masterHargaWilayahId ?? "INDUK"}`}
        fallback={<DetailPengajuanSkeleton />}
      >
        <DetailSurveiTahunanContent
          cabangIdUser={user.cabangId}
          id={id}
          masterHargaWilayahId={masterHargaWilayahId}
        />
      </Suspense>
    </AppLayoutShell>
  );
}
