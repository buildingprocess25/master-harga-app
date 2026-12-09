import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { verifyUserWhitelist } from "@/lib/services/whitelist-service";
import { getCabangWewenang } from "@/lib/services/kuorum-service";
import {
  BATAS_EKSPOR_MATRIKS,
  getMatriksUntukEkspor,
} from "@/lib/services/master-harga-service";
import { bangunCsvMatriks } from "@/lib/matriks-cabang";
import type { RoleUser } from "@/types";

const ROLE_EKSPOR_MATRIKS: RoleUser[] = [
  "SB_SPECIALIST",
  "REGIONAL_MANAGER",
  "ADMIN",
];

function parseCabangIdsParam(sp: URLSearchParams): string[] | undefined {
  const values = sp
    .getAll("cabangIds")
    .flatMap((v) => v.split(","))
    .map((s) => s.trim())
    .filter(Boolean);
  return values.length > 0 ? Array.from(new Set(values)) : undefined;
}

/**
 * GET /master-harga/ekspor-matriks
 * Ekspor matriks perbandingan harga lintas cabang ke CSV UTF-8 BOM berpemisah `;`
 * tanpa menyertakan kolom margin agar aman untuk S&B maupun Regional Manager.
 */
export async function GET(request: NextRequest) {
  const session = await getSessionUser();
  const check = session ? await verifyUserWhitelist(session.email) : null;
  if (
    !check?.isWhitelisted ||
    !check.profile ||
    !ROLE_EKSPOR_MATRIKS.includes(check.profile.role)
  ) {
    return NextResponse.json(
      { success: false, message: "Akses ditolak." },
      { status: 403 }
    );
  }

  const sp = request.nextUrl.searchParams;
  let allowedCabangIds: string[] | undefined;
  if (check.profile.role === "REGIONAL_MANAGER") {
    const wewenang = await getCabangWewenang(
      check.profile.id,
      check.profile.role
    );
    allowedCabangIds = wewenang === "SEMUA" ? undefined : wewenang;
  }

  const kelRaw = sp.get("kelompok")?.trim().toUpperCase();
  const kelompok = kelRaw === "SIP" || kelRaw === "ME" ? kelRaw : undefined;

  const { activeDivisi, columns, rows, terpotong } = await getMatriksUntukEkspor({
    divisiId: sp.get("divisi")?.trim() || undefined,
    regional: sp.get("regional")?.trim() || undefined,
    cabangIds: parseCabangIdsParam(sp),
    allowedCabangIds,
    kelompok,
    kategori: sp.get("kategori")?.trim() || undefined,
    q: sp.get("q")?.trim() || undefined,
    hanyaOverride: sp.get("override") === "1",
  });

  const tampilkanWilayah = sp.get("wilayah") !== "0";

  const csv = bangunCsvMatriks({
    columns,
    rows,
    tampilkanWilayah,
    terpotong,
    batasEkspor: BATAS_EKSPOR_MATRIKS,
  });

  const divisiSlug = (activeDivisi?.kodeDivisi || "SEMUA")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-");
  const tanggal = new Date().toISOString().slice(0, 10);

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="matriks-harga-cabang-${divisiSlug}-${tanggal}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
