import { describe, expect, it } from "vitest";
import {
  evaluasiSurveiNovember,
  getInfoPeriodeSurveiNovember,
} from "@/lib/survei-tahunan";

describe("survei ulang tahunan (terbuka sepanjang tahun + wajib semua item mulai 1 November)", () => {
  it("aktif sepanjang tahun (Jan–Des) berdasarkan tahun berjalan", () => {
    const april = getInfoPeriodeSurveiNovember(new Date("2026-04-15T08:00:00Z"));
    expect(april.aktif).toBe(true);
    expect(april.tahun).toBe(2026);
    expect(april.labelPeriodeBerikutnya).toBe("Tahun 2026");

    const desember = getInfoPeriodeSurveiNovember(new Date("2026-12-28T03:00:00Z"));
    expect(desember.aktif).toBe(true);
    expect(desember.tahun).toBe(2026);
  });

  it("pada bulan November & Desember mewajibkan semua item dengan berlakuSejak sebelum 1 November tahun berjalan", () => {
    for (const nowIso of ["2026-11-10T03:00:00Z", "2026-12-28T03:00:00Z"]) {
      const sekarang = new Date(nowIso);

      // Rilis tahun lalu -> wajib survei ulang
      const rilis2025 = evaluasiSurveiNovember(new Date("2025-11-01T00:00:00Z"), sekarang);
      expect(rilis2025.statusPeriode).toBe("WAJIB_SURVEI_NOVEMBER");
      expect(rilis2025.perluSurveiUlang).toBe(true);

      // Rilis tahun berjalan tapi sebelum 1 November -> tetap wajib survei ulang mulai Nov
      const rilisOkt2026 = evaluasiSurveiNovember(new Date("2026-10-20T00:00:00Z"), sekarang);
      expect(rilisOkt2026.statusPeriode).toBe("WAJIB_SURVEI_NOVEMBER");
      expect(rilisOkt2026.perluSurveiUlang).toBe(true);

      // Sudah diperbarui per 1 November / Desember tahun berjalan -> selesai
      const rilisNov2026 = evaluasiSurveiNovember(new Date("2026-11-01T00:00:00Z"), sekarang);
      expect(rilisNov2026.statusPeriode).toBe("SUDAH_PERIODE_INI");
      expect(rilisNov2026.perluSurveiUlang).toBe(false);

      const rilisDes2026 = evaluasiSurveiNovember(new Date("2026-12-01T00:00:00Z"), sekarang);
      expect(rilisDes2026.statusPeriode).toBe("SUDAH_PERIODE_INI");
      expect(rilisDes2026.perluSurveiUlang).toBe(false);
    }
  });

  it("pada bulan Januari–Oktober hanya mewajibkan item dengan berlakuSejak di tahun sebelumnya", () => {
    const april = new Date("2026-04-15T08:00:00Z");

    const rilis2025 = evaluasiSurveiNovember(new Date("2025-11-01T00:00:00Z"), april);
    expect(rilis2025.statusPeriode).toBe("WAJIB_SURVEI_NOVEMBER");
    expect(rilis2025.perluSurveiUlang).toBe(true);

    const rilisFeb2026 = evaluasiSurveiNovember(new Date("2026-02-10T00:00:00Z"), april);
    expect(rilisFeb2026.statusPeriode).toBe("SUDAH_PERIODE_INI");
    expect(rilisFeb2026.perluSurveiUlang).toBe(false);
  });

  it("menghitung batas 1 November berdasarkan kalender Asia/Jakarta (UTC+7)", () => {
    const sekarang = new Date("2026-11-25T08:00:00Z");

    // 2026-10-31T17:30:00Z = 2026-11-01 00:30 WIB -> sudah masuk November 2026
    const masukNovWib = evaluasiSurveiNovember(new Date("2026-10-31T17:30:00Z"), sekarang);
    expect(masukNovWib.statusPeriode).toBe("SUDAH_PERIODE_INI");
    expect(masukNovWib.perluSurveiUlang).toBe(false);

    // 2026-10-31T16:30:00Z = 2026-10-31 23:30 WIB -> masih Oktober 2026
    const masihOktWib = evaluasiSurveiNovember(new Date("2026-10-31T16:30:00Z"), sekarang);
    expect(masihOktWib.statusPeriode).toBe("WAJIB_SURVEI_NOVEMBER");
    expect(masihOktWib.perluSurveiUlang).toBe(true);
  });
});
