import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth/session";
import { buildPaginationMeta, parsePaginationParams } from "@/lib/pagination";

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json(
        { success: false, message: "Sesi tidak valid." },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const divisiId = searchParams.get("divisiId");
    const search = searchParams.get("q")?.trim() || "";
    const { page, limit } = parsePaginationParams(searchParams, {
      defaultLimit: 50,
      maxLimit: 100,
    });

    const where: any = {};
    if (divisiId) {
      where.divisiId = divisiId;
    }

    if (search) {
      where.OR = [
        { namaItem: { contains: search, mode: "insensitive" } },
        { kodeItem: { contains: search, mode: "insensitive" } },
        { merk: { contains: search, mode: "insensitive" } },
        { kategori: { contains: search, mode: "insensitive" } },
      ];
    }

    const total = await prisma.masterItem.count({ where });
    const pagination = buildPaginationMeta(page, limit, total);

    const items = await prisma.masterItem.findMany({
      where,
      orderBy: { kodeItem: "asc" },
      skip: pagination.skip,
      take: pagination.limit,
      include: {
        divisi: {
          select: { kodeDivisi: true, namaDivisi: true },
        },
      },
    });

    return NextResponse.json({
      success: true,
      data: items,
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        total: pagination.total,
        totalPages: pagination.totalPages,
      },
    });
  } catch (error) {
    console.error("GET Master Item Error:", error);
    return NextResponse.json(
      { success: false, message: "Gagal mengambil master item." },
      { status: 500 }
    );
  }
}
