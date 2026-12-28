import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ default: {} }));

import {
  MAX_TOKO_SURVEI,
  MIN_TOKO_SURVEI,
  hitungRataRataTokoSurvei,
  hitungSelisihTerhadapInduk,
  makeThreeStores,
  susunRincianWilayahDariInduk,
  type KomponenAhspIndukInput,
} from "@/lib/wilayah-ahsp";
import { hargaAcuanEfektif } from "@/lib/services/margin-service";

const sampleInduk: KomponenAhspIndukInput[] = [
  {
    id: "r-upah",
    masterKoefisienId: "k-upah",
    kategori: "UPAH",
    namaKomponen: "Tukang Cat",
    satuan: "Oh",
    nilaiKoefisien: 0.5,
    hargaAcuanSatuan: 150000,
    marginPersen: 10,
  },
  {
    id: "r-mat",
    masterKoefisienId: "k-mat",
    kategori: "MATERIAL",
    namaKomponen: "Cat Eksterior",
    satuan: "Kg",
    nilaiKoefisien: 0.25,
    hargaAcuanSatuan: 100000,
    marginPersen: 8,
  },
  {
    id: "r-alat",
    masterKoefisienId: "k-alat",
    kategori: "ALAT",
    namaKomponen: "Roller Cat",
    satuan: "Unit",
    nilaiKoefisien: 1,
    hargaAcuanSatuan: 20000,
    marginPersen: 8,
  },
];

describe("Unit: Pengajuan Harga Wilayah Input 3 Toko", () => {
  it("menghitung rata-rata 3 toko untuk MATERIAL & ALAT dan mempertahankan UPAH", () => {
    const res = susunRincianWilayahDariInduk(sampleInduk, [
      {
        rincianId: "r-mat",
        surveyToko: [
          { namaToko: "Toko A", hargaSatuan: 110000 },
          { namaToko: "Toko B", hargaSatuan: 120000 },
          { namaToko: "Toko C", hargaSatuan: 130000 },
        ],
      },
      {
        rincianId: "r-alat",
        surveyToko: [
          { namaToko: "Toko A", hargaSatuan: 24000 },
          { namaToko: "Toko B", hargaSatuan: 25000 },
          { namaToko: "Toko C", hargaSatuan: 26000 },
        ],
      },
    ]);

    expect(res.baris[0].hargaAcuanSatuan).toBe(150000);
    expect(res.baris[1].hargaAcuanSatuan).toBe(120000);
    expect(res.baris[1].surveyToko).toHaveLength(3);
    expect(res.baris[2].hargaAcuanSatuan).toBe(25000);
    expect(res.baris[2].surveyToko).toHaveLength(3);

    // HPP: (0.5*150000) + (0.25*120000) + (1*25000) = 75000 + 30000 + 25000 = 130000
    expect(res.hpp).toBe(130000);
    // Total: (75000*1.10) + (30000*1.08) + (25000*1.08) = 82500 + 32400 + 27000 = 141900
    expect(res.hargaFinal).toBe(141900);
    expect(res.rataRataSurveiMaterial).toBe(120000);
  });

  it("menolak bila komponen Bahan/Peralatan kurang dari 3 toko valid atau resep kosong", () => {
    expect(() =>
      susunRincianWilayahDariInduk(sampleInduk, [
        {
          rincianId: "r-mat",
          surveyToko: [
            { namaToko: "Toko A", hargaSatuan: 110000 },
            { namaToko: "Toko B", hargaSatuan: 120000 },
            { namaToko: "", hargaSatuan: 130000 },
          ],
        },
        {
          rincianId: "r-alat",
          surveyToko: [
            { namaToko: "Toko A", hargaSatuan: 24000 },
            { namaToko: "Toko B", hargaSatuan: 25000 },
            { namaToko: "Toko C", hargaSatuan: 26000 },
          ],
        },
      ])
    ).toThrow(/3 toko valid/);

    expect(() => susunRincianWilayahDariInduk([], [])).toThrow(/Resep AHSP/);
  });

  it("menghitung selisih harga wilayah terhadap induk cabang", () => {
    expect(hitungSelisihTerhadapInduk(108000, 100000)).toEqual({
      selisihRp: 8000,
      selisihPersen: 8,
    });
    expect(hitungSelisihTerhadapInduk(95000, 100000)).toEqual({
      selisihRp: -5000,
      selisihPersen: -5,
    });
  });

  it("hargaAcuanEfektif menghitung rata-rata 3 toko saat survei tersedia", () => {
    expect(
      hargaAcuanEfektif({
        wajibSurveiToko: true,
        hargaAcuanSatuan: 120000,
        hargaSurvei: [110000, 120000, 130000],
      })
    ).toEqual({
      harga: 120000,
      sumber: "SURVEI",
      stat: { jumlah: 3, min: 110000, maks: 130000, rata: 120000, sebaranPersen: 18.18 },
    });
  });

  it("menyimpan 5 toko valid (noToko 1..5) dan menghitung rata-rata dibagi 5", () => {
    const res = susunRincianWilayahDariInduk(sampleInduk, [
      {
        rincianId: "r-mat",
        surveyToko: [
          { namaToko: "Toko 1", hargaSatuan: 100000 },
          { namaToko: "Toko 2", hargaSatuan: 110000 },
          { namaToko: "Toko 3", hargaSatuan: 120000 },
          { namaToko: "Toko 4", hargaSatuan: 130000 },
          { namaToko: "Toko 5", hargaSatuan: 140000 },
        ],
      },
      {
        rincianId: "r-alat",
        surveyToko: [
          { namaToko: "Toko A", hargaSatuan: 20000 },
          { namaToko: "Toko B", hargaSatuan: 22000 },
          { namaToko: "Toko C", hargaSatuan: 24000 },
        ],
      },
    ]);

    expect(res.baris[1].surveyToko).toHaveLength(5);
    expect(res.baris[1].surveyToko.map((s) => s.noToko)).toEqual([1, 2, 3, 4, 5]);
    expect(res.baris[1].hargaAcuanSatuan).toBe(120000);
  });

  it("menerima maksimal 10 toko valid dan menolak 11 toko", () => {
    const sepuluhToko = Array.from({ length: MAX_TOKO_SURVEI }, (_, idx) => ({
      namaToko: `Toko ${idx + 1}`,
      hargaSatuan: 100000 + idx * 1000,
    }));
    const tigaAlat = [
      { namaToko: "Alat 1", hargaSatuan: 20000 },
      { namaToko: "Alat 2", hargaSatuan: 21000 },
      { namaToko: "Alat 3", hargaSatuan: 22000 },
    ];

    const okRes = susunRincianWilayahDariInduk(sampleInduk, [
      { rincianId: "r-mat", surveyToko: sepuluhToko },
      { rincianId: "r-alat", surveyToko: tigaAlat },
    ]);
    expect(okRes.baris[1].surveyToko).toHaveLength(MAX_TOKO_SURVEI);
    expect(okRes.baris[1].hargaAcuanSatuan).toBe(104500);

    const sebelasToko = [...sepuluhToko, { namaToko: "Toko 11", hargaSatuan: 115000 }];
    expect(() =>
      susunRincianWilayahDariInduk(sampleInduk, [
        { rincianId: "r-mat", surveyToko: sebelasToko },
        { rincianId: "r-alat", surveyToko: tigaAlat },
      ])
    ).toThrow(/maksimal 10 toko/);
  });

  it("makeThreeStores melengkapi 1 toko menjadi 3 dan mempertahankan 5 toko existing", () => {
    const satuToko = makeThreeStores([{ namaToko: "TB Satu", hargaSatuan: 50000 }]);
    expect(satuToko).toHaveLength(MIN_TOKO_SURVEI);
    expect(satuToko[0].namaToko).toBe("TB Satu");
    expect(satuToko[2].namaToko).toBe("");

    const limaInput = Array.from({ length: 5 }, (_, idx) => ({
      namaToko: `TB ${idx + 1}`,
      hargaSatuan: 40000 + idx * 1000,
    }));
    const limaToko = makeThreeStores(limaInput);
    expect(limaToko).toHaveLength(5);
    expect(limaToko.map((s) => s.noToko)).toEqual([1, 2, 3, 4, 5]);
  });

  it("hitungRataRataTokoSurvei menghitung rata-rata dinamis saat >= 3 toko valid", () => {
    const kurang = hitungRataRataTokoSurvei([
      { namaToko: "A", hargaSatuan: 10000 },
      { namaToko: "B", hargaSatuan: 20000 },
      { namaToko: "", hargaSatuan: 30000 },
    ]);
    expect(kurang.validCount).toBe(2);
    expect(kurang.rataRata).toBe(0);

    const empat = hitungRataRataTokoSurvei([
      { namaToko: "A", hargaSatuan: 10000 },
      { namaToko: "B", hargaSatuan: 20000 },
      { namaToko: "C", hargaSatuan: 30000 },
      { namaToko: "D", hargaSatuan: 40000 },
    ]);
    expect(empat.validCount).toBe(4);
    expect(empat.rataRata).toBe(25000);
  });

  it("makeThreeStores mempertahankan field harga (format API /api/pengajuan/[id]) dan hargaSatuanSurvei", () => {
    const stores = makeThreeStores([
      { noToko: 1, namaToko: "Toko 1", harga: 120000 },
      { noToko: 2, namaToko: "Toko 2", harga: 125000 },
      { noToko: 3, namaToko: "Toko 3", hargaSatuanSurvei: 130000 },
    ]);
    expect(stores.map((s) => s.hargaSatuan)).toEqual([120000, 125000, 130000]);
    const hasil = hitungRataRataTokoSurvei(stores);
    expect(hasil.validCount).toBe(3);
    expect(hasil.rataRata).toBe(125000);
  });
});
