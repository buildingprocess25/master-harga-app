import { describe, expect, it } from "vitest";
import {
  isKategoriSurveiMaterial,
  normalisasiTeksOpsional,
  rakitNamaKomponenMaterial,
} from "@/lib/koefisien-util";

describe("koefisien-util", () => {
  it("merakit nama komponen lengkap dengan item, merek, dan spesifikasi", () => {
    expect(
      rakitNamaKomponenMaterial({
        itemMaterial: "ACP BLACK DOFF",
        merek: "SEVEN",
        spesifikasi: "PVDF T = 4 MM",
      })
    ).toBe("ACP BLACK DOFF - SEVEN (PVDF T = 4 MM)");
  });

  it("merakit nama komponen tanpa merek dengan rapi", () => {
    expect(
      rakitNamaKomponenMaterial({
        itemMaterial: "PASIR COR",
        merek: "",
        spesifikasi: "PASIR BETON",
      })
    ).toBe("PASIR COR (PASIR BETON)");
  });

  it("merakit nama komponen tanpa spesifikasi untuk kompatibilitas data lama", () => {
    expect(
      rakitNamaKomponenMaterial({
        itemMaterial: "ROSTER SIRIP BETON",
        merek: "LOKAL",
        spesifikasi: null,
      })
    ).toBe("ROSTER SIRIP BETON - LOKAL");
  });

  it("merapikan spasi berlebih dan tidak pernah menyertakan koding", () => {
    expect(
      rakitNamaKomponenMaterial({
        itemMaterial: "  PIPA   PVC  ",
        merek: "  RUCIKA ",
        spesifikasi: "  AW   4 INCH ",
      })
    ).toBe("PIPA PVC - RUCIKA (AW 4 INCH)");
  });

  it("mengidentifikasi kategori survei material dan normalisasi teks opsional", () => {
    expect(isKategoriSurveiMaterial("MATERIAL")).toBe(true);
    expect(isKategoriSurveiMaterial("ALAT")).toBe(true);
    expect(isKategoriSurveiMaterial("UPAH")).toBe(false);
    expect(isKategoriSurveiMaterial("BONGKARAN")).toBe(false);

    expect(normalisasiTeksOpsional("   ")).toBeNull();
    expect(normalisasiTeksOpsional("  NTT  ")).toBe("NTT");
  });
});
