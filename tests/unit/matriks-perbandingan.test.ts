import { describe, expect, it } from "vitest";
import {
  bangunCsvMatriks,
  bangunKolomTampilanMatriks,
  bangunMatriksPerbandingan,
  type CabangKolom,
  type InputItemMatriks,
  type InputSlotMatriks,
} from "@/lib/matriks-cabang";

const COLUMNS: CabangKolom[] = [
  {
    id: "cab-ckk",
    kodeCabang: "CKK",
    namaCabang: "Cabang Cikokol",
    regional: "Jabodetabek 1",
  },
  {
    id: "cab-bdg",
    kodeCabang: "BDG",
    namaCabang: "Cabang Bandung 1",
    regional: "Jawa Barat",
  },
  {
    id: "cab-sby",
    kodeCabang: "SBY",
    namaCabang: "Cabang Surabaya",
    regional: "Jawa Timur",
  },
];

const ITEMS: InputItemMatriks[] = [
  {
    id: "item-keramik",
    kodeItem: "SIP-001",
    kodeMaster: "SIP-001-A",
    namaItem: "Pasang Keramik Lantai 60x60",
    kategori: "Pekerjaan Keramik",
    satuan: "m2",
    lokasi: "Sales Area",
    merk: "Roman",
    ukuran: "60x60 cm",
  },
  {
    id: "item-lampu",
    kodeItem: "ME-002",
    kodeMaster: "ME-002-A",
    namaItem: "Lampu LED Downlight 18W",
    kategori: "Pekerjaan Elektrikal",
    satuan: "titik",
    lokasi: "Sales Area",
    merk: "Philips",
  },
  {
    id: "item-pintu",
    kodeItem: "SIP-003",
    kodeMaster: "SIP-003-A",
    namaItem: "Pintu Kaca Tempered",
    kategori: "Pekerjaan Pintu & Jendela",
    satuan: "unit",
    lokasi: "Fasad Depan",
  },
];

const SLOTS: InputSlotMatriks[] = [
  {
    hargaCabangId: "hc-1",
    masterItemId: "item-keramik",
    cabangId: "cab-bdg",
    harga: 200000,
    marginPersen: 8,
    berlakuSejak: "2026-11-01T00:00:00.000Z",
    nomorTiket: "MH-001",
    wilayahList: [
      {
        id: "wil-1",
        namaWilayah: "Wilayah Soreang",
        kodeWilayah: "W-SRG",
        harga: 215000,
        selisihRp: 15000,
        selisihPersen: 7.5,
      },
      {
        id: "wil-2",
        namaWilayah: "Wilayah Lembang",
        kodeWilayah: "W-LMB",
        harga: 220000,
        selisihRp: 20000,
        selisihPersen: 10,
      },
    ],
  },
  {
    hargaCabangId: "hc-2",
    masterItemId: "item-keramik",
    cabangId: "cab-ckk",
    harga: 250000,
    marginPersen: 10,
    berlakuSejak: "2026-11-01T00:00:00.000Z",
    nomorTiket: "MH-002",
    wilayahList: [],
  },
  {
    hargaCabangId: "hc-3",
    masterItemId: "item-lampu",
    cabangId: "cab-bdg",
    harga: 120000,
    marginPersen: 8,
    berlakuSejak: "2026-11-01T00:00:00.000Z",
    nomorTiket: "MH-003",
    wilayahList: [],
  },
  {
    hargaCabangId: "hc-4",
    masterItemId: "item-lampu",
    cabangId: "cab-sby",
    harga: 120000,
    marginPersen: 9,
    berlakuSejak: "2026-11-01T00:00:00.000Z",
    nomorTiket: "MH-004",
    wilayahList: [],
  },
  {
    hargaCabangId: "hc-5",
    masterItemId: "item-pintu",
    cabangId: "cab-ckk",
    harga: 4500000,
    marginPersen: 8,
    berlakuSejak: "2026-11-01T00:00:00.000Z",
    nomorTiket: "MH-005",
    wilayahList: [],
  },
  // Slot cabang di luar kolom filter harus diabaikan
  {
    hargaCabangId: "hc-luar",
    masterItemId: "item-pintu",
    cabangId: "cab-luar",
    harga: 9000000,
    marginPersen: 12,
    berlakuSejak: "2026-11-01T00:00:00.000Z",
    nomorTiket: "MH-999",
    wilayahList: [],
  },
];

describe("Unit: Matriks Perbandingan Harga per Cabang (Phase R4)", () => {
  it("memetakan baris item x kolom cabang terurut alfabet, menghitung min/maks, selisih %, dan jumlah wilayah", () => {
    const matriks = bangunMatriksPerbandingan({
      items: ITEMS,
      columns: COLUMNS,
      slots: SLOTS,
      includeMargin: true,
    });

    expect(matriks.columns.map((c) => c.namaCabang)).toEqual([
      "Cabang Bandung 1",
      "Cabang Cikokol",
      "Cabang Surabaya",
    ]);

    const keramik = matriks.rows[0];
    expect(keramik.kelompokKode).toBe("SIP");
    expect(keramik.minHarga).toBe(200000);
    expect(keramik.maksHarga).toBe(250000);
    expect(keramik.selisihPersen).toBe(25);
    expect(keramik.jumlahCabangTerisi).toBe(2);
    expect(keramik.selByCabang["cab-bdg"].jumlahWilayah).toBe(2);
    expect(keramik.selByCabang["cab-bdg"].marginPersen).toBe(8);
    expect(keramik.selByCabang["cab-sby"]).toBeUndefined();

    const lampu = matriks.rows[1];
    expect(lampu.kelompokKode).toBe("ME");
    expect(lampu.selisihPersen).toBe(0);
    expect(lampu.jumlahCabangTerisi).toBe(2);

    // Hanya 1 cabang aktif di kolom terpilih (slot cab-luar diabaikan) -> selisih null
    const pintu = matriks.rows[2];
    expect(pintu.jumlahCabangTerisi).toBe(1);
    expect(pintu.minHarga).toBe(4500000);
    expect(pintu.maksHarga).toBe(4500000);
    expect(pintu.selisihPersen).toBeNull();
  });

  it("menghapus properti marginPersen sepenuhnya saat includeMargin bernilai false (Regional Manager)", () => {
    const matriks = bangunMatriksPerbandingan({
      items: [ITEMS[0]],
      columns: COLUMNS,
      slots: SLOTS,
      includeMargin: false,
    });

    const selBandung = matriks.rows[0].selByCabang["cab-bdg"];
    expect(selBandung).toBeDefined();
    expect("marginPersen" in selBandung).toBe(false);
    expect(selBandung.marginPersen).toBeUndefined();
  });

  it("menyusun CSV UTF-8 BOM berpemisah titik koma tanpa margin dan mencegah formula injection", () => {
    const matriks = bangunMatriksPerbandingan({
      items: [
        {
          ...ITEMS[0],
          namaItem: "=SUM(A1:A2) Keramik Lantai",
        },
        ITEMS[1],
      ],
      columns: COLUMNS,
      slots: SLOTS,
      includeMargin: false,
    });

    const csv = bangunCsvMatriks({
      columns: matriks.columns,
      rows: matriks.rows,
      tampilkanWilayah: true,
      terpotong: true,
      batasEkspor: 2000,
    });

    expect(csv.startsWith("\uFEFF")).toBe(true);
    const lines = csv.slice(1).split("\r\n");
    expect(lines[0]).toBe(
      "No;Kode Item;Item Pekerjaan;Spesifikasi;Kategori;Satuan;Cabang Bandung 1;Cabang Bandung 1 - Wilayah Lembang;Cabang Bandung 1 - Wilayah Soreang;Cabang Cikokol;Cabang Surabaya;Terendah (Rp);Tertinggi (Rp);Selisih (%)"
    );
    expect(lines[0]).not.toContain("Margin");
    expect(lines[1]).toContain("'=SUM(A1:A2) Keramik Lantai");
    expect(lines[1]).toBe(
      "1;SIP-001;'=SUM(A1:A2) Keramik Lantai;Roman, 60x60 cm;Pekerjaan Keramik;m2;200000;220000;215000;250000;;200000;250000;25"
    );
    expect(lines[lines.length - 1]).toContain("Data dipotong pada 2000 item");

    const csvTanpaWilayah = bangunCsvMatriks({
      columns: matriks.columns,
      rows: matriks.rows,
      tampilkanWilayah: false,
    });
    const headerTanpaWilayah = csvTanpaWilayah.slice(1).split("\r\n")[0];
    expect(headerTanpaWilayah).toBe(
      "No;Kode Item;Item Pekerjaan;Spesifikasi;Kategori;Satuan;Cabang Bandung 1;Cabang Cikokol;Cabang Surabaya;Terendah (Rp);Tertinggi (Rp);Selisih (%)"
    );
  });

  it("menyusun kolom 1 baris dengan wilayah tepat di sebelah induk cabangnya", () => {
    const matriks = bangunMatriksPerbandingan({
      items: ITEMS,
      columns: COLUMNS,
      slots: SLOTS,
      includeMargin: false,
    });

    const colsDenganWilayah = bangunKolomTampilanMatriks(matriks.columns, true);
    expect(
      colsDenganWilayah.map((c) =>
        c.tipe === "INDUK" ? c.cabang.kodeCabang : `WIL:${c.wilayah.kodeWilayah}`
      )
    ).toEqual(["BDG", "WIL:W-LMB", "WIL:W-SRG", "CKK", "SBY"]);

    const colsTanpaWilayah = bangunKolomTampilanMatriks(matriks.columns, false);
    expect(
      colsTanpaWilayah.map((c) =>
        c.tipe === "INDUK" ? c.cabang.kodeCabang : `WIL:${c.wilayah.kodeWilayah}`
      )
    ).toEqual(["BDG", "CKK", "SBY"]);
  });
});
