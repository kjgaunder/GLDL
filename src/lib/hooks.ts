import { useCallback, useEffect, useRef, useState } from 'react';

export interface AsyncState<T> { data?: T; error?: Error; loading: boolean; updatedAt?: number; /** the data shown answers the question before this one (a new one is loading) */ stale?: boolean; refresh: (force?: boolean) => void }

const WAITING = 'waiting';
/** What a loader returns when something it needs hasn't arrived: it goes on loading, and nothing shows as empty or
 *  failed in the meantime. If the thing it needs failed, so does this. */
export const waitFor = (up?: { error?: Error; loading: boolean }): Promise<never> => Promise.reject(up?.error && !up.loading ? up.error : new Error(WAITING));
/** Its first answer is in, or it failed. Later refreshes don't undo it, so a page never drops back to loading. */
export const arrived = (s: AsyncState<unknown>) => s.data !== undefined || (!s.loading && !!s.error);
/** It has the answer to what's being asked now (this season, this player), or it failed. */
export const settled = (s: AsyncState<unknown>) => (s.data !== undefined && !s.stale) || (!s.loading && !!s.error);
/** No answer at all from the network (offline, or the site it asked is down): worth asking again. */
const noAnswer = (e?: Error) => !!e && ((e as { kind?: string }).kind === 'network' || Number((e as { status?: number }).status) >= 500 || e.name === 'TypeError');

// Last result per cache key, kept for the whole visit: a page you come back to shows its data on the first
// frame (no loading flash) while it checks for anything newer.
const lastResult = new Map<string, { data: unknown; updatedAt: number }>();

/** Runs fn; optionally polls (faster when the tab is visible). With cacheKey, a remount starts from the last result. */
export function useAsync<T>(fn: (force: boolean) => Promise<T>, deps: unknown[], poll?: { visibleMs: number; hiddenMs?: number }, cacheKey?: string): AsyncState<T> {
  const [{ of, done, ...s }, set] = useState<{ data?: T; error?: Error; loading: boolean; updatedAt?: number; /** the run its data came from */ of?: unknown; /** the last run to finish, either way */ done?: unknown }>(() => {
    const hit = cacheKey ? lastResult.get(cacheKey) : undefined;
    return hit ? { data: hit.data as T, loading: true, updatedAt: hit.updatedAt, of: lastResult } : { loading: true };
  });
  const keyRef = useRef(cacheKey);
  keyRef.current = cacheKey;
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const run = useCallback((force = false) => {
    let alive = true;
    set((p) => ({ ...p, loading: true }));
    fnRef.current(force).then((data) => { if (!alive) return; const updatedAt = Date.now(); if (keyRef.current) lastResult.set(keyRef.current, { data, updatedAt }); set({ data, loading: false, updatedAt, of: run, done: run }); }, (error: Error) => alive && set((p) => (error?.message === WAITING ? { ...p, error: undefined, loading: true } : { ...p, error, loading: false, done: run })));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  const first = useRef(run);
  useEffect(() => run(false), [run]);
  // the connection dropped and there's nothing to show: ask again when it's back, and once a minute while the page is open
  const lost = s.data === undefined && !s.loading && noAnswer(s.error) ? s.error : undefined;
  useEffect(() => {
    if (!lost) return;
    const again = () => { if (document.visibilityState !== 'hidden') run(true); }, t = setInterval(again, 60_000);
    window.addEventListener('online', again); document.addEventListener('visibilitychange', again);
    return () => { clearInterval(t); window.removeEventListener('online', again); document.removeEventListener('visibilitychange', again); };
  }, [lost, run]);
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
  return { ...s, loading: s.loading || (done !== undefined && done !== run), stale: s.data !== undefined && of !== run && !(of === lastResult && first.current === run), refresh: run };
}

/** A load that needs something from another one first (the season, the league's games). */
export function useAfter<T>(up: { error?: Error; loading: boolean }, ready: unknown, fn: (force: boolean) => Promise<T>, deps: unknown[], poll?: { visibleMs: number; hiddenMs?: number }, cacheKey?: string): AsyncState<T> {
  return useAsync((force) => (ready ? fn(force) : waitFor(up)), [...deps, !!ready, !ready && !up.loading ? up.error : undefined], poll, cacheKey);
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
