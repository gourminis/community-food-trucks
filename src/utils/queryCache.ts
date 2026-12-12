/**
 * Global Query and Data Cache Manager
 * Provides in-memory query caching, invalidation, and complete cache purging on logout.
 */

type CacheSubscriber = () => void;

interface CacheEntry<T = unknown> {
  data: T;
  timestamp: number;
  ttl?: number;
  tags?: string[];
}

class QueryCache {
  private store: Map<string, CacheEntry> = new Map();
  private subscribers: Set<CacheSubscriber> = new Set();
  private tagIndex: Map<string, Set<string>> = new Map();

  /**
   * Store data in query cache
   */
  set<T>(key: string, data: T, options?: { ttl?: number; tags?: string[] }): void {
    const entry: CacheEntry<T> = {
      data,
      timestamp: Date.now(),
      ttl: options?.ttl,
      tags: options?.tags,
    };

    this.store.set(key, entry);

    // Update tag index
    if (options?.tags) {
      for (const tag of options.tags) {
        if (!this.tagIndex.has(tag)) {
          this.tagIndex.set(tag, new Set());
        }
        this.tagIndex.get(tag)!.add(key);
      }
    }
  }

  /**
   * Retrieve cached data if valid and not expired
   */
  get<T>(key: string): T | undefined {
    const entry = this.store.get(key) as CacheEntry<T> | undefined;
    if (!entry) return undefined;

    if (entry.ttl && Date.now() - entry.timestamp > entry.ttl) {
      this.delete(key);
      return undefined;
    }

    return entry.data;
  }

  /**
   * Check if non-expired key exists in cache
   */
  has(key: string): boolean {
    return this.get(key) !== undefined;
  }

  /**
   * Invalidate a single key
   */
  delete(key: string): boolean {
    const entry = this.store.get(key);
    if (entry?.tags) {
      for (const tag of entry.tags) {
        this.tagIndex.get(tag)?.delete(key);
      }
    }
    return this.store.delete(key);
  }

  /**
   * Invalidate all queries associated with specific tags
   */
  invalidateByTag(tag: string): void {
    const keys = this.tagIndex.get(tag);
    if (keys) {
      for (const key of keys) {
        this.store.delete(key);
      }
      this.tagIndex.delete(tag);
    }
    this.notifySubscribers();
  }

  /**
   * Clear all entries, indices, and notify subscribers
   */
  clear(): void {
    this.store.clear();
    this.tagIndex.clear();
    this.notifySubscribers();
  }

  /**
   * Complete reset alias matching TanStack / React Query style queryCache.resetQueries() / clear()
   */
  reset(): void {
    this.clear();
    // Dispatch window event for decoupled listeners across the app
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('app_query_cache_reset'));
    }
  }

  /**
   * Get size of active cache
   */
  get size(): number {
    return this.store.size;
  }

  /**
   * Subscribe to cache invalidation / reset events
   */
  subscribe(callback: CacheSubscriber): () => void {
    this.subscribers.add(callback);
    return () => {
      this.subscribers.delete(callback);
    };
  }

  private notifySubscribers(): void {
    for (const callback of this.subscribers) {
      try {
        callback();
      } catch (err) {
        console.error('Error in QueryCache subscriber callback:', err);
      }
    }
  }
}

export const queryCache = new QueryCache();

/**
 * Top-level helper to completely reset the application query cache and notify listeners
 */
export function resetQueryCache(): void {
  queryCache.reset();
}
