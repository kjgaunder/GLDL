// Tiny IndexedDB key-value cache with an in-memory layer. Falls back to memory only.
type Entry = { v: unknown; t: number };
const mem = new Map<string, Entry>();
let dbp: Promise<IDBDatabase | null> | null = null;

function db(): Promise<IDBDatabase | null> {
  if (dbp) return dbp;
  dbp = new Promise((res) => {
    try {
      if (typeof indexedDB === 'undefined') return res(null);
      const r = indexedDB.open('gldl-cache', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(null);
    } catch { res(null); }
  });
  return dbp;
}

export async function cacheGet(key: string): Promise<Entry | undefined> {
  const m = mem.get(key);
  if (m) return m;
  const d = await db();
  if (!d) return undefined;
  return new Promise((res) => {
    try {
      const rq = d.transaction('kv').objectStore('kv').get(key);
      rq.onsuccess = () => { const e = rq.result as Entry | undefined; if (e) mem.set(key, e); res(e); };
      rq.onerror = () => res(undefined);
    } catch { res(undefined); }
  });
}

export async function cacheSet(key: string, v: unknown) {
  const e = { v, t: Date.now() };
  mem.set(key, e);
  const d = await db();
  if (!d) return;
  try { d.transaction('kv', 'readwrite').objectStore('kv').put(e, key); } catch { /* quota or private mode */ }
}

export async function cacheClear() {
  mem.clear();
  const d = await db();
  if (d) try { d.transaction('kv', 'readwrite').objectStore('kv').clear(); } catch { /* ignore */ }
}
