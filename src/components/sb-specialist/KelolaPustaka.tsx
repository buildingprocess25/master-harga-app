"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import CreatableSelect from "react-select/creatable";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  Plus,
  Power,
  RotateCcw,
} from "lucide-react";
import type {
  BarisPustaka,
  CabangPustakaOption,
  OpsiPustakaMaterial,
} from "@/lib/services/pustaka-service";
import { setStatusKoefisienAction, simpanKoefisienAction } from "@/app/sb-specialist/actions";
import { konfirmasiAksi, notifikasi } from "@/components/pengajuan/konfirmasi";
import { isKategoriSurveiMaterial, rakitNamaKomponenMaterial } from "@/lib/koefisien-util";
import { solidFilterSelectStyles, type SimpleSelectOption } from "@/lib/client/select-styles";
import { KategoriKoefisien } from "@/types";
import { cn, formatRupiah } from "@/lib/utils";
import {
  LABEL_KATEGORI,
  OPSI_KATEGORI_KOEFISIEN,
  formatAngka,
  parseAngka,
  sanitasiInputKoefisien,
} from "./worksheet-util";

const INPUT =
  "w-full px-3 py-2 rounded-lg border-2 border-slate-300 bg-white text-xs text-slate-900 font-medium focus:outline-hidden focus:border-[#005BAC]";

const UKURAN_HALAMAN = 50;

interface FormState {
  id?: string;
  kategori: KategoriKoefisien;
  nama: string;
  kategoriMaterial: string;
  subKategori: string;
  itemMaterial: string;
  merek: string;
  spesifikasi: string;
  satuan: string;
  koef: string;
  harga: string;
}

function toSelectOptions(items: string[]): SimpleSelectOption[] {
  return items.map((item) => ({ value: item, label: item }));
}

function toSingleOption(value: string): SimpleSelectOption | null {
  const trimmed = value.trim();
  return trimmed ? { value: trimmed, label: trimmed } : null;
}

const DEFAULT_OPSI_MATERIAL: OpsiPustakaMaterial = {
  kategoriMaterialList: [],
  subKategoriList: [],
  merekList: [],
  satuanList: [],
};

/** Tabel Pustaka Koefisien Baku + dialog tambah/ubah + aktif/nonaktif (S&B Specialist). */
export interface PustakaPagination {
  total: number;
  halaman: number;
  jumlahHalaman: number;
  ukuranHalaman: number;
}

export interface PustakaPageQuery {
  divisi?: string;
  kategori?: string;
  q?: string;
  nonaktif?: string;
}

export function KelolaPustaka({
  rows,
  divisiId,
  opsiMaterial = DEFAULT_OPSI_MATERIAL,
  cabangList = [],
  pagination,
  pageHrefQuery = {},
}: {
  rows: BarisPustaka[];
  divisiId: string;
  opsiMaterial?: OpsiPustakaMaterial;
  cabangList?: CabangPustakaOption[];
  pagination?: PustakaPagination;
  pageHrefQuery?: PustakaPageQuery;
}) {
  const router = useRouter();
  const [form, setForm] = useState<FormState | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const [regionalFilter, setRegionalFilter] = useState("");
  const [cabangFilter, setCabangFilter] = useState("");

  const regionalOptions = useMemo(() => {
    return Array.from(new Set(cabangList.map((c) => c.regional))).sort((a, b) =>
      a.localeCompare(b, "id")
    );
  }, [cabangList]);

  const cabangOptionsForRegional = useMemo(() => {
    if (!regionalFilter) return cabangList;
    return cabangList.filter((c) => c.regional === regionalFilter);
  }, [cabangList, regionalFilter]);

  const cabangTampil = useMemo(() => {
    if (cabangFilter) {
      return cabangList.filter((c) => c.id === cabangFilter);
    }
    return cabangOptionsForRegional;
  }, [cabangList, cabangFilter, cabangOptionsForRegional]);

  const totalItems = pagination?.total ?? rows.length;
  const halamanAktif = pagination?.halaman ?? 1;
  const jumlahHalaman = pagination?.jumlahHalaman ?? 1;
  const ukuranHalaman = pagination?.ukuranHalaman ?? UKURAN_HALAMAN;
  const awal = (halamanAktif - 1) * ukuranHalaman;
  const rowsTampil = rows;
  const adaHargaDefault = rowsTampil.some((r) => !isKategoriSurveiMaterial(r.kategori));

  const buildPageHref = (targetPage: number) => {
    const p = new URLSearchParams();
    if (pageHrefQuery.divisi) p.set("divisi", pageHrefQuery.divisi);
    if (pageHrefQuery.kategori) p.set("kategori", pageHrefQuery.kategori);
    if (pageHrefQuery.q) p.set("q", pageHrefQuery.q);
    if (pageHrefQuery.nonaktif) p.set("nonaktif", pageHrefQuery.nonaktif);
    if (targetPage > 1) p.set("page", String(targetPage));
    return `/sb-specialist/master-koefisien${p.size ? `?${p}` : ""}`;
  };

  const bukaBaru = () =>
    setForm({
      kategori: "MATERIAL",
      nama: "",
      kategoriMaterial: "",
      subKategori: "",
      itemMaterial: "",
      merek: "",
      spesifikasi: "",
      satuan: "",
      koef: "1",
      harga: "",
    });

  const bukaUbah = (r: BarisPustaka) =>
    setForm({
      id: r.id,
      kategori: r.kategori,
      nama: r.namaKomponen,
      kategoriMaterial: r.kategoriMaterial ?? "",
      subKategori: r.subKategori ?? "",
      itemMaterial: r.itemMaterial ?? r.namaKomponen,
      merek: r.merek ?? "",
      spesifikasi: r.spesifikasi ?? "",
      satuan: r.satuan,
      koef: r.nilaiKoefisienDefault.toLocaleString("id-ID", {
        maximumFractionDigits: 4,
        useGrouping: false,
      }),
      harga: r.hargaAcuanDefault ? String(Math.round(r.hargaAcuanDefault)) : "",
    });

  const simpan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const isMaterialAtauAlat = isKategoriSurveiMaterial(form.kategori);
    const koef = parseAngka(form.koef);
    const harga = form.harga ? Number(form.harga.replace(/\D/g, "")) : 0;

    if (isMaterialAtauAlat) {
      if (form.itemMaterial.trim().length < 2) {
        return setError("Item material wajib diisi minimal 2 karakter.");
      }
      if (form.spesifikasi.trim().length < 2) {
        return setError("Spesifikasi wajib diisi minimal 2 karakter.");
      }
    } else {
      if (form.nama.trim().length < 3) {
        return setError("Nama komponen minimal 3 karakter.");
      }
    }

    if (!form.satuan.trim()) return setError("Satuan wajib diisi.");
    if (!(koef > 0)) return setError("Koefisien harus lebih dari 0.");
    if (!isMaterialAtauAlat && !(harga > 0)) {
      return setError("Harga wajib diisi lebih dari 0.");
    }

    const namaRakit = isMaterialAtauAlat
      ? rakitNamaKomponenMaterial({
          itemMaterial: form.itemMaterial,
          merek: form.merek,
          spesifikasi: form.spesifikasi,
        })
      : form.nama.trim();

    setError("");
    startTransition(async () => {
      const hasil = await simpanKoefisienAction({
        id: form.id,
        divisiId,
        kategori: form.kategori,
        namaKomponen: namaRakit,
        satuan: form.satuan.trim(),
        nilaiKoefisienDefault: koef,
        hargaAcuanDefault: isMaterialAtauAlat ? (harga > 0 ? harga : null) : harga,
        wajibSurveiToko: false,
        ...(isMaterialAtauAlat
          ? {
              kategoriMaterial: form.kategoriMaterial.trim() || null,
              subKategori: form.subKategori.trim() || null,
              itemMaterial: form.itemMaterial.trim(),
              merek: form.merek.trim() || null,
              spesifikasi: form.spesifikasi.trim(),
            }
          : {}),
      });
      if (!hasil.success) {
        setError(hasil.message);
        return;
      }
      setForm(null);
      notifikasi("sukses", hasil.message);
      router.refresh();
    });
  };

  const ubahStatus = async (r: BarisPustaka) => {
    const ok = await konfirmasiAksi(
      r.isActive
        ? {
            judul: `Nonaktifkan "${r.namaKomponen}"?`,
            teks: "Komponen tidak muncul lagi di worksheet AHSP. Resep tiket yang sudah memakainya tidak berubah.",
            tombol: "Ya, nonaktifkan",
            nada: "merah",
          }
        : {
            judul: `Aktifkan kembali "${r.namaKomponen}"?`,
            teks: "Komponen kembali tersedia di worksheet AHSP.",
            tombol: "Ya, aktifkan",
            nada: "hijau",
          }
    );
    if (!ok) return;
    startTransition(async () => {
      const hasil = await setStatusKoefisienAction({ id: r.id, aktif: !r.isActive });
      notifikasi(hasil.success ? "sukses" : "gagal", hasil.message);
      if (hasil.success) router.refresh();
    });
  };

  const nilaiHarga = form ? Number(form.harga.replace(/\D/g, "")) || 0 : 0;
  const isFormMaterialAtauAlat = form ? isKategoriSurveiMaterial(form.kategori) : false;
  const previewNama =
    form && isFormMaterialAtauAlat && form.itemMaterial.trim()
      ? rakitNamaKomponenMaterial({
          itemMaterial: form.itemMaterial,
          merek: form.merek,
          spesifikasi: form.spesifikasi,
        })
      : "-";

  const portalTarget = typeof document !== "undefined" ? document.body : undefined;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          {cabangList.length > 0 && (
            <>
              <select
                value={regionalFilter}
                onChange={(e) => {
                  setRegionalFilter(e.target.value);
                  setCabangFilter("");
                }}
                aria-label="Filter Regional"
                className="px-2.5 py-1.5 rounded-lg border-2 border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-hidden focus:border-[#005BAC]"
              >
                <option value="">Semua Regional</option>
                {regionalOptions.map((reg) => (
                  <option key={reg} value={reg}>
                    {reg}
                  </option>
                ))}
              </select>
              <select
                value={cabangFilter}
                onChange={(e) => setCabangFilter(e.target.value)}
                aria-label="Filter Cabang"
                className="px-2.5 py-1.5 rounded-lg border-2 border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-hidden focus:border-[#005BAC]"
              >
                <option value="">
                  Semua Cabang ({cabangOptionsForRegional.length})
                </option>
                {cabangOptionsForRegional.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.namaCabang.replace(/^Cabang\s+/i, "")} ({c.kodeCabang})
                  </option>
                ))}
              </select>
              {(regionalFilter || cabangFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setRegionalFilter("");
                    setCabangFilter("");
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border-2 border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              )}
              <span className="text-[11px] font-semibold text-slate-500">
                {cabangTampil.length} cabang ditampilkan
              </span>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={bukaBaru}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#005BAC] hover:bg-[#004687] text-white text-xs font-bold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Tambah komponen
        </button>
      </div>

      {rows.length === 0 ? (
        <p className="py-10 text-center text-xs text-slate-500">
          Tidak ada komponen yang cocok dengan filter.
        </p>
      ) : (
        <>
          <div className="overflow-x-auto mt-3 border-t border-slate-200">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-[#EEF2F6] text-slate-600 font-semibold text-[11px] uppercase tracking-wide border-b-2 border-slate-300">
                <tr>
                  <th className="sticky left-0 z-20 bg-[#EEF2F6] py-2.5 pl-4 pr-3 min-w-[260px] max-w-[320px] border-r-2 border-slate-300">
                    Komponen
                  </th>
                  <th className="py-2.5 px-2.5 min-w-[140px] border-r border-slate-200">
                    Kategori
                  </th>
                  <th className="py-2.5 px-2.5 text-right whitespace-nowrap border-r border-slate-200">
                    Koefisien
                  </th>
                  <th className="py-2.5 px-2.5 text-center whitespace-nowrap border-r-2 border-slate-300">
                    Aksi
                  </th>
                  {adaHargaDefault && (
                    <th className="py-2.5 px-3 text-right whitespace-nowrap bg-slate-100 border-r-2 border-slate-300 min-w-[120px]">
                      <div className="font-bold text-slate-900 normal-case">Default</div>
                      <div className="text-[10px] font-mono text-slate-500">GLOBAL</div>
                    </th>
                  )}
                  {cabangTampil.map((c) => (
                    <th
                      key={c.id}
                      className="py-2 px-3 text-right whitespace-nowrap min-w-[115px] border-r border-slate-200 last:border-r-0"
                    >
                      <div className="font-bold text-slate-900 normal-case">
                        {c.namaCabang.replace(/^Cabang\s+/i, "")}
                      </div>
                      <div className="text-[10px] font-mono text-slate-500">
                        {c.kodeCabang}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rowsTampil.map((r) => {
                  const rowBg = r.isActive ? "bg-white" : "bg-slate-100 text-slate-500";
                  const isSurvei = isKategoriSurveiMaterial(r.kategori);
                  return (
                    <tr key={r.id} className={cn("align-top", rowBg)}>
                      <td
                        className={cn(
                          "sticky left-0 z-10 py-2.5 pl-4 pr-3 min-w-[260px] max-w-[320px] border-r-2 border-slate-300",
                          rowBg
                        )}
                      >
                        <div
                          className={cn(
                            "font-semibold",
                            r.isActive ? "text-slate-900" : "text-slate-500 line-through"
                          )}
                        >
                          {r.itemMaterial || r.namaKomponen}
                        </div>
                        {(r.merek || r.spesifikasi) && (
                          <div className="text-[11px] text-slate-600 mt-0.5">
                            {[r.merek, r.spesifikasi].filter(Boolean).join(" · ")}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px]">
                          <span className="text-slate-500">per {r.satuan}</span>
                          {!r.isActive && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-700 text-[10px] font-bold text-white uppercase">
                              Nonaktif
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 min-w-[140px] border-r border-slate-200">
                        <div className="font-semibold text-slate-800 whitespace-nowrap">
                          {LABEL_KATEGORI[r.kategori] ?? r.kategori}
                        </div>
                        {(r.kategoriMaterial || r.subKategori) && (
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {[r.kategoriMaterial, r.subKategori].filter(Boolean).join(" · ")}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap border-r border-slate-200">
                        {formatAngka(r.nilaiKoefisienDefault)}
                      </td>
                      <td className="py-2.5 px-2.5 text-center whitespace-nowrap border-r-2 border-slate-300">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => bukaUbah(r)}
                            aria-label={`Ubah ${r.namaKomponen}`}
                            className="p-1.5 rounded border-2 border-slate-300 bg-white text-slate-700 hover:bg-[#005BAC] hover:text-white hover:border-[#005BAC] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => ubahStatus(r)}
                            disabled={pending}
                            aria-label={r.isActive ? `Nonaktifkan ${r.namaKomponen}` : `Aktifkan ${r.namaKomponen}`}
                            className={cn(
                              "p-1.5 rounded border-2 bg-white cursor-pointer",
                              r.isActive
                                ? "border-slate-300 text-slate-700 hover:bg-[#ED1C24] hover:text-white hover:border-[#ED1C24]"
                                : "border-emerald-600 text-emerald-700 hover:bg-emerald-600 hover:text-white"
                            )}
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                      {adaHargaDefault && (
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap bg-slate-50 border-r-2 border-slate-300">
                          {r.hargaAcuanDefault !== null ? (
                            <span className="font-bold text-slate-900">
                              {formatRupiah(r.hargaAcuanDefault)}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                      )}
                      {cabangTampil.map((c) => {
                        const hargaCabang = r.hargaCabangMap?.[c.id];
                        const nilaiTampil = isSurvei
                          ? hargaCabang ?? null
                          : hargaCabang ?? r.hargaAcuanDefault;
                        return (
                          <td
                            key={c.id}
                            className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap border-r border-slate-200 last:border-r-0"
                          >
                            {nilaiTampil !== null && nilaiTampil !== undefined ? (
                              <span className="font-semibold text-slate-900">
                                {formatRupiah(nilaiTampil)}
                              </span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {jumlahHalaman > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-slate-200 text-xs text-slate-600">
              <span>
                Menampilkan {awal + 1}–{Math.min(awal + rowsTampil.length, totalItems)} dari {totalItems} komponen
              </span>
              <div className="inline-flex items-center gap-2">
                {halamanAktif > 1 ? (
                  <Link
                    href={buildPageHref(halamanAktif - 1)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border-2 border-slate-300 bg-white font-bold text-slate-700 hover:border-[#005BAC] hover:text-[#005BAC]"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Sebelumnya
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border-2 border-slate-200 bg-slate-100 font-bold text-slate-400 cursor-not-allowed">
                    <ChevronLeft className="w-3.5 h-3.5" /> Sebelumnya
                  </span>
                )}
                <span className="font-bold text-slate-800">
                  {halamanAktif} / {jumlahHalaman}
                </span>
                {halamanAktif < jumlahHalaman ? (
                  <Link
                    href={buildPageHref(halamanAktif + 1)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border-2 border-slate-300 bg-white font-bold text-slate-700 hover:border-[#005BAC] hover:text-[#005BAC]"
                  >
                    Berikutnya <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border-2 border-slate-200 bg-slate-100 font-bold text-slate-400 cursor-not-allowed">
                    Berikutnya <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {form && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="judul-form-koef"
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          onKeyDown={(e) => e.key === "Escape" && !pending && setForm(null)}
        >
          <form
            onSubmit={simpan}
            className={cn(
              "bg-white rounded-xl shadow-xl w-full border-2 border-slate-300 p-5 space-y-3 max-h-[90vh] overflow-y-auto",
              isFormMaterialAtauAlat ? "max-w-xl" : "max-w-md"
            )}
          >
            <h2 id="judul-form-koef" className="text-sm font-bold text-slate-900">
              {form.id ? "Ubah Komponen" : "Tambah Komponen"}
            </h2>
            {form.id ? (
              <p className="text-[11px] text-slate-600">
                Perubahan berlaku untuk penyusunan resep berikutnya.
              </p>
            ) : (
              <div>
                <label htmlFor="pk-kategori" className="block text-xs font-bold text-slate-700 mb-1">
                  Kategori
                </label>
                <select
                  id="pk-kategori"
                  value={form.kategori}
                  onChange={(e) =>
                    setForm({ ...form, kategori: e.target.value as KategoriKoefisien })
                  }
                  className={INPUT}
                >
                  {OPSI_KATEGORI_KOEFISIEN.map((k) => (
                    <option key={k.value} value={k.value}>
                      {k.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {isFormMaterialAtauAlat ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Kategori Material
                    </label>
                    <CreatableSelect<SimpleSelectOption, false>
                      instanceId="pk-kat-mat"
                      isClearable
                      styles={solidFilterSelectStyles}
                      menuPortalTarget={portalTarget}
                      placeholder="Pilih / ketik kategori"
                      options={toSelectOptions(opsiMaterial.kategoriMaterialList)}
                      value={toSingleOption(form.kategoriMaterial)}
                      onChange={(opt) =>
                        setForm({ ...form, kategoriMaterial: opt?.value ?? "" })
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Sub Kategori
                    </label>
                    <CreatableSelect<SimpleSelectOption, false>
                      instanceId="pk-sub-kat"
                      isClearable
                      styles={solidFilterSelectStyles}
                      menuPortalTarget={portalTarget}
                      placeholder="Pilih / ketik sub kategori"
                      options={toSelectOptions(opsiMaterial.subKategoriList)}
                      value={toSingleOption(form.subKategori)}
                      onChange={(opt) =>
                        setForm({ ...form, subKategori: opt?.value ?? "" })
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="pk-item-material" className="block text-xs font-bold text-slate-700 mb-1">
                      Item Material <span className="text-[#ED1C24]">*</span>
                    </label>
                    <input
                      id="pk-item-material"
                      autoFocus
                      value={form.itemMaterial}
                      onChange={(e) => setForm({ ...form, itemMaterial: e.target.value })}
                      placeholder="Contoh: ACP BLACK DOFF"
                      className={INPUT}
                      maxLength={120}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Merek
                    </label>
                    <CreatableSelect<SimpleSelectOption, false>
                      instanceId="pk-merek"
                      isClearable
                      styles={solidFilterSelectStyles}
                      menuPortalTarget={portalTarget}
                      placeholder="Pilih / ketik merek"
                      options={toSelectOptions(opsiMaterial.merekList)}
                      value={toSingleOption(form.merek)}
                      onChange={(opt) => setForm({ ...form, merek: opt?.value ?? "" })}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="pk-spesifikasi" className="block text-xs font-bold text-slate-700 mb-1">
                      Spesifikasi <span className="text-[#ED1C24]">*</span>
                    </label>
                    <input
                      id="pk-spesifikasi"
                      value={form.spesifikasi}
                      onChange={(e) => setForm({ ...form, spesifikasi: e.target.value })}
                      placeholder="Contoh: PVDF T = 4 MM"
                      className={INPUT}
                      maxLength={120}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Satuan Pembelian <span className="text-[#ED1C24]">*</span>
                    </label>
                    <CreatableSelect<SimpleSelectOption, false>
                      instanceId="pk-satuan-sel"
                      isClearable
                      styles={solidFilterSelectStyles}
                      menuPortalTarget={portalTarget}
                      placeholder="Pilih / ketik satuan"
                      options={toSelectOptions(opsiMaterial.satuanList)}
                      value={toSingleOption(form.satuan)}
                      onChange={(opt) => setForm({ ...form, satuan: opt?.value ?? "" })}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="pk-koef" className="block text-xs font-bold text-slate-700 mb-1">
                      Koefisien <span className="text-[#ED1C24]">*</span>
                    </label>
                    <input
                      id="pk-koef"
                      type="text"
                      inputMode="decimal"
                      value={form.koef}
                      onChange={(e) =>
                        setForm({ ...form, koef: sanitasiInputKoefisien(e.target.value) })
                      }
                      placeholder="1"
                      className={`${INPUT} font-mono`}
                    />
                  </div>
                  <div>
                    <label htmlFor="pk-harga" className="block text-xs font-bold text-slate-700 mb-1">
                      Harga Acuan (Opsional)
                    </label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-xs font-bold text-slate-500">
                        Rp
                      </span>
                      <input
                        id="pk-harga"
                        inputMode="numeric"
                        value={nilaiHarga ? nilaiHarga.toLocaleString("id-ID") : ""}
                        onChange={(e) =>
                          setForm({ ...form, harga: e.target.value.replace(/\D/g, "") })
                        }
                        placeholder="0"
                        className={`${INPUT} pl-9 font-mono`}
                      />
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border-2 border-slate-300 bg-slate-50 px-3 py-2">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Pratinjau Nama Komponen
                  </span>
                  <span className="block text-xs font-bold text-slate-900 mt-0.5">
                    {previewNama}
                  </span>
                </div>
              </>
            ) : (
              <>
                <div>
                  <label htmlFor="pk-nama" className="block text-xs font-bold text-slate-700 mb-1">
                    Nama Komponen <span className="text-[#ED1C24]">*</span>
                  </label>
                  <input
                    id="pk-nama"
                    autoFocus
                    value={form.nama}
                    onChange={(e) => setForm({ ...form, nama: e.target.value })}
                    className={INPUT}
                    maxLength={250}
                  />
                </div>
                <div>
                  <label htmlFor="pk-satuan" className="block text-xs font-bold text-slate-700 mb-1">
                    Satuan <span className="text-[#ED1C24]">*</span>
                  </label>
                  <input
                    id="pk-satuan"
                    value={form.satuan}
                    onChange={(e) => setForm({ ...form, satuan: e.target.value })}
                    className={INPUT}
                    maxLength={20}
                    placeholder="Contoh: OH, Kg, M2, Unit"
                  />
                </div>
                <div>
                  <label htmlFor="pk-koef" className="block text-xs font-bold text-slate-700 mb-1">
                    Koefisien <span className="text-[#ED1C24]">*</span>
                  </label>
                  <input
                    id="pk-koef"
                    type="text"
                    inputMode="decimal"
                    value={form.koef}
                    onChange={(e) =>
                      setForm({ ...form, koef: sanitasiInputKoefisien(e.target.value) })
                    }
                    placeholder="Contoh: 1 atau 0,25"
                    className={`${INPUT} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="pk-harga" className="block text-xs font-bold text-slate-700 mb-1">
                    Harga <span className="text-[#ED1C24]">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-xs font-bold text-slate-500">
                      Rp
                    </span>
                    <input
                      id="pk-harga"
                      inputMode="numeric"
                      value={nilaiHarga ? nilaiHarga.toLocaleString("id-ID") : ""}
                      onChange={(e) =>
                        setForm({ ...form, harga: e.target.value.replace(/\D/g, "") })
                      }
                      placeholder="0"
                      className={`${INPUT} pl-9 font-mono`}
                    />
                  </div>
                </div>
              </>
            )}

            {error && (
              <div className="flex items-start gap-1.5 text-xs text-[#990F14] font-semibold" role="alert">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-px" /> {error}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setForm(null)}
                disabled={pending}
                className="px-3 py-1.5 rounded-lg border-2 border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={pending}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-[#005BAC] hover:bg-[#004687] disabled:opacity-60 cursor-pointer"
              >
                {pending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Simpan
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
