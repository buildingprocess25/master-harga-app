export const CACHE_TAGS = {
  REF_CABANG: "ref-cabang",
  REF_DIVISI: "ref-divisi",
  REF_FILTER_OPTIONS: "ref-filter-options",
  REF_KATALOG_OPTIONS: "ref-katalog-options",
} as const;

const MAX_CACHE_ENTRIES = 200;

interface CacheEntry {
  value: unknown;
  expiresAt: number;
  tags: Set<string>;
}

interface CacheStore {
  entries: Map<string, CacheEntry>;
  inFlight: Map<string, Promise<unknown>>;
}

const globalForCache = globalThis as unknown as {
  __spartaCacheStore?: CacheStore;
};

function getStore(): CacheStore {
  if (!globalForCache.__spartaCacheStore) {
    globalForCache.__spartaCacheStore = {
      entries: new Map(),
      inFlight: new Map(),
    };
  }
  return globalForCache.__spartaCacheStore;
}

function evictIfNeeded(entries: Map<string, CacheEntry>) {
  if (entries.size < MAX_CACHE_ENTRIES) return;
  const now = Date.now();
  for (const [key, entry] of entries) {
    if (entry.expiresAt <= now) {
      entries.delete(key);
    }
  }
  while (entries.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = entries.keys().next().value;
    if (oldestKey === undefined) break;
    entries.delete(oldestKey);
  }
}

export async function cachedQuery<T>(options: {
  key: string;
  ttlMs: number;
  tags?: readonly string[];
  loader: () => Promise<T>;
}): Promise<T> {
  const { key, ttlMs, tags = [], loader } = options;
  const store = getStore();
  const now = Date.now();

  const existing = store.entries.get(key);
  if (existing && existing.expiresAt > now) {
    return existing.value as T;
  }
  if (existing) {
    store.entries.delete(key);
  }

  const pending = store.inFlight.get(key);
  if (pending) {
    return pending as Promise<T>;
  }

  const promise = loader()
    .then((value) => {
      evictIfNeeded(store.entries);
      store.entries.set(key, {
        value,
        expiresAt: Date.now() + ttlMs,
        tags: new Set(tags),
      });
      return value;
    })
    .finally(() => {
      store.inFlight.delete(key);
    });

  store.inFlight.set(key, promise);
  return promise;
}

export function invalidateCacheTags(...tags: string[]): number {
  if (tags.length === 0) return 0;
  const store = getStore();
  const target = new Set(tags);
  let removed = 0;

  for (const [key, entry] of store.entries) {
    let matched = false;
    for (const t of entry.tags) {
      if (target.has(t)) {
        matched = true;
        break;
      }
    }
    if (matched) {
      store.entries.delete(key);
      removed += 1;
    }
  }

  return removed;
}

export function clearAllCache(): void {
  const store = getStore();
  store.entries.clear();
  store.inFlight.clear();
}

export function getCacheStats(): { size: number; inFlight: number } {
  const store = getStore();
  return {
    size: store.entries.size,
    inFlight: store.inFlight.size,
  };
}
