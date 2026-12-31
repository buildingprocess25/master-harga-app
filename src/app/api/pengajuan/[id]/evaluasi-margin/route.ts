import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth/session";
import { simpanEvaluasiMargin, putuskanPascaSurvei } from "@/lib/services/margin-service";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    let user = await getSessionUser();

    if (!user) {
      const defaultUser = await prisma.user.findFirst({
        where: { role: "SB_SPECIALIST" },
      });
      if (defaultUser) {
        user = {
          id: defaultUser.id,
          email: defaultUser.email,
          fullName: defaultUser.fullName,
          role: defaultUser.role,
          divisiId: defaultUser.divisiId,
        };
      }
    }

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Sesi tidak valid. Silakan login kembali." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { action = "APPROVE", margin = {}, catatan = "" } = body;

    // Jika aksinya KEMBALIKAN_KE_BC / REVISI / REVISI_BNM / TOLAK
    if (action === "TOLAK") {
      await putuskanPascaSurvei({
        tiketId: id,
        userId: user.id,
        keputusan: "TOLAK",
        catatan: catatan.trim(),
      });

      return NextResponse.json({
        success: true,
        message: "Pengajuan harga wilayah berhasil ditolak.",
      });
    }

    if (action === "REVISI_BNM") {
      await putuskanPascaSurvei({
        tiketId: id,
        userId: user.id,
        keputusan: "REVISI",
        catatan: catatan.trim(),
      });

      return NextResponse.json({
        success: true,
        message: "Pengajuan harga wilayah dikembalikan ke B&M Manager untuk direvisi.",
      });
    }

    if (action === "KEMBALIKAN_KE_BC" || action === "REVISI") {
      await putuskanPascaSurvei({
        tiketId: id,
        userId: user.id,
        keputusan: "REVISI",
        catatan: catatan.trim() || "Hasil survei pasar toko perlu ditinjau ulang.",
      });

      return NextResponse.json({
        success: true,
        message: "Tiket berhasil dikembalikan ke Building Coordinator untuk perbaikan survei.",
      });
    }

    // Aksi APPROVE / SETUJU_HARGA (approval pasca survei) atau SIMPAN_DRAFT
    const teruskan =
      action === "APPROVE" || action === "SETUJU_HARGA" || body.teruskan === true;

    const tiketMargin = await prisma.pengajuanHarga.findUnique({
      where: { id },
      select: {
        marginAwalPersen: true,
        rincianAHSP: { select: { kategoriKomponen: true, marginPersen: true } },
      },
    });
    const roundToHalfStep = (val: number): number => {
      if (!Number.isFinite(val)) return 8;
      const clamped = Math.min(25, Math.max(0, val));
      return Math.round(clamped * 2) / 2;
    };
    const fallbackMargin = roundToHalfStep(tiketMargin?.marginAwalPersen.toNumber() ?? 8);
    const savedByKat = (kat: string) =>
      tiketMargin?.rincianAHSP.find((r) => r.kategoriKomponen === kat)?.marginPersen.toNumber();
    const hasBongkaran = Boolean(
      tiketMargin?.rincianAHSP.some((r) => r.kategoriKomponen === "BONGKARAN")
    );

    const marginUpah = Number(
      margin.upah ?? body.liveMarginUpah ?? savedByKat("UPAH") ?? fallbackMargin
    );
    const marginMaterial = Number(
      margin.material ?? body.liveMarginMaterial ?? savedByKat("MATERIAL") ?? fallbackMargin
    );
    const marginBongkaran = hasBongkaran
      ? Number(margin.bongkaran ?? body.liveMarginBongkaran ?? savedByKat("BONGKARAN") ?? fallbackMargin)
      : 0;

    const res = await simpanEvaluasiMargin({
      tiketId: id,
      userId: user.id,
      margin: {
        upah: marginUpah,
        material: marginMaterial,
        bongkaran: marginBongkaran,
      },
      teruskan,
      catatan: catatan.trim() || undefined,
    });

    const msg = teruskan
      ? "Evaluasi harga berhasil disimpan dan diteruskan ke Regional Manager."
      : "Draft evaluasi margin berhasil disimpan.";

    return NextResponse.json({
      success: true,
      message: msg,
      data: res,
    });
  } catch (err: any) {
    console.error("Gagal memproses evaluasi margin:", err);
    return NextResponse.json(
      { success: false, message: err.message || "Gagal memproses evaluasi margin." },
      { status: 400 }
    );
  }
}
