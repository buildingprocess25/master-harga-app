import { NextRequest, NextResponse } from "next/server";
import { requireRoleAction } from "@/lib/auth/require-role";
import { getCabangWewenang } from "@/lib/services/kuorum-service";
import { getDetailRiwayatHarga } from "@/lib/services/riwayat-harga-service";
import { parsePaginationParams } from "@/lib/pagination";
import type { EntitasRiwayatHargaKey } from "@/lib/riwayat-harga-util";
import { DomainError } from "@/lib/services/transisi-tiket";
import type { RoleUser } from "@/types";

const ALLOWED_ROLES: RoleUser[] = ["SB_SPECIALIST", "REGIONAL_MANAGER", "ADMIN"];
const VALID_ENTITAS: EntitasRiwayatHargaKey[] = [
  "MASTER_KOEFISIEN",
  "HARGA_KOEFISIEN_CABANG",
  "HARGA_CABANG",
  "HARGA_WILAYAH",
];

/**
 * GET /api/riwayat-harga?entitas=MASTER_KOEFISIEN|HARGA_CABANG|HARGA_WILAYAH&id=<targetId>
 */
export async function GET(request: NextRequest) {
  try {
    const user = await requireRoleAction(ALLOWED_ROLES);
    const sp = request.nextUrl.searchParams;
    const entitasRaw = sp.get("entitas")?.trim().toUpperCase() ?? "";
    const targetId = sp.get("id")?.trim() ?? "";

    if (!VALID_ENTITAS.includes(entitasRaw as EntitasRiwayatHargaKey)) {
      return NextResponse.json(
        { success: false, message: "Parameter entitas riwayat harga tidak valid." },
        { status: 400 }
      );
    }
    if (!targetId) {
      return NextResponse.json(
        { success: false, message: "Parameter id target wajib diisi." },
        { status: 400 }
      );
    }

    let allowedCabangIds: string[] | undefined;
    if (user.role === "REGIONAL_MANAGER") {
      const wewenang = await getCabangWewenang(user.id, user.role);
      allowedCabangIds = wewenang === "SEMUA" ? undefined : wewenang;
    }

    const { page, limit } = parsePaginationParams(sp, {
      defaultLimit: 20,
      maxLimit: 100,
    });

    const data = await getDetailRiwayatHarga({
      entitas: entitasRaw as EntitasRiwayatHargaKey,
      targetId,
      allowedCabangIds,
      page,
      limit,
    });

    return NextResponse.json({ success: true, data });
  } catch (error) {
    if (error instanceof DomainError) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: error.status }
      );
    }
    console.error("GET /api/riwayat-harga Error:", error);
    return NextResponse.json(
      { success: false, message: "Gagal memuat riwayat perubahan harga." },
      { status: 500 }
    );
  }
}
