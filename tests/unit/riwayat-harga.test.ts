import { describe, it, expect } from "vitest";
import {
  hitungDeltaPerubahanHarga,
  ringkasRiwayatHarga,
  labelSumberPerubahan,
} from "@/lib/riwayat-harga-util";

describe("Riwayat Perubahan Harga & Trend Utils", () => {
  it("menandai entri perdana sebagai BARU ketika hargaSebelum null", () => {
    const delta = hitungDeltaPerubahanHarga(null, 125000);
    expect(delta).toEqual({
      berubah: true,
      hargaSebelum: null,
      hargaSesudah: 125000,
      selisihNominal: 0,
      selisihPersen: 0,
      arahTrend: "BARU",
    });
  });

  it("aman dari pembagian nol saat hargaSebelum adalah 0", () => {
    const delta = hitungDeltaPerubahanHarga(0, 50000);
    expect(delta).toEqual({
      berubah: true,
      hargaSebelum: 0,
      hargaSesudah: 50000,
      selisihNominal: 50000,
      selisihPersen: 0,
      arahTrend: "NAIK",
    });
  });

  it("menghitung kenaikan harga dengan persentase dan tren NAIK", () => {
    const delta = hitungDeltaPerubahanHarga(100000, 115000);
    expect(delta).toEqual({
      berubah: true,
      hargaSebelum: 100000,
      hargaSesudah: 115000,
      selisihNominal: 15000,
      selisihPersen: 15,
      arahTrend: "NAIK",
    });
  });

  it("menghitung penurunan harga dengan persentase negatif dan tren TURUN", () => {
    const delta = hitungDeltaPerubahanHarga(200000, 170000);
    expect(delta).toEqual({
      berubah: true,
      hargaSebelum: 200000,
      hargaSesudah: 170000,
      selisihNominal: -30000,
      selisihPersen: -15,
      arahTrend: "TURUN",
    });
  });

  it("mendeteksi harga tetap (berubah = false) agar tidak mencatat duplikat", () => {
    expect(hitungDeltaPerubahanHarga(100000, 100000)).toEqual({
      berubah: false,
      hargaSebelum: 100000,
      hargaSesudah: 100000,
      selisihNominal: 0,
      selisihPersen: 0,
      arahTrend: "TETAP",
    });
    expect(hitungDeltaPerubahanHarga(100000.004, 100000.001).berubah).toBe(false);
  });

  it("mengembalikan ringkasan kosong untuk array riwayat kosong", () => {
    expect(ringkasRiwayatHarga([])).toEqual({
      totalPerubahan: 0,
      hargaAwal: null,
      hargaSebelumnya: null,
      hargaSaatIni: null,
      selisihNominalTerakhir: 0,
      selisihPersenTerakhir: 0,
      arahTrend: "TETAP",
      terakhirDiubah: null,
    });
  });

  it("mengurutkan entri tidak terurut secara kronologis dan merangkum tren terbaru", () => {
    const summary = ringkasRiwayatHarga([
      {
        hargaSebelum: 110000,
        hargaSesudah: 99000,
        selisihNominal: -11000,
        selisihPersen: -10,
        createdAt: "2026-12-01T10:00:00.000Z",
      },
      {
        hargaSebelum: null,
        hargaSesudah: 100000,
        selisihNominal: 0,
        selisihPersen: 0,
        createdAt: "2026-11-01T10:00:00.000Z",
      },
      {
        hargaSebelum: 100000,
        hargaSesudah: 110000,
        selisihNominal: 10000,
        selisihPersen: 10,
        createdAt: "2026-11-15T10:00:00.000Z",
      },
    ]);

    expect(summary).toEqual({
      totalPerubahan: 3,
      hargaAwal: 100000,
      hargaSebelumnya: 110000,
      hargaSaatIni: 99000,
      selisihNominalTerakhir: -11000,
      selisihPersenTerakhir: -10,
      arahTrend: "TURUN",
      terakhirDiubah: "2026-12-01T10:00:00.000Z",
    });
  });

  it("memetakan label sumber perubahan yang mudah dibaca", () => {
    expect(labelSumberPerubahan("MASTER_SURVEI")).toBe("Master Survei");
    expect(labelSumberPerubahan("RILIS_KUORUM")).toBe("Rilis Kuorum");
    expect(labelSumberPerubahan("IMPORT_CONTROL")).toBe("Import Control");
  });
});
