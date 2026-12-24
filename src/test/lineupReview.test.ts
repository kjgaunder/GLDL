import { describe, expect, it } from 'vitest';
import { recentForm, reviewLineup } from '../lib/lineupReview';

const pos: Record<string, string[]> = { q1: ['QB'], r1: ['RB'], r2: ['RB'], w1: ['WR'], w2: ['WR'], t1: ['TE'], bq: ['QB'], br: ['RB'], bw: ['WR'], bout: ['RB'] };
const proj: Record<string, number> = { q1: 20, r1: 14, r2: 6, w1: 12, w2: 9, t1: 8, bq: 18, br: 11, bw: 9.5, bout: 30 };
const base = { posOf: (p: string) => pos[p], projOf: (p: string) => proj[p] ?? null, statusOf: (p: string) => (p === 'bout' ? 'Out' : p === 'w1' ? 'Questionable' : null), kick: (p: string) => (p === 't1' ? null : p === 'r1' ? 50 : 200), formOf: () => ({ avg: null, games: 0 }), now: 100 };
const spots = [{ slot: 'QB', pid: 'q1' }, { slot: 'RB', pid: 'r1' }, { slot: 'RB', pid: 'r2' }, { slot: 'WR', pid: 'w1' }, { slot: 'FLEX', pid: 'w2' }, { slot: 'TE', pid: 't1' }, { slot: 'SUPER_FLEX', pid: 'bq' }];

describe('review my lineup', () => {
  it('suggests a bench player only when he fits the spot, can still play and is projected clearly higher', () => {
    const r = reviewLineup({ ...base, spots: spots.slice(0, 6), bench: ['bq', 'br', 'bw', 'bout'] });
    const by = Object.fromEntries(r.rows.map((x) => [x.pid, x]));
    expect(by.r2.swap).toEqual({ pid: 'br', gain: 5 }); // 11 against 6
    expect(by.r1.locked).toBe(true); expect(by.r1.swap).toBeUndefined(); // his game has started: nothing to change
    expect(by.w2.swap).toBeUndefined(); // bw is only half a point higher, and br is already used
    expect(by.q1.swap).toBeUndefined(); // bq is projected lower
    expect([by.t1.flag, by.w1.flag]).toEqual(['bye', 'doubt']);
    expect(r.bench.find((b) => b.pid === 'bout')!.for).toBeUndefined(); // he is out, however big his projection
    expect([r.changes, r.projected, r.after]).toEqual([1, 20 + 14 + 6 + 12 + 9, 20 + 14 + 6 + 12 + 9 + 5]); // the bye week tight end counts for nothing
  });
  it('a starter who is out or on bye gets first call on the bench', () => {
    const r = reviewLineup({ ...base, statusOf: (p) => (p === 'r2' ? 'Out' : null), spots: [{ slot: 'RB', pid: 'r2' }, { slot: 'FLEX', pid: 'w2' }], bench: ['br'] });
    expect(r.rows[0]).toMatchObject({ flag: 'out', swap: { pid: 'br', gain: 11 } });
    expect(r.rows[1].swap).toBeUndefined();
  });
  it('recent form is his last three games played, from the league’s own weekly records', () => {
    const raw = { 1: [{ players: ['x'], players_points: { x: 10 } }], 2: [{ players: ['x'], players_points: { x: 0 } }], 3: [{ players: ['x'], players_points: { x: 20 } }], 4: [{ players: ['x'], players_points: { x: 30 } }], 5: [{ players: ['x'], players_points: { x: 99 } }] };
    expect(recentForm(raw, 5)('x')).toEqual({ avg: 20, games: 3 }); // weeks 4, 3 and 1; the zero in week 2 is a game he didn't play
    expect(recentForm(raw, 5)('nobody')).toEqual({ avg: null, games: 0 });
  });
});
