const store = new Map<string, { value: unknown; expires: number }>();
const ttl = 15 * 60 * 1000;

export function cacheKey(...parts: (string | undefined | null)[]) {
  return parts.map((part) => part ?? "").join("|");
}

export function cached<T>(key: string): T | undefined {
  const entry = store.get(key);
  if (!entry || entry.expires <= Date.now()) { store.delete(key); return; }
  return entry.value as T;
}

export function remember<T>(key: string, value: T) {
  if (store.size > 400) {
    for (const [entry, item] of store) if (item.expires <= Date.now()) store.delete(entry);
  }
  store.set(key, { value, expires: Date.now() + ttl });
}

export function clearSearchCache() { store.clear(); }
