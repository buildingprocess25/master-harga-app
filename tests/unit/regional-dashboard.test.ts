import { describe, expect, it } from "vitest";
import {
  isPenolakanKontraktor,
  kelompokkanTiketRegional,
  ringkasStatusPenolakan,
} from "@/lib/regional-dashboard-util";

describe("isPenolakanKontraktor", () => {
  it("mengembalikan true hanya untuk USULAN_KONTRAKTOR dan DITOLAK_KONTRAKTOR", () => {
    expect(isPenolakanKontraktor("USULAN_KONTRAKTOR")).toBe(true);
    expect(isPenolakanKontraktor("DITOLAK_KONTRAKTOR")).toBe(true);

    expect(isPenolakanKontraktor("PENDING_KONTRAKTOR")).toBe(false);
    expect(isPenolakanKontraktor("PENDING_REGIONAL_MGR")).toBe(false);
    expect(isPenolakanKontraktor("RELEASED")).toBe(false);
    expect(isPenolakanKontraktor("DITOLAK")).toBe(false);
    expect(isPenolakanKontraktor(undefined)).toBe(false);
    expect(isPenolakanKontraktor(null)).toBe(false);
  });
});

describe("kelompokkanTiketRegional", () => {
  it("memisahkan penolakan kontraktor dari kuorum aktif dan memasukkan status final ke riwayat", () => {
    const sampel = [
      { id: "1", status: "PENDING_REGIONAL_MGR" },
      { id: "2", status: "USULAN_KONTRAKTOR" },
      { id: "3", status: "USULAN_KONTRAKTOR" },
      { id: "4", status: "DITOLAK_KONTRAKTOR" },
      { id: "5", status: "PENDING_KONTRAKTOR" },
      { id: "6", status: "RELEASED" },
      { id: "7", status: "DITOLAK" },
    ];

    const hasil = kelompokkanTiketRegional(sampel);

    expect(hasil.approval.map((t) => t.id)).toEqual(["1"]);
    expect(hasil.ditolakKontraktor.map((t) => t.id)).toEqual(["2", "3", "4"]);
    expect(hasil.kuorumAktif.map((t) => t.id)).toEqual(["5"]);
    expect(hasil.riwayat.map((t) => t.id)).toEqual(["6", "7"]);
    expect(hasil.masukSnbCount).toBe(2);
    expect(hasil.gagalKuorumCount).toBe(1);
  });

  it("mengembalikan array kosong dan counter nol untuk input kosong", () => {
    const hasil = kelompokkanTiketRegional([]);

    expect(hasil.approval).toEqual([]);
    expect(hasil.ditolakKontraktor).toEqual([]);
    expect(hasil.kuorumAktif).toEqual([]);
    expect(hasil.riwayat).toEqual([]);
    expect(hasil.masukSnbCount).toBe(0);
    expect(hasil.gagalKuorumCount).toBe(0);
  });
});

describe("ringkasStatusPenolakan", () => {
  it("menyusun ringkasan hanya untuk kategori yang jumlahnya lebih dari nol", () => {
    expect(ringkasStatusPenolakan(2, 1)).toBe("2 masuk evaluasi S&B · 1 gagal kuorum");
    expect(ringkasStatusPenolakan(3, 0)).toBe("3 masuk evaluasi S&B");
    expect(ringkasStatusPenolakan(0, 2)).toBe("2 gagal kuorum");
    expect(ringkasStatusPenolakan(0, 0)).toBe("");
  });
});
