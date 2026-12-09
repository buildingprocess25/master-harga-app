import { describe, expect, it } from "vitest";
import {
  pilihHargaAcuanRilisKomponen,
  ringkasHargaKomponenPerCabang,
} from "@/lib/master-survei-util";

describe("master-survei-util (Acuan Rilis per Cabang)", () => {
  it("memprioritaskan hargaAcuanSatuan final pada AHSP rilis jika bernilai positif", () => {
    expect(pilihHargaAcuanRilisKomponen(96500, [95000, 98000, 100000])).toBe(
      96500
    );
  });

  it("fallback ke rata-rata survei toko bila hargaAcuanSatuan <= 0", () => {
    expect(pilihHargaAcuanRilisKomponen(0, [90000, 95000, 100000])).toBe(95000);
    expect(pilihHargaAcuanRilisKomponen(-10, [100000, 105000])).toBe(102500);
  });

  it("mengembalikan 0 bila baik harga satuan maupun survei toko kosong", () => {
    expect(pilihHargaAcuanRilisKomponen(0, [])).toBe(0);
  });

  it("meringkas rentang harga lintas cabang secara akurat", () => {
    expect(ringkasHargaKomponenPerCabang([])).toEqual({
      jumlahCabang: 0,
      minHarga: null,
      maxHarga: null,
    });

    expect(
      ringkasHargaKomponenPerCabang([
        { cabangId: "cab-1", hargaAcuan: 65000 },
      ])
    ).toEqual({
      jumlahCabang: 1,
      minHarga: 65000,
      maxHarga: 65000,
    });

    expect(
      ringkasHargaKomponenPerCabang([
        { cabangId: "cab-1", hargaAcuan: 65000 },
        { cabangId: "cab-2", hargaAcuan: 80000 },
        { cabangId: "cab-3", hargaAcuan: 72500 },
      ])
    ).toEqual({
      jumlahCabang: 3,
      minHarga: 65000,
      maxHarga: 80000,
    });
  });
});
