import { useCallback, useEffect, useRef, useState } from 'react';

export interface AsyncState<T> { data?: T; error?: Error; loading: boolean; updatedAt?: number; refresh: (force?: boolean) => void }

/** Runs fn; optionally polls (faster when the tab is visible). */
export function useAsync<T>(fn: (force: boolean) => Promise<T>, deps: unknown[], poll?: { visibleMs: number; hiddenMs?: number }): AsyncState<T> {
  const [s, set] = useState<{ data?: T; error?: Error; loading: boolean; updatedAt?: number }>({ loading: true });
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const run = useCallback((force = false) => {
    let alive = true;
    set((p) => ({ ...p, loading: true }));
    fnRef.current(force).then((data) => alive && set({ data, loading: false, updatedAt: Date.now() }), (error) => alive && set((p) => ({ ...p, error, loading: false })));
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
