'use client';

const memoryCache = new Map<string, { ts: number; data: unknown }>();
const MAX_AGE_MS = 5 * 60 * 1000; // 5 minutes stale-while-revalidate window

export function getCachedData<T>(key: string): T | null {
  const mem = memoryCache.get(key);
  if (mem && Date.now() - mem.ts < MAX_AGE_MS) {
    return mem.data as T;
  }
  if (typeof window !== 'undefined') {
    try {
      const raw = sessionStorage.getItem(`cl_cache_${key}`);
      if (raw) {
        const parsed = JSON.parse(raw) as { ts: number; data: T };
        if (parsed && Date.now() - parsed.ts < MAX_AGE_MS) {
          memoryCache.set(key, parsed);
          return parsed.data;
        }
      }
    } catch {
      // Ignore storage errors
    }
  }
  return null;
}

export function setCachedData<T>(key: string, data: T): void {
  const entry = { ts: Date.now(), data };
  memoryCache.set(key, entry);
  if (typeof window !== 'undefined') {
    try {
      sessionStorage.setItem(`cl_cache_${key}`, JSON.stringify(entry));
    } catch {
      // Ignore quota errors
    }
  }
}

export function invalidateCachePrefix(prefix: string): void {
  for (const k of Array.from(memoryCache.keys())) {
    if (k.startsWith(prefix)) memoryCache.delete(k);
  }
  if (typeof window !== 'undefined') {
    try {
      const fullPrefix = `cl_cache_${prefix}`;
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith(fullPrefix)) {
          sessionStorage.removeItem(k);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }
}
