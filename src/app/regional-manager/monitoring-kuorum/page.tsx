import Link from "next/link";
import { ChevronLeft, ChevronRight, Inbox, Timer } from "lucide-react";
import prisma from "@/lib/prisma";
import { AppLayoutShell } from "@/components/global";
import { HeaderHalaman } from "@/components/pengajuan/HeaderHalaman";
import { SlaCountdown } from "@/components/kuorum/SlaCountdown";
import { requireRolePage } from "@/lib/auth/require-role";
import { paginateArray, parsePaginationParams } from "@/lib/pagination";
import {
  evaluasiJikaKedaluwarsa,
  getRingkasanKuorum,
} from "@/lib/services/kuorum-service";
import { getAntreanPengajuan } from "@/lib/services/pengajuan-service";
import { cn, formatRupiah } from "@/lib/utils";

/**
 * Pemantauan kuorum rekanan yang sedang berjalan di cabang wewenang Regional Manager.
 * Putaran yang SLA-nya lewat ditutup lebih dulu agar daftar hanya berisi voting aktif.
 */
export default async function MonitoringKuorumPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; limit?: string }>;
}) {
  const user = await requireRolePage(["REGIONAL_MANAGER"]);
  const sp = await searchParams;
  const { page, limit } = parsePaginationParams(
    { page: sp.page, limit: sp.limit },
    { defaultLimit: 25, maxLimit: 100 }
  );

  let tiket = await getAntreanPengajuan(user, { statuses: ["PENDING_KONTRAKTOR"] });
  if (tiket.length > 0) {
    const expiredTickets = await prisma.pengajuanHarga.findMany({
      where: {
        id: { in: tiket.map((t) => t.id) },
        deadlineVoting: { lt: new Date() },
      },
      select: { id: true },
    });
    if (expiredTickets.length > 0) {
      for (const et of expiredTickets) {
        await evaluasiJikaKedaluwarsa(et.id);
      }
      tiket = await getAntreanPengajuan(user, { statuses: ["PENDING_KONTRAKTOR"] });
    }
  }

  const { items: tiketPage, meta: pageMeta } = paginateArray(tiket, page, limit);
  const ringkasan = await Promise.all(
    tiketPage.map((t) => getRingkasanKuorum(t.id))
  );
  const peta = new Map(ringkasan.map((r) => [r.tiketId, r]));

  const buildPageHref = (nextPage: number) => {
    const p = new URLSearchParams();
    if (limit !== 25) p.set("limit", String(limit));
    if (nextPage > 1) p.set("page", String(nextPage));
    return `/regional-manager/monitoring-kuorum${p.size ? `?${p.toString()}` : ""}`;
  };

  return (
    <AppLayoutShell
      user={user}
      breadcrumbs={[
        { label: "Regional Manager", href: "/regional-manager" },
        { label: "Penawaran Kontraktor" },
      ]}
    >
      <HeaderHalaman
        icon={Timer}
        judul="Penawaran Kontraktor"
        deskripsi="Status penawaran harga ke kontraktor cabang."
      />

      <section className="bg-white border-2 border-slate-300 rounded-2xl overflow-hidden shadow-2xs">
        {tiketPage.length === 0 ? (
          <div className="py-14 text-center">
            <Inbox className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-700">
              Belum ada penawaran yang sedang berjalan
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Pengajuan yang telah Anda setujui akan tampil di sini.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100 text-slate-700 font-bold text-[11px] uppercase tracking-wide border-b-2 border-slate-200">
                <tr>
                  <th className="py-2.5 pl-4 pr-2">Item &amp; Cabang</th>
                  <th className="py-2.5 px-2 text-right">Harga Penawaran</th>
                  <th className="py-2.5 px-2 min-w-40">Progres Voting</th>
                  <th className="py-2.5 px-2">Batas Waktu</th>
                  <th className="py-2.5 pl-2 pr-4" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {tiketPage.map((t) => {
                  const r = peta.get(t.id);
                  const total = r?.totalDiundang ?? 0;
                  const setuju = r?.jumlahSetuju ?? 0;
                  const tolak =
                    r?.votingKontraktorList.filter((v) => v.statusVote === "TOLAK")
                      .length ?? 0;
                  const menunggu =
                    r?.votingKontraktorList.filter((v) => v.statusVote === "MENUNGGU")
                      .length ?? 0;
                  const persen = total > 0 ? Math.round((setuju / total) * 100) : 0;
                  return (
                    <tr key={t.id} className="align-top hover:bg-slate-50">
                      <td className="py-3 pl-4 pr-2 min-w-48">
                        <div className="font-mono text-[11px] text-slate-500">
                          {t.nomorTiket}
                          {r?.putaran && r.putaran > 1 && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-purple-700 text-white font-sans font-bold text-[10px]">
                              Putaran {r.putaran}
                            </span>
                          )}
                        </div>
                        <div className="font-semibold text-slate-900 mt-0.5">
                          {t.namaItem}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          <span className="font-medium text-slate-700">
                            {t.namaCabang}
                          </span>{" "}
                          · {t.namaDivisi}
                        </div>
                      </td>
                      <td className="py-3 px-2 text-right whitespace-nowrap font-mono font-bold tabular-nums text-slate-900">
                        {formatRupiah(t.hargaDitetapkanSNB)}
                      </td>
                      <td className="py-3 px-2">
                        <div className="flex justify-between text-[11px] font-semibold mb-1">
                          <span
                            className={
                              r?.kuorumTerpenuhi
                                ? "text-emerald-700"
                                : "text-slate-700"
                            }
                          >
                            {setuju}/{total} setuju (target {r?.targetKuorum ?? "-"})
                          </span>
                          <span className="text-slate-500">{persen}%</span>
                        </div>
                        <div
                          className="w-full bg-slate-200 rounded-full h-2 overflow-hidden"
                          role="progressbar"
                          aria-valuenow={persen}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label={`Progres kuorum ${t.nomorTiket}`}
                        >
                          <div
                            className={cn(
                              "h-2 rounded-full",
                              r?.kuorumTerpenuhi ? "bg-emerald-600" : "bg-[#FFD100]"
                            )}
                            style={{ width: `${persen}%` }}
                          />
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1">
                          {tolak} tolak · {menunggu} menunggu
                        </div>
                      </td>
                      <td className="py-3 px-2">
                        {r?.deadlineVoting ? (
                          <SlaCountdown deadline={r.deadlineVoting} />
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="py-3 pl-2 pr-4 text-right">
                        <Link
                          href={`/regional-manager/${t.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border-2 border-slate-300 bg-white text-[11px] font-bold text-slate-700 hover:border-[#005BAC] hover:text-[#005BAC] whitespace-nowrap"
                        >
                          Detail <ChevronRight className="w-3.5 h-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {pageMeta.total > 0 && (
          <div className="px-4 py-3 border-t-2 border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-700 font-semibold">
            <span>
              Menampilkan{" "}
              <span className="font-mono font-bold text-slate-900">
                {pageMeta.startRow.toLocaleString("id-ID")}
              </span>
              –
              <span className="font-mono font-bold text-slate-900">
                {pageMeta.endRow.toLocaleString("id-ID")}
              </span>{" "}
              dari{" "}
              <span className="font-mono font-bold text-slate-900">
                {pageMeta.total.toLocaleString("id-ID")}
              </span>{" "}
              penawaran
            </span>
            <div className="flex items-center gap-2">
              {pageMeta.page > 1 ? (
                <Link
                  href={buildPageHref(pageMeta.page - 1)}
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
                {pageMeta.page} / {pageMeta.totalPages}
              </span>
              {pageMeta.page < pageMeta.totalPages ? (
                <Link
                  href={buildPageHref(pageMeta.page + 1)}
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
    </AppLayoutShell>
  );
}
