// query-cache.ts — key -> {data, fetchedAt, staleAt}. Hooks read through this: return cached
// data instantly, then revalidate in the background when stale (stale-while-revalidate).
// In-flight requests are deduped by key so the same fetch is never issued twice at once.
import { CacheStore, MemoryCacheStore } from "@/core/data/cache/cache-store";
import { PersistentCacheStore } from "@/core/data/cache/persistent-cache-store";

export type CacheEntry<T> = { data: T; fetchedAt: number; staleAt: number };

type Listener = () => void;

/** `staleAt` of an entry that revalidateAll() wants refetched right now. */
export const STALE_NOW = 0;

export class QueryCache {
  constructor(private readonly store: CacheStore = new MemoryCacheStore()) {}

  private inflight = new Map<string, Promise<unknown>>();
  private listeners = new Map<string, Set<Listener>>();

  getEntry<T>(key: string): CacheEntry<T> | undefined {
    return this.store.get(key) as CacheEntry<T> | undefined;
  }

  isStale(key: string): boolean {
    const entry = this.getEntry(key);
    return !entry || entry.staleAt <= Date.now();
  }

  set<T>(key: string, data: T, ttlMs: number): void {
    this.store.set(key, { data, fetchedAt: Date.now(), staleAt: Date.now() + ttlMs });
    this.notify(key);
  }

  subscribe(key: string, listener: Listener): () => void {
    const set = this.listeners.get(key) ?? new Set<Listener>();
    set.add(listener);
    this.listeners.set(key, set);
    return () => {
      set.delete(listener);
    };
  }

  private notify(key: string): void {
    this.listeners.get(key)?.forEach((l) => l());
  }

  /** Dedupe-aware fetch: concurrent callers for the same key share one in-flight promise. */
  async fetch<T>(key: string, fetcher: () => Promise<T>, ttlMs: number): Promise<T> {
    const pending = this.inflight.get(key) as Promise<T> | undefined;
    if (pending) return pending;

    const promise = fetcher()
      .then((data) => {
        this.set(key, data, ttlMs);
        return data;
      })
      .finally(() => {
        this.inflight.delete(key);
      });

    this.inflight.set(key, promise);
    return promise;
  }

  /** Invalidate one exact key, or every key sharing a `prefix:` (build prefixes with cacheKey). */
  invalidate(keyOrPrefix: string): void {
    for (const key of this.store.keys()) {
      if (key === keyOrPrefix || key.startsWith(`${keyOrPrefix}:`)) {
        this.store.delete(key);
        this.notify(key);
      }
    }
  }

  /**
   * Something changed on the server (live-updates.ts): mark every entry stale and tell the mounted
   * queries to refetch. Unlike clear(), nothing is dropped, so screens do not blank or flash.
   */
  revalidateAll(): void {
    // A signed file URL is different on every fetch, which would reload the document being read.
    const live = (key: string) => !key.startsWith("file:");
    for (const key of this.store.keys()) {
      const entry = this.getEntry(key);
      if (entry && live(key)) entry.staleAt = STALE_NOW;
    }
    for (const key of this.listeners.keys()) if (live(key)) this.notify(key);
  }

  /** Clears everything. Call on logout and on role/user switch. */
  clear(): void {
    const keys = this.store.keys();
    this.store.clear();
    keys.forEach((key) => this.notify(key));
  }
}

/** Device-backed store behind the app cache, so a cold launch paints from the last known data. */
const persistentStore = new PersistentCacheStore();

/** One cache for the whole app — import this, never construct your own QueryCache. */
export const queryCache = new QueryCache(persistentStore);

/**
 * Resolves once the persisted entries are in memory. The root layout awaits this with the session
 * and the app status, so no screen renders empty while the device copy is still loading.
 */
export const cacheReady: Promise<void> = persistentStore.hydrate();

/** Default TTLs by data shape. Pass one of these to useQuery, never a hand-typed number. */
export const TTL = {
  static: 5 * 60_000,
  live: 30_000,
  ai: Number.POSITIVE_INFINITY,
} as const;
