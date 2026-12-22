import { useCallback, useEffect, useRef, useState } from 'react';

export interface AsyncState<T> { data?: T; error?: Error; loading: boolean; updatedAt?: number; refresh: (force?: boolean) => void }

// Last result per cache key, kept for the whole visit: a page you come back to shows its data on the first
// frame (no loading flash) while it checks for anything newer.
const lastResult = new Map<string, { data: unknown; updatedAt: number }>();

/** Runs fn; optionally polls (faster when the tab is visible). With cacheKey, a remount starts from the last result. */
export function useAsync<T>(fn: (force: boolean) => Promise<T>, deps: unknown[], poll?: { visibleMs: number; hiddenMs?: number }, cacheKey?: string): AsyncState<T> {
  const [s, set] = useState<{ data?: T; error?: Error; loading: boolean; updatedAt?: number }>(() => {
    const hit = cacheKey ? lastResult.get(cacheKey) : undefined;
    return hit ? { data: hit.data as T, loading: true, updatedAt: hit.updatedAt } : { loading: true };
  });
  const keyRef = useRef(cacheKey);
  keyRef.current = cacheKey;
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const run = useCallback((force = false) => {
    let alive = true;
    set((p) => ({ ...p, loading: true }));
    fnRef.current(force).then((data) => { if (!alive) return; const updatedAt = Date.now(); if (keyRef.current) lastResult.set(keyRef.current, { data, updatedAt }); set({ data, loading: false, updatedAt }); }, (error) => alive && set((p) => ({ ...p, error, loading: false })));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => run(false), [run]);
  useEffect(() => {
    if (!poll) return;
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
      const ms = hidden ? poll.hiddenMs ?? 0 : poll.visibleMs;
      if (ms) t = setTimeout(() => { run(true); tick(); }, ms);
    };
    tick();
    const onVis = () => { clearTimeout(t); if (document.visibilityState === 'visible') run(true); tick(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', onVis); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, poll?.visibleMs, poll?.hiddenMs]);
  return { ...s, refresh: run };
}

export function useNow(ms = 30000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const i = setInterval(() => setNow(new Date()), ms); return () => clearInterval(i); }, [ms]);
  return now;
}

export function usePrefersReducedMotion() {
  const [r, setR] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    if (typeof matchMedia === 'undefined') return;
    const m = matchMedia('(prefers-reduced-motion: reduce)');
    const h = () => setR(m.matches); m.addEventListener('change', h); return () => m.removeEventListener('change', h);
  }, []);
  return r;
}

/** useState that remembers the choice on this device (filters, windows, sort orders). Falls back to plain state
 *  when storage is blocked. Only for small JSON values. */
export function usePref<T>(key: string, initial: T): [T, (v: T) => void] {
  const k = `gldl.pref.${key}`;
  const [v, setV] = useState<T>(() => { try { const s = localStorage.getItem(k); return s == null ? initial : (JSON.parse(s) as T); } catch { return initial; } });
  const set = useCallback((x: T) => { setV(x); try { localStorage.setItem(k, JSON.stringify(x)); } catch { /* storage blocked */ } }, [k]);
  return [v, set];
}
