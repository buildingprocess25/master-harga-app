export interface KomponenMaterialFields {
  kategoriMaterial?: string | null;
  subKategori?: string | null;
  itemMaterial?: string | null;
  merek?: string | null;
  spesifikasi?: string | null;
  cakupanWilayah?: string | null;
}

function rapikanSpasi(value?: string | null): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

export function normalisasiTeksOpsional(value?: string | null): string | null {
  const cleaned = rapikanSpasi(value);
  return cleaned.length > 0 ? cleaned : null;
}

export function isKategoriSurveiMaterial(kategori: string): boolean {
  return kategori === "MATERIAL" || kategori === "ALAT";
}

/**
 * Merakit `namaKomponen` baku untuk komponen MATERIAL/ALAT dengan format:
 * `ITEM MATERIAL - MEREK (SPESIFIKASI)`
 * Tanpa menyertakan kode internal (`koding`).
 */
export function rakitNamaKomponenMaterial(input: {
  itemMaterial: string;
  merek?: string | null;
  spesifikasi?: string | null;
}): string {
  const item = rapikanSpasi(input.itemMaterial);
  const merek = rapikanSpasi(input.merek);
  const spesifikasi = rapikanSpasi(input.spesifikasi);

  let hasil = item;
  if (merek) {
    hasil = `${hasil} - ${merek}`;
  }
  if (spesifikasi) {
    hasil = `${hasil} (${spesifikasi})`;
  }
  return hasil;
}
