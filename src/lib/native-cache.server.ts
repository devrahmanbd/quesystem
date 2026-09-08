/**
 * Zero-Fee Native In-Memory Tagged Cache & ETag Engine
 *
 * Provides high-speed, zero-cost HTTP microcaching directly inside the
 * self-hosted Node.js / Nitro runtime without requiring paid CDN subscriptions
 * (Cloudflare, Akamai, etc.).
 *
 * Features:
 * - Deterministic ETag generation with 304 Not Modified validation
 * - Tag-indexed in-memory cache storage (Map + Set inverse index)
 * - Granular tag-based cache invalidation (e.g. "tenant:xyz", "page:home")
 * - Configurable TTL + stale-while-revalidate window
 * - Zero external cloud dependencies
 */

import crypto from "node:crypto";

export interface CacheEntry<T = unknown> {
  key: string;
  value: T;
  etag: string;
  tags: string[];
  createdAt: number;
  expiresAt: number;
  staleUntil: number;
}

export interface SetCacheOptions {
  ttlSeconds?: number;
  swrSeconds?: number;
  tags?: string[];
  etag?: string;
}

export interface CacheGetResult<T = unknown> {
  value: T;
  etag: string;
  isStale: boolean;
}

export interface CacheMetrics {
  size: number;
  hits: number;
  misses: number;
  staleHits: number;
  purges: number;
  maxEntries: number;
}

export class NativeTagCache {
  private readonly store = new Map<string, CacheEntry>();
  private readonly tagIndex = new Map<string, Set<string>>();
  private readonly maxEntries: number;

  private hits = 0;
  private misses = 0;
  private staleHits = 0;
  private purges = 0;

  constructor(maxEntries = 5000) {
    this.maxEntries = maxEntries;
  }

  /**
   * Generates a deterministic ETag for arbitrary strings or serializable objects.
   */
  public generateETag(content: string | Buffer | object): string {
    const raw =
      typeof content === "string"
        ? content
        : Buffer.isBuffer(content)
          ? content
          : JSON.stringify(content);

    const hash = crypto.createHash("sha1").update(raw).digest("hex").slice(0, 16);
    return `"${hash}"`;
  }

  /**
   * Checks if an incoming client If-None-Match header matches the current ETag.
   */
  public isNotModified(clientHeader: string | null | undefined, currentETag: string): boolean {
    if (!clientHeader) return false;
    const candidates = clientHeader
      .split(",")
      .map((s) => s.trim().replace(/^W\//, ""));
    const cleanETag = currentETag.replace(/^W\//, "");
    return candidates.includes("*") || candidates.includes(cleanETag);
  }

  /**
   * Retrieves an item from cache, identifying if it is fresh or stale.
   */
  public get<T>(key: string): CacheGetResult<T> | null {
    const entry = this.store.get(key) as CacheEntry<T> | undefined;
    if (!entry) {
      this.misses++;
      return null;
    }

    const now = Date.now();

    // Expired past stale window -> evict
    if (now > entry.staleUntil) {
      this.delete(key);
      this.misses++;
      return null;
    }

    // Stale but within SWR grace window
    if (now > entry.expiresAt) {
      this.staleHits++;
      return {
        value: entry.value,
        etag: entry.etag,
        isStale: true,
      };
    }

    this.hits++;
    return {
      value: entry.value,
      etag: entry.etag,
      isStale: false,
    };
  }

  /**
   * Stores an item with associated tags and TTL.
   */
  public set<T>(key: string, value: T, options: SetCacheOptions = {}): CacheEntry<T> {
    const now = Date.now();
    const ttlSeconds = options.ttlSeconds ?? 60;
    const swrSeconds = options.swrSeconds ?? 300;
    const tags = options.tags ?? [];
    const etag = options.etag ?? this.generateETag(value as string | object);

    // Evict oldest if full (FIFO guard)
    if (this.store.size >= this.maxEntries && !this.store.has(key)) {
      const firstKey = this.store.keys().next().value;
      if (firstKey) this.delete(firstKey);
    }

    const entry: CacheEntry<T> = {
      key,
      value,
      etag,
      tags,
      createdAt: now,
      expiresAt: now + ttlSeconds * 1000,
      staleUntil: now + (ttlSeconds + swrSeconds) * 1000,
    };

    // Remove prior tags mapping if key already existed
    this.removeKeyFromTags(key);

    this.store.set(key, entry as CacheEntry);

    // Index tags
    for (const tag of tags) {
      let set = this.tagIndex.get(tag);
      if (!set) {
        set = new Set<string>();
        this.tagIndex.set(tag, set);
      }
      set.add(key);
    }

    return entry;
  }

  /**
   * Purges all cache entries tagged with any of the specified tags.
   * Returns the count of purged keys.
   */
  public invalidateTags(tags: string[]): number {
    const keysToPurge = new Set<string>();

    for (const tag of tags) {
      const keys = this.tagIndex.get(tag);
      if (keys) {
        for (const k of keys) keysToPurge.add(k);
        this.tagIndex.delete(tag);
      }
    }

    for (const key of keysToPurge) {
      this.delete(key);
    }

    this.purges += keysToPurge.size;
    return keysToPurge.size;
  }

  /**
   * Removes a single key.
   */
  public delete(key: string): boolean {
    this.removeKeyFromTags(key);
    return this.store.delete(key);
  }

  /**
   * Clears the entire cache.
   */
  public clear(): void {
    this.store.clear();
    this.tagIndex.clear();
  }

  /**
   * Returns runtime metrics.
   */
  public getMetrics(): CacheMetrics {
    return {
      size: this.store.size,
      hits: this.hits,
      misses: this.misses,
      staleHits: this.staleHits,
      purges: this.purges,
      maxEntries: this.maxEntries,
    };
  }

  private removeKeyFromTags(key: string): void {
    const existing = this.store.get(key);
    if (!existing) return;

    for (const tag of existing.tags) {
      const set = this.tagIndex.get(tag);
      if (set) {
        set.delete(key);
        if (set.size === 0) this.tagIndex.delete(tag);
      }
    }
  }
}

/** Global singleton instance for the process runtime */
export const nativeCache = new NativeTagCache(5000);
