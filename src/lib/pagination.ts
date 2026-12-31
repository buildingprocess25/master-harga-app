export const DEFAULT_PAGE_SIZE = 25;
export const MAX_PAGE_SIZE = 100;
export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  skip: number;
  startRow: number;
  endRow: number;
}

export function parsePaginationParams(
  input: URLSearchParams | { page?: string | null; limit?: string | null },
  options?: { defaultLimit?: number; maxLimit?: number }
): { page: number; limit: number } {
  const defaultLimit = options?.defaultLimit ?? DEFAULT_PAGE_SIZE;
  const maxLimit = options?.maxLimit ?? MAX_PAGE_SIZE;

  const rawPage =
    input instanceof URLSearchParams ? input.get("page") : input.page;
  const rawLimit =
    input instanceof URLSearchParams ? input.get("limit") : input.limit;

  const parsedPage = Number.parseInt(rawPage || "1", 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  const parsedLimit = Number.parseInt(rawLimit || String(defaultLimit), 10);
  const limit =
    Number.isFinite(parsedLimit) && parsedLimit > 0
      ? Math.min(maxLimit, parsedLimit)
      : Math.min(maxLimit, defaultLimit);

  return { page, limit };
}

export function buildPaginationMeta(
  page: number,
  limit: number,
  total: number
): PaginationMeta {
  const safeTotal = Math.max(0, Math.floor(total));
  const safeLimit = Math.max(1, Math.floor(limit));
  const totalPages = Math.max(1, Math.ceil(safeTotal / safeLimit));
  const safePage = Math.min(Math.max(1, Math.floor(page)), totalPages);
  const skip = (safePage - 1) * safeLimit;
  const startRow = safeTotal === 0 ? 0 : skip + 1;
  const endRow = safeTotal === 0 ? 0 : Math.min(skip + safeLimit, safeTotal);

  return {
    page: safePage,
    limit: safeLimit,
    total: safeTotal,
    totalPages,
    skip,
    startRow,
    endRow,
  };
}

export function paginateArray<T>(
  items: readonly T[],
  page: number,
  limit: number
): { items: T[]; meta: PaginationMeta } {
  const meta = buildPaginationMeta(page, limit, items.length);
  return {
    items: items.slice(meta.skip, meta.skip + meta.limit),
    meta,
  };
}
