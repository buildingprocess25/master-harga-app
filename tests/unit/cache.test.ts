import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CACHE_TAGS,
  cachedQuery,
  clearAllCache,
  getCacheStats,
  invalidateCacheTags,
} from "@/lib/cache";

describe("cache in-process tag-based", () => {
  afterEach(() => {
    clearAllCache();
    vi.useRealTimers();
  });

  it("mengembalikan hasil dari cache tanpa memanggil ulang loader selama belum kedaluwarsa", async () => {
    const loader = vi.fn(async () => ({ items: ["A", "B"] }));

    const first = await cachedQuery({
      key: "test:hit",
      ttlMs: 60_000,
      tags: [CACHE_TAGS.REF_CABANG],
      loader,
    });
    const second = await cachedQuery({
      key: "test:hit",
      ttlMs: 60_000,
      tags: [CACHE_TAGS.REF_CABANG],
      loader,
    });

    expect(first).toEqual({ items: ["A", "B"] });
    expect(second).toEqual({ items: ["A", "B"] });
    expect(loader).toHaveBeenCalledTimes(1);
    expect(getCacheStats()).toEqual({ size: 1, inFlight: 0 });
  });

  it("memuat ulang data setelah TTL kedaluwarsa", async () => {
    vi.useFakeTimers();
    let count = 0;
    const loader = vi.fn(async () => ++count);

    expect(
      await cachedQuery({ key: "test:ttl", ttlMs: 1_000, loader })
    ).toBe(1);
    vi.advanceTimersByTime(999);
    expect(
      await cachedQuery({ key: "test:ttl", ttlMs: 1_000, loader })
    ).toBe(1);
    vi.advanceTimersByTime(2);
    expect(
      await cachedQuery({ key: "test:ttl", ttlMs: 1_000, loader })
    ).toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it("hanya menghapus entri yang sesuai tag pada invalidateCacheTags", async () => {
    const loaderCabang = vi.fn(async () => "cabang-v1");
    const loaderDivisi = vi.fn(async () => "divisi-v1");

    await cachedQuery({
      key: "k:cabang",
      ttlMs: 60_000,
      tags: [CACHE_TAGS.REF_CABANG],
      loader: loaderCabang,
    });
    await cachedQuery({
      key: "k:divisi",
      ttlMs: 60_000,
      tags: [CACHE_TAGS.REF_DIVISI],
      loader: loaderDivisi,
    });

    const removed = invalidateCacheTags(CACHE_TAGS.REF_CABANG);
    expect(removed).toBe(1);

    await cachedQuery({
      key: "k:cabang",
      ttlMs: 60_000,
      tags: [CACHE_TAGS.REF_CABANG],
      loader: loaderCabang,
    });
    await cachedQuery({
      key: "k:divisi",
      ttlMs: 60_000,
      tags: [CACHE_TAGS.REF_DIVISI],
      loader: loaderDivisi,
    });

    expect(loaderCabang).toHaveBeenCalledTimes(2);
    expect(loaderDivisi).toHaveBeenCalledTimes(1);
  });

  it("mendeduplikasi request paralel ke key yang sama", async () => {
    const loader = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      return "shared-result";
    });

    const results = await Promise.all([
      cachedQuery({ key: "test:dedup", ttlMs: 60_000, loader }),
      cachedQuery({ key: "test:dedup", ttlMs: 60_000, loader }),
      cachedQuery({ key: "test:dedup", ttlMs: 60_000, loader }),
    ]);

    expect(results).toEqual([
      "shared-result",
      "shared-result",
      "shared-result",
    ]);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it("tidak menyimpan hasil error sehingga panggilan berikutnya mencoba ulang loader", async () => {
    let attempt = 0;
    const loader = vi.fn(async () => {
      attempt += 1;
      if (attempt === 1) throw new Error("DB sementara gagal");
      return "ok";
    });

    await expect(
      cachedQuery({ key: "test:err", ttlMs: 60_000, loader })
    ).rejects.toThrow("DB sementara gagal");

    expect(getCacheStats()).toEqual({ size: 0, inFlight: 0 });
    expect(
      await cachedQuery({ key: "test:err", ttlMs: 60_000, loader })
    ).toBe("ok");
    expect(loader).toHaveBeenCalledTimes(2);
  });
});
