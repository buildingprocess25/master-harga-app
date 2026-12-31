import { describe, expect, it } from "vitest";
import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  buildPaginationMeta,
  paginateArray,
  parsePaginationParams,
} from "@/lib/pagination";

describe("parsePaginationParams", () => {
  it("menggunakan nilai default untuk input kosong atau tidak valid", () => {
    expect(parsePaginationParams(new URLSearchParams())).toEqual({
      page: 1,
      limit: DEFAULT_PAGE_SIZE,
    });
    expect(
      parsePaginationParams({ page: "abc", limit: "-5" })
    ).toEqual({
      page: 1,
      limit: DEFAULT_PAGE_SIZE,
    });
    expect(parsePaginationParams({ page: "0", limit: "0" })).toEqual({
      page: 1,
      limit: DEFAULT_PAGE_SIZE,
    });
  });

  it("membatasi limit maksimal ke MAX_PAGE_SIZE", () => {
    const sp = new URLSearchParams({ page: "3", limit: "999" });
    expect(parsePaginationParams(sp)).toEqual({
      page: 3,
      limit: MAX_PAGE_SIZE,
    });
  });

  it("mendukung custom defaultLimit dan maxLimit", () => {
    expect(
      parsePaginationParams(new URLSearchParams("limit=80"), {
        defaultLimit: 20,
        maxLimit: 50,
      })
    ).toEqual({ page: 1, limit: 50 });
  });
});

describe("buildPaginationMeta", () => {
  it("menangani total nol dengan benar", () => {
    expect(buildPaginationMeta(2, 25, 0)).toEqual({
      page: 1,
      limit: 25,
      total: 0,
      totalPages: 1,
      skip: 0,
      startRow: 0,
      endRow: 0,
    });
  });

  it("menghitung offset dan rentang baris untuk halaman pertama, tengah, dan terakhir", () => {
    expect(buildPaginationMeta(1, 25, 62)).toEqual({
      page: 1,
      limit: 25,
      total: 62,
      totalPages: 3,
      skip: 0,
      startRow: 1,
      endRow: 25,
    });
    expect(buildPaginationMeta(2, 25, 62)).toEqual({
      page: 2,
      limit: 25,
      total: 62,
      totalPages: 3,
      skip: 25,
      startRow: 26,
      endRow: 50,
    });
    expect(buildPaginationMeta(3, 25, 62)).toEqual({
      page: 3,
      limit: 25,
      total: 62,
      totalPages: 3,
      skip: 50,
      startRow: 51,
      endRow: 62,
    });
  });

  it("melakukan clamp page jika melebihi totalPages", () => {
    const meta = buildPaginationMeta(99, 25, 40);
    expect(meta.page).toBe(2);
    expect(meta.skip).toBe(25);
    expect(meta.startRow).toBe(26);
    expect(meta.endRow).toBe(40);
  });
});

describe("paginateArray", () => {
  it("memotong array sesuai halaman dan limit", () => {
    const data = [1, 2, 3, 4, 5, 6, 7];
    expect(paginateArray(data, 1, 3)).toMatchObject({
      items: [1, 2, 3],
      meta: { page: 1, totalPages: 3, startRow: 1, endRow: 3 },
    });
    expect(paginateArray(data, 2, 3)).toMatchObject({
      items: [4, 5, 6],
      meta: { page: 2, totalPages: 3, startRow: 4, endRow: 6 },
    });
    expect(paginateArray(data, 3, 3)).toMatchObject({
      items: [7],
      meta: { page: 3, totalPages: 3, startRow: 7, endRow: 7 },
    });
  });

  it("mengembalikan array kosong jika input kosong", () => {
    expect(paginateArray([], 1, 10)).toMatchObject({
      items: [],
      meta: { page: 1, total: 0, totalPages: 1, startRow: 0, endRow: 0 },
    });
  });
});
