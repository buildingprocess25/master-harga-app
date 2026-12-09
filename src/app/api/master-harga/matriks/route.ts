import { NextRequest, NextResponse } from "next/server";
import { requireRoleAction } from "@/lib/auth/require-role";
import { getCabangWewenang } from "@/lib/services/kuorum-service";
import {
  getMatriksHargaPerCabang,
  UKURAN_HALAMAN_MATRIKS,
} from "@/lib/services/master-harga-service";
import { DomainError } from "@/lib/services/transisi-tiket";
import type { RoleUser } from "@/types";

const ROLE_MATRIKS: RoleUser[] = ["SB_SPECIALIST", "REGIONAL_MANAGER", "ADMIN"];

function parseCabangIdsParam(sp: URLSearchParams): string[] | undefined {
  const values = sp
    .getAll("cabangIds")
    .flatMap((v) => v.split(","))
    .map((s) => s.trim())
    .filter(Boolean);
  return values.length > 0 ? Array.from(new Set(values)) : undefined;
}

/**
 * GET /api/master-harga/matriks
 * Mengembalikan data matriks perbandingan harga per cabang (baris = Item Pekerjaan, kolom = Cabang).
 * Regional Manager otomatis dibatasi ke cabang wewenang dan tidak menerima margin.
 */
export async function GET(request: NextRequest) {
  try {
    const user = await requireRoleAction(ROLE_MATRIKS);
    const sp = request.nextUrl.searchParams;

    let allowedCabangIds: string[] | undefined;
    if (user.role === "REGIONAL_MANAGER") {
      const wewenang = await getCabangWewenang(user.id, user.role);
      allowedCabangIds = wewenang === "SEMUA" ? undefined : wewenang;
    }

    const kelRaw = sp.get("kelompok")?.trim().toUpperCase();
    const kelompok = kelRaw === "SIP" || kelRaw === "ME" ? kelRaw : undefined;
    const page = Math.max(1, Number(sp.get("page")) || 1);
    const pageSize = Math.max(
      1,
      Math.min(100, Number(sp.get("pageSize")) || UKURAN_HALAMAN_MATRIKS)
    );

    const data = await getMatriksHargaPerCabang(
      {
        divisiId: sp.get("divisi")?.trim() || undefined,
        regional: sp.get("regional")?.trim() || undefined,
        cabangIds: parseCabangIdsParam(sp),
        allowedCabangIds,
        kelompok,
        kategori: sp.get("kategori")?.trim() || undefined,
        q: sp.get("q")?.trim() || undefined,
        hanyaOverride: sp.get("override") === "1",
        includeMargin: user.role === "SB_SPECIALIST" || user.role === "ADMIN",
      },
      page,
      pageSize
    );

    return NextResponse.json({ success: true, data });
  } catch (error) {
    if (error instanceof DomainError) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: error.status }
      );
    }
    console.error("GET /api/master-harga/matriks Error:", error);
    return NextResponse.json(
      { success: false, message: "Gagal memuat data matriks harga cabang." },
      { status: 500 }
    );
  }
}
