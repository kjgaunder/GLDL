// @vitest-environment jsdom
// What a page is told while its data is on the way: waiting is loading (never "empty" or "failed"), a failure passes
// down to whatever was waiting on it, a refresh never drops a page back to loading, and a lost connection is asked again.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, cleanup, renderHook, waitFor as until } from '@testing-library/react';
import { arrived, settled, useAfter, useAsync } from '../lib/hooks';
import { realError } from '../components/ui';

afterEach(() => { cleanup(); vi.useRealTimers(); });
const deferred = <T,>() => { let ok!: (x: T) => void, no!: (e: Error) => void; const p = new Promise<T>((a, b) => { ok = a; no = b; }); return { p, ok, no }; };
const lost = () => Object.assign(new Error('Could not reach Sleeper'), { kind: 'network' });

describe('loading states', () => {
  it('a load that waits on another one is loading, with nothing empty or failed to show', async () => {
    const first = deferred<string>(), calls: string[] = [];
    const { result } = renderHook(() => { const season = useAsync(() => first.p, []); return useAfter(season, season.data, async () => { calls.push(season.data!); return [season.data!]; }, [season.data]); });
    await act(async () => {});
    expect(result.current.loading).toBe(true); expect(result.current.data).toBeUndefined(); expect(result.current.error).toBeUndefined();
    expect(arrived(result.current)).toBe(false); expect(calls).toEqual([]);
    await act(async () => { first.ok('2026'); });
    await until(() => expect(result.current.data).toEqual(['2026']));
    expect(result.current.loading).toBe(false); expect(calls).toEqual(['2026']);
  });
  it('fails when the thing it waits on fails, and says why', async () => {
    const { result } = renderHook(() => { const season = useAsync(() => Promise.reject(new Error('no league')), []); return useAfter(season, season.data, async () => 1, []); });
    await until(() => expect(result.current.loading).toBe(false));
    expect(realError(result.current)?.message).toBe('no league'); expect(arrived(result.current)).toBe(true);
  });
  it('knows old answers from new ones: a different question is loading at once, a refresh is not', async () => {
    let next = deferred<string>(); next.ok('a');
    const seen: { q: string; data?: string; loading: boolean; settled: boolean; arrived: boolean }[] = [];
    const { result, rerender } = renderHook(({ q }) => { const s = useAsync(() => next.p, [q]); seen.push({ q, data: s.data, loading: s.loading, settled: settled(s), arrived: arrived(s) }); return s; }, { initialProps: { q: '2026' } });
    await until(() => expect(result.current.data).toBe('a'));
    next = deferred(); act(() => { result.current.refresh(true); });
    expect(settled(result.current)).toBe(true); // refreshing the same thing keeps what's shown
    await act(async () => { next.ok('b'); }); await until(() => expect(result.current.data).toBe('b'));
    next = deferred(); seen.length = 0; rerender({ q: '2025' });
    expect(seen[0]).toMatchObject({ q: '2025', data: 'b', loading: true, settled: false, arrived: true }); // from the very first draw
    await act(async () => { next.ok('c'); }); await until(() => expect(settled(result.current)).toBe(true)); expect(result.current.data).toBe('c');
  });
  it('asks again when the connection comes back', async () => {
    let up = false; const fn = vi.fn(async () => { if (!up) throw lost(); return 'here'; });
    const { result } = renderHook(() => useAsync(fn, []));
    await until(() => expect(result.current.error).toBeTruthy()); expect(fn).toHaveBeenCalledTimes(1);
    up = true; await act(async () => { window.dispatchEvent(new Event('online')); });
    await until(() => expect(result.current.data).toBe('here')); expect(result.current.error).toBeUndefined();
  });
  it('leaves a real answer alone: something that doesn’t exist isn’t asked for over and over', async () => {
    const fn = vi.fn(async () => { throw Object.assign(new Error('404'), { kind: 'http', status: 404 }); });
    const { result } = renderHook(() => useAsync(fn, [])); await until(() => expect(result.current.error).toBeTruthy());
    await act(async () => { window.dispatchEvent(new Event('online')); }); expect(fn).toHaveBeenCalledTimes(1);
  });
});
