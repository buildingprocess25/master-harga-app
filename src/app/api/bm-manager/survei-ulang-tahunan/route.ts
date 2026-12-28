import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireRoleAction } from "@/lib/auth/require-role";
import { DomainError } from "@/lib/services/transisi-tiket";
import {
  ajukanSurveiUlangTahunanMassal,
  getTemplateSurveiTahunan,
  simpanDraftSurveiTahunan,
  type SlotSurveiUlangInput,
} from "@/lib/services/survei-tahunan-service";
import type { InputHargaKomponenWilayah } from "@/lib/wilayah-ahsp";

async function resolveCabangBm(cabangIdUser: string | null | undefined) {
  if (cabangIdUser) return cabangIdUser;
  const fallback = await prisma.cabang.findFirst({
    where: { isActive: true },
    orderBy: { kodeCabang: "asc" },
    select: { id: true },
  });
  return fallback?.id ?? null;
}

export async function GET(request: NextRequest) {
  try {
    const user = await requireRoleAction(["BM_MANAGER", "PP_MANAGER"]);
    const cabangId = await resolveCabangBm(user.cabangId);
    if (!cabangId) {
      return NextResponse.json(
        { success: false, message: "Cabang pengguna tidak ditemukan." },
        { status: 400 }
      );
    }

    const sp = request.nextUrl.searchParams;
    const masterHargaCabangId = sp.get("masterHargaCabangId") || "";
    const cakupanHarga =
      sp.get("cakupanHarga") === "KHUSUS_WILAYAH" ? "KHUSUS_WILAYAH" : "INDUK_CABANG";
    const masterHargaWilayahId = sp.get("masterHargaWilayahId") || null;

    if (!masterHargaCabangId) {
      return NextResponse.json(
        { success: false, message: "Parameter masterHargaCabangId wajib diisi." },
        { status: 400 }
      );
    }

    const data = await getTemplateSurveiTahunan({
      cabangId,
      cakupanHarga,
      masterHargaCabangId,
      masterHargaWilayahId,
    });

    return NextResponse.json({ success: true, data });
  } catch (error: unknown) {
    const status = error instanceof DomainError ? error.status : 500;
    const message =
      error instanceof Error ? error.message : "Gagal memuat template survei tahunan.";
    return NextResponse.json({ success: false, message }, { status });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const user = await requireRoleAction(["BM_MANAGER", "PP_MANAGER"]);
    const cabangId = await resolveCabangBm(user.cabangId);
    if (!cabangId) {
      return NextResponse.json(
        { success: false, message: "Cabang pengguna tidak ditemukan." },
        { status: 400 }
      );
    }

    const body = await request.json().catch(() => null);
    const masterHargaCabangId = String(body?.masterHargaCabangId ?? "").trim();
    if (!masterHargaCabangId) {
      return NextResponse.json(
        { success: false, message: "ID harga cabang wajib diisi." },
        { status: 400 }
      );
    }

    const cakupanHarga =
      body?.cakupanHarga === "KHUSUS_WILAYAH" ? "KHUSUS_WILAYAH" : "INDUK_CABANG";
    const masterHargaWilayahId =
      typeof body?.masterHargaWilayahId === "string" && body.masterHargaWilayahId.trim()
        ? body.masterHargaWilayahId.trim()
        : null;
    const komponenInput = Array.isArray(body?.komponenInput)
      ? (body.komponenInput as InputHargaKomponenWilayah[])
      : [];
    const catatan = typeof body?.catatan === "string" ? body.catatan : undefined;
    const ajukanLangsung = body?.ajukanLangsung === true;

    const result = await simpanDraftSurveiTahunan({
      cabangId,
      pembuatUserId: user.id,
      cakupanHarga,
      masterHargaCabangId,
      masterHargaWilayahId,
      komponenInput,
      catatan,
      ajukanLangsung,
    });

    return NextResponse.json({
      success: true,
      message: ajukanLangsung
        ? `Survei tahunan diajukan ke S&B Specialist (${result.nomorTiket}).`
        : result.siapAjukan
          ? `Draft tersimpan & siap diajukan (${result.nomorTiket}).`
          : `Draft survei tersimpan (${result.materialLengkap}/${result.totalMaterial} komponen lengkap).`,
      data: result,
    });
  } catch (error: unknown) {
    const status = error instanceof DomainError ? error.status : 500;
    const message =
      error instanceof Error ? error.message : "Gagal menyimpan draft survei tahunan.";
    return NextResponse.json({ success: false, message }, { status });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireRoleAction(["BM_MANAGER", "PP_MANAGER"]);
    const cabangId = await resolveCabangBm(user.cabangId);
    if (!cabangId) {
      return NextResponse.json(
        { success: false, message: "Cabang pengguna tidak ditemukan." },
        { status: 400 }
      );
    }

    const body = await request.json().catch(() => null);
    const slots = Array.isArray(body?.slots) ? (body.slots as SlotSurveiUlangInput[]) : [];
    if (slots.length === 0) {
      return NextResponse.json(
        { success: false, message: "Pilih minimal 1 item yang draft surveinya sudah lengkap." },
        { status: 400 }
      );
    }

    const catatan = typeof body?.catatan === "string" ? body.catatan : undefined;
    const result = await ajukanSurveiUlangTahunanMassal({
      cabangId,
      pembuatUserId: user.id,
      catatan,
      slots,
    });

    return NextResponse.json(
      {
        success: true,
        message: `${result.created.length} pengajuan survei tahunan dikirim ke S&B Specialist.`,
        data: result,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    const status = error instanceof DomainError ? error.status : 500;
    const message =
      error instanceof Error ? error.message : "Gagal mengajukan survei tahunan.";
    return NextResponse.json({ success: false, message }, { status });
  }
}
