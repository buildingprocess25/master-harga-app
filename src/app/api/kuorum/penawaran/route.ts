import { NextRequest, NextResponse } from "next/server";
import { getPenawaranKontraktorPaginated } from "@/lib/services/kuorum-service";
import { parsePaginationParams } from "@/lib/pagination";
import { errorResponse, requireRole } from "../_lib/guard";

/**
 * GET /api/kuorum/penawaran?tab=perlu-respon|riwayat&q=...&page=1&limit=25
 * Daftar penawaran harga untuk PT rekanan yang sedang login (isolasi per kontraktorId).
 */
export async function GET(request?: NextRequest) {
  const guard = await requireRole(["KONTRAKTOR"]);
  if (!guard.ok) return guard.response;

  if (!guard.user.kontraktorId) {
    return NextResponse.json(
      { success: false, message: "Akun rekanan belum terhubung ke data PT Kontraktor." },
      { status: 403 }
    );
  }

  try {
    const sp = request?.nextUrl?.searchParams ?? new URLSearchParams();
    const { page, limit } = parsePaginationParams(sp);
    const tab = sp.get("tab") === "riwayat" ? "riwayat" : "perlu-respon";
    const query = sp.get("q")?.trim() || "";

    const result = await getPenawaranKontraktorPaginated({
      kontraktorId: guard.user.kontraktorId,
      tab,
      query,
      page,
      limit,
    });

    return NextResponse.json({
      success: true,
      data: result.items,
      pagination: {
        page: result.pagination.page,
        limit: result.pagination.limit,
        total: result.pagination.total,
        totalPages: result.pagination.totalPages,
      },
      counts: result.counts,
    });
  } catch (error) {
    return errorResponse(error, "Kuorum Penawaran Error");
  }
}
