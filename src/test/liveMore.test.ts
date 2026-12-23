import { describe, it, expect } from 'vitest';
import { delayed, leadChanges, liveWin, marginSeries, placesIfHold, playerLeaders, pointsSince, remainingFor, teamProjection } from '../lib/liveMore';
import type { LTeam, Snap } from '../lib/live';

const T = (r: number, m: number | null, pp: Record<string, number>, s = Object.keys(pp)): LTeam => ({ r, m, s, pp, p: s.reduce((a, p) => a + (pp[p] ?? 0), 0) });
const snap = (ts: number, teams: LTeam[]): Snap => ({ ts, teams });

describe('GLDL LIVE phase 2', () => {
  it('remaining points: full projection before kickoff, the rest while playing, none when done, unknown without a projection', () => {
    expect(remainingFor(3, 12, 'to play')).toBe(12);
    expect(remainingFor(5, 12, 'playing')).toBe(7);
    expect(remainingFor(20, 12, 'playing')).toBe(0);
    expect(remainingFor(20, undefined, 'done')).toBe(0);
    expect(remainingFor(0, undefined, 'to play')).toBeNull();
  });
  it('projection is unavailable (not guessed) when more than two starters have no projection', () => {
    const t = T(1, 1, { a: 1, b: 1, c: 1, d: 1 });
    expect(teamProjection(t, () => undefined, () => 'to play').final).toBeNull();
    expect(teamProjection(t, (p) => (p === 'a' || p === 'b' ? 10 : undefined), () => 'to play').final).toBe(4 + 20);
  });
  it('win chance is decided once nobody is left and the gap is wide, and null without projections', () => {
    const a = T(1, 1, { x: 100 }), b = T(2, 1, { y: 50 });
    const done = { final: 0, remaining: 0, missing: 0 };
    expect(liveWin(a, { ...done, final: 100 }, b, { ...done, final: 50 })).toBe(1);
    expect(liveWin(a, { final: null, remaining: null, missing: 3 }, b, done)).toBeNull();
  });
  it('momentum: margin series, points since a time and lead changes', () => {
    const s = [snap(0, [T(1, 1, { a: 0 }), T(2, 1, { b: 0 })]), snap(60_000, [T(1, 1, { a: 6 }), T(2, 1, { b: 0 })]), snap(120_000, [T(1, 1, { a: 6 }), T(2, 1, { b: 9 })])];
    expect(marginSeries(s, 1, 2).map((x) => x.m)).toEqual([0, 6, -3]);
    expect(pointsSince(s, 2, 60_000)).toBe(9);
    expect(marginSeries(Array.from({ length: 100 }, (_, i) => snap(i * 1000, [T(1, 1, { a: i }), T(2, 1, { b: 0 })])), 1, 2, 10)).toHaveLength(10);
    expect(leadChanges([{ id: 'x', ts: 1, kind: 'lead', r: 2, opp: 1, parts: [], at: [] }, { id: 'y', ts: 1, kind: 'lead', r: 3, opp: 4, parts: [], at: [] }, { id: 'z', ts: 2, kind: 'td', r: 1, opp: 2, parts: [], at: [], also: [{ kind: 'lead', r: 1, opp: 2 }] }], 1, 2)).toBe(2);
  });
  it('leaders: starters only, gains since the first snapshot', () => {
    const s = [snap(0, [T(1, 1, { a: 5, z: 0 }, ['a'])]), snap(1, [T(1, 1, { a: 9, z: 30 }, ['a'])])];
    const L = playerLeaders(s);
    expect(L.week).toEqual([{ pid: 'a', r: 1, pts: 9 }]);
    expect(L.gained).toEqual([{ pid: 'a', r: 1, pts: 4 }]);
  });
  it('spoiler delay keeps only old enough snapshots, always at least the baseline', () => {
    const s = [snap(1000, []), snap(20_000, []), snap(50_000, [])];
    expect(delayed(s, 30, 60_000).map((x) => x.ts)).toEqual([1000, 20_000]);
    expect(delayed(s, 120, 60_000).map((x) => x.ts)).toEqual([1000]);
    expect(delayed(s, 0, 60_000)).toBe(s);
  });
  it('division places if the scores hold; byes are ignored', () => {
    const teams = [{ key: 'A', r: 1, div: 1 }, { key: 'B', r: 2, div: 1 }, { key: 'C', r: 3, div: 1 }];
    const played = [{ a: 'A', b: 'B', aPts: 100, bPts: 90 }, { a: 'B', b: 'C', aPts: 100, bPts: 90 }, { a: 'C', b: 'A', aPts: 95, bPts: 90 }];
    const now = snap(0, [T(1, null, { x: 0 }), T(2, 7, { y: 120 }), T(3, 7, { z: 80 })]);
    const st = placesIfHold(teams, played, now, true);
    expect(st.find((x) => x.r === 2)!.after).toBe(1);
    expect(st.every((x) => x.before >= 1 && x.after >= 1)).toBe(true);
  });
});
