import { describe, expect, it } from "vitest";
import {
  buatKodeWilayahStabil,
  hitungSelisihWilayah,
  parseAngkaHarga,
  parseCsvHargaWilayah,
  parseTanggalImport,
} from "@/lib/import-harga-wilayah";

describe("Unit: Parser & Validator Import Harga Wilayah Control (Phase R5)", () => {
  it("mem-parsing angka harga Indonesia dan menolak angka nol/negatif", () => {
    expect(parseAngkaHarga("225000")).toBe(225000);
    expect(parseAngkaHarga("Rp 225.000")).toBe(225000);
    expect(parseAngkaHarga("225.000,50")).toBe(225000.5);
    expect(parseAngkaHarga("225,000.75")).toBe(225000.75);
    expect(parseAngkaHarga("0")).toBeNull();
    expect(parseAngkaHarga("-5000")).toBeNull();
    expect(parseAngkaHarga("abc")).toBeNull();
  });

  it("mem-parsing tanggal ISO, DD/MM/YYYY, dan menolak tanggal tidak valid", () => {
    expect(parseTanggalImport("2026-12-01", "2026-01-01")).toBe("2026-12-01");
    expect(parseTanggalImport("01/12/2026", "2026-01-01")).toBe("2026-12-01");
    expect(parseTanggalImport("5-3-2026", "2026-01-01")).toBe("2026-03-05");
    expect(parseTanggalImport("", "2026-12-10")).toBe("2026-12-10");
    expect(parseTanggalImport("2026-02-31", "2026-01-01")).toBeNull();
    expect(parseTanggalImport("bukan-tanggal", "2026-01-01")).toBeNull();
  });

  it("membentuk kode wilayah deterministik dan menghitung selisih terhadap induk", () => {
    expect(buatKodeWilayahStabil("ckk", "Wilayah Balaraja")).toBe(
      "WIL-CKK-BALARAJA"
    );
    expect(buatKodeWilayahStabil("BDG", "Soreang Selatan")).toBe(
      "WIL-BDG-SOREANG-SELATAN"
    );

    expect(hitungSelisihWilayah(225000, 200000)).toEqual({
      selisihRp: 25000,
      selisihPersen: 12.5,
    });
    expect(hitungSelisihWilayah(190000, 200000)).toEqual({
      selisihRp: -10000,
      selisihPersen: -5,
    });
  });

  it("mem-parsing CSV UTF-8 BOM pemisah ';' dan mencatat error per nomor baris", () => {
    const csv = [
      "\uFEFFkode_cabang;nama_wilayah;kode_item;kode_divisi;harga_wilayah;berlaku_sejak;catatan",
      'ckk;Wilayah Balaraja;sip-001;div-bld;"Rp 225.000";01/12/2026;Penyesuaian jarak',
      "bdg;;sip-001;bld;215000;2026-12-01;Nama wilayah kosong",
      "bdg;Wilayah Soreang;sip-001;bld;0;2026-12-01;Harga nol tidak sah",
      "sby;Wilayah Sidoarjo;sip-002;eng;180000;2026-12-01;",
    ].join("\r\n");

    const res = parseCsvHargaWilayah(csv, { defaultDate: "2026-12-01" });

    expect(res.delimiter).toBe(";");
    expect(res.validRows).toHaveLength(2);
    expect(res.validRows[0]).toEqual({
      nomorBaris: 2,
      kodeCabang: "CKK",
      namaWilayah: "Wilayah Balaraja",
      kodeItem: "SIP-001",
      kodeDivisi: "DIV-BLD",
      hargaWilayah: 225000,
      berlakuSejak: "2026-12-01",
      catatan: "Penyesuaian jarak",
    });
    expect(res.validRows[1].nomorBaris).toBe(5);
    expect(res.errors).toEqual([
      { nomorBaris: 3, pesan: "Kolom nama_wilayah kosong." },
      {
        nomorBaris: 4,
        pesan: 'Format harga_wilayah tidak valid ("0").',
      },
    ]);
  });

  it("mendukung pemisah koma ',' dan kolom alternatif kode_master serta menolak header tidak lengkap", () => {
    const validCommaCsv = [
      "kode_cabang,nama_wilayah,kode_master,kode_divisi,harga_wilayah",
      "CKK,Wilayah Barat,SIP-001-A,BLD,210000",
    ].join("\n");

    const parsed = parseCsvHargaWilayah(validCommaCsv, {
      defaultDate: "2026-12-01",
    });
    expect(parsed.delimiter).toBe(",");
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.validRows[0].kodeMaster).toBe("SIP-001-A");
    expect(parsed.validRows[0].berlakuSejak).toBe("2026-12-01");

    const invalidHeader = parseCsvHargaWilayah("kode_cabang;harga_wilayah\nCKK;1000");
    expect(invalidHeader.validRows).toHaveLength(0);
    expect(invalidHeader.errors[0].nomorBaris).toBe(1);
    expect(invalidHeader.errors[0].pesan).toContain("Kolom wajib belum lengkap");
  });
});
