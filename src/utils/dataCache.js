const memCache = new Map();
const PREFIX = 'pt_cache_v1:';

/**
 * Reads cached data from memory or sessionStorage.
 * @returns {{ data: any, isFresh: boolean } | null}
 */
export function getCached(key, maxAgeMs = 45000) {
  let entry = memCache.get(key);
  if (!entry) {
    try {
      const raw = sessionStorage.getItem(PREFIX + key);
      if (raw) {
        entry = JSON.parse(raw);
        memCache.set(key, entry);
      }
    } catch {}
  }
  if (!entry) return null;
  return {
    data: entry.data,
    isFresh: Date.now() - entry.ts < maxAgeMs,
  };
}

export function setCached(key, data) {
  const entry = { data, ts: Date.now() };
  memCache.set(key, entry);
  try {
    sessionStorage.setItem(PREFIX + key, JSON.stringify(entry));
  } catch {}
}

export function invalidateCache(key) {
  memCache.delete(key);
  try {
    sessionStorage.removeItem(PREFIX + key);
  } catch {}
}

export function clearAllCache() {
  memCache.clear();
  try {
    Object.keys(sessionStorage).forEach((k) => {
      if (k.startsWith(PREFIX)) sessionStorage.removeItem(k);
    });
  } catch {}
}
