import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth/session";
import { cariKoefisien, buatKoefisienBaru } from "@/lib/services/ahsp-service";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const divisiId = searchParams.get("divisiId");
    const cabangId = searchParams.get("cabangId") || undefined;
    const kategori = searchParams.get("kategori") || undefined;
    const q = searchParams.get("q") || undefined;

    if (!divisiId) {
      // Jika divisiId tidak diberikan, coba ambil dari divisi pertama atau query semua
      const all = await prisma.masterKoefisien.findMany({
        where: {
          isActive: true,
          ...(kategori ? { kategoriKomponen: kategori } : {}),
          ...(q ? { namaKomponen: { contains: q, mode: "insensitive" } } : {}),
        },
        ...(cabangId
          ? {
              include: {
                hargaPerCabang: {
                  where: { cabangId },
                  select: { hargaAcuan: true },
                  take: 1,
                },
              },
            }
          : {}),
        orderBy: [{ kategoriKomponen: "asc" }, { namaKomponen: "asc" }],
        take: 300,
      });

      return NextResponse.json({
        success: true,
        data: all.map((k) => {
          const hargaCabang =
            "hargaPerCabang" in k && Array.isArray(k.hargaPerCabang)
              ? k.hargaPerCabang[0]?.hargaAcuan
              : null;
          return {
            id: k.id,
            divisiId: k.divisiId,
            kategori: k.kategoriKomponen,
            namaKomponen: k.namaKomponen,
            satuan: k.satuan,
            nilaiKoefisienDefault: Number(k.nilaiKoefisienDefault),
            hargaAcuanDefault: hargaCabang
              ? Number(hargaCabang)
              : k.hargaAcuanDefault
                ? Number(k.hargaAcuanDefault)
                : null,
            wajibSurveiToko: k.wajibSurveiToko,
          };
        }),
      });
    }

    const items = await cariKoefisien({ divisiId, kategori, q, cabangId });
    return NextResponse.json({ success: true, data: items });
  } catch (err: any) {
    console.error("Gagal memuat master koefisien:", err);
    return NextResponse.json(
      { success: false, message: err.message || "Gagal memuat pustaka koefisien." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser();
    const body = await request.json();

    const {
      divisiId,
      kategori,
      namaKomponen,
      satuan,
      nilaiKoefisienDefault,
      hargaAcuanDefault,
      wajibSurveiToko,
      kategoriMaterial,
      subKategori,
      itemMaterial,
      merek,
      spesifikasi,
      cakupanWilayah,
    } = body;

    if (!divisiId || !kategori || (!namaKomponen && !itemMaterial) || !satuan) {
      return NextResponse.json(
        { success: false, message: "Semua kolom wajib diisi dengan lengkap." },
        { status: 400 }
      );
    }

    const baru = await buatKoefisienBaru({
      divisiId,
      kategori,
      namaKomponen: String(namaKomponen ?? ""),
      satuan,
      nilaiKoefisienDefault: Number(nilaiKoefisienDefault) || 1,
      hargaAcuanDefault: hargaAcuanDefault !== null && hargaAcuanDefault !== undefined ? Number(hargaAcuanDefault) : null,
      wajibSurveiToko: Boolean(wajibSurveiToko),
      ...(itemMaterial !== undefined
        ? {
            kategoriMaterial: typeof kategoriMaterial === "string" ? kategoriMaterial : null,
            subKategori: typeof subKategori === "string" ? subKategori : null,
            itemMaterial: typeof itemMaterial === "string" ? itemMaterial : null,
            merek: typeof merek === "string" ? merek : null,
            spesifikasi: typeof spesifikasi === "string" ? spesifikasi : null,
            cakupanWilayah: typeof cakupanWilayah === "string" ? cakupanWilayah : null,
          }
        : {}),
    });

    return NextResponse.json({
      success: true,
      message: `Komponen "${namaKomponen}" berhasil ditambahkan ke pustaka.`,
      data: baru,
    });
  } catch (err: any) {
    console.error("Gagal menambah koefisien baru:", err);
    return NextResponse.json(
      { success: false, message: err.message || "Gagal menambah koefisien baru." },
      { status: 400 }
    );
  }
}
