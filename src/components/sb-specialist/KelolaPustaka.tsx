"use client";

import { useState, useTransition } from "react";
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
} from "lucide-react";
import type { BarisPustaka, OpsiPustakaMaterial } from "@/lib/services/pustaka-service";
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
  cakupanWilayah: string;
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
  wilayahList: ["UMUM"],
};

/** Tabel Pustaka Koefisien Baku + dialog tambah/ubah + aktif/nonaktif (S&B Specialist). */
export function KelolaPustaka({
  rows,
  divisiId,
  opsiMaterial = DEFAULT_OPSI_MATERIAL,
}: {
  rows: BarisPustaka[];
  divisiId: string;
  opsiMaterial?: OpsiPustakaMaterial;
}) {
  const router = useRouter();
  const [form, setForm] = useState<FormState | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const [halaman, setHalaman] = useState(1);

  const jumlahHalaman = Math.max(1, Math.ceil(rows.length / UKURAN_HALAMAN));
  const halamanAktif = Math.min(halaman, jumlahHalaman);
  const awal = (halamanAktif - 1) * UKURAN_HALAMAN;
  const rowsTampil = rows.slice(awal, awal + UKURAN_HALAMAN);

  const bukaBaru = () =>
    setForm({
      kategori: "MATERIAL",
      nama: "",
      kategoriMaterial: "",
      subKategori: "",
      itemMaterial: "",
      merek: "",
      spesifikasi: "",
      cakupanWilayah: "UMUM",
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
      cakupanWilayah: r.cakupanWilayah ?? "UMUM",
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
              cakupanWilayah: form.cakupanWilayah.trim() || "UMUM",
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
      <div className="flex justify-end px-4 pt-3">
        <button
          type="button"
          onClick={bukaBaru}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#005BAC] hover:bg-[#004687] text-white text-xs font-bold cursor-pointer"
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
          <div className="overflow-x-auto mt-3">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#EEF2F6] text-slate-600 font-semibold text-[11px] uppercase tracking-wide">
                <tr>
                  <th className="py-2.5 pl-4 pr-2">Komponen</th>
                  <th className="py-2.5 px-2">Kategori</th>
                  <th className="py-2.5 px-2">Wilayah</th>
                  <th className="py-2.5 px-2 text-right">Koefisien</th>
                  <th className="py-2.5 px-2 text-right">Harga Acuan</th>
                  <th className="py-2.5 pl-2 pr-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rowsTampil.map((r) => (
                  <tr key={r.id} className={cn("align-top", !r.isActive && "bg-slate-100 text-slate-500")}>
                    <td className="py-2.5 pl-4 pr-2 min-w-60">
                      <div className={cn("font-semibold", r.isActive ? "text-slate-900" : "text-slate-500 line-through")}>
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
                          <span className="px-1.5 py-0.5 rounded bg-slate-600 text-[10px] font-bold text-white uppercase">
                            Nonaktif
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="font-semibold text-slate-800 whitespace-nowrap">
                        {LABEL_KATEGORI[r.kategori] ?? r.kategori}
                      </div>
                      {(r.kategoriMaterial || r.subKategori) && (
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {[r.kategoriMaterial, r.subKategori].filter(Boolean).join(" · ")}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-2 whitespace-nowrap">
                      {r.cakupanWilayah && r.cakupanWilayah !== "UMUM" ? (
                        <span className="inline-block px-2 py-0.5 rounded bg-[#EA580C] text-white text-[10px] font-bold uppercase">
                          {r.cakupanWilayah}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-500 font-medium">
                          {r.cakupanWilayah || "UMUM"}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                      {formatAngka(r.nilaiKoefisienDefault)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                      {r.hargaAcuanDefault !== null ? formatRupiah(r.hargaAcuanDefault) : "-"}
                    </td>
                    <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => bukaUbah(r)}
                          aria-label={`Ubah ${r.namaKomponen}`}
                          className="p-1.5 rounded border border-slate-300 bg-white text-slate-700 hover:bg-[#005BAC] hover:text-white hover:border-[#005BAC] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => ubahStatus(r)}
                          disabled={pending}
                          aria-label={r.isActive ? `Nonaktifkan ${r.namaKomponen}` : `Aktifkan ${r.namaKomponen}`}
                          className={cn(
                            "p-1.5 rounded border bg-white cursor-pointer",
                            r.isActive
                              ? "border-slate-300 text-slate-700 hover:bg-[#ED1C24] hover:text-white hover:border-[#ED1C24]"
                              : "border-emerald-600 text-emerald-700 hover:bg-emerald-600 hover:text-white"
                          )}
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {jumlahHalaman > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-slate-200 text-xs text-slate-600">
              <span>
                Menampilkan {awal + 1}–{Math.min(awal + UKURAN_HALAMAN, rows.length)} dari {rows.length} komponen
              </span>
              <div className="inline-flex items-center gap-2">
                <button
                  type="button"
                  disabled={halamanAktif <= 1}
                  onClick={() => setHalaman((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border-2 border-slate-300 bg-white font-bold text-slate-700 hover:border-[#005BAC] hover:text-[#005BAC] disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Sebelumnya
                </button>
                <span className="font-bold text-slate-800">
                  {halamanAktif} / {jumlahHalaman}
                </span>
                <button
                  type="button"
                  disabled={halamanAktif >= jumlahHalaman}
                  onClick={() => setHalaman((p) => Math.min(jumlahHalaman, p + 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border-2 border-slate-300 bg-white font-bold text-slate-700 hover:border-[#005BAC] hover:text-[#005BAC] disabled:opacity-40 cursor-pointer"
                >
                  Berikutnya <ChevronRight className="w-3.5 h-3.5" />
                </button>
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

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Wilayah
                    </label>
                    <CreatableSelect<SimpleSelectOption, false>
                      instanceId="pk-wilayah"
                      styles={solidFilterSelectStyles}
                      menuPortalTarget={portalTarget}
                      placeholder="UMUM"
                      options={toSelectOptions(opsiMaterial.wilayahList)}
                      value={toSingleOption(form.cakupanWilayah || "UMUM")}
                      onChange={(opt) =>
                        setForm({ ...form, cakupanWilayah: opt?.value ?? "UMUM" })
                      }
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
