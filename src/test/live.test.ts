import { describe, expect, it } from 'vitest';
import { buildEvents, pairs, snapFrom, type Snap } from '../lib/live';
import { demoAction, demoStart, demoStep, seeded } from '../lib/liveDemo';

const T = (r: number, m: number | null, p: number, pp: Record<string, number>, s = Object.keys(pp)) => ({ r, m, p, s, pp });
const S = (ts: number, teams: ReturnType<typeof T>[]): Snap => ({ ts, teams });

describe('GLDL LIVE engine', () => {
  it('treats the first snapshot as a baseline: nothing already on the board is announced', () => {
    expect(buildEvents([S(1, [T(1, 1, 50, { a: 50 }), T(2, 1, 40, { b: 40 })])])).toEqual([]);
  });
  it('reports a player change, its new total and the matchup score', () => {
    const e = buildEvents([S(1, [T(1, 1, 50, { a: 50 }), T(2, 1, 40, { b: 40 })]), S(2, [T(1, 1, 53.5, { a: 53.5 }), T(2, 1, 40, { b: 40 })])]);
    const sc = e.find((x) => x.kind === 'score')!;
    expect([sc.pid, sc.d, sc.total, sc.score]).toEqual(['a', 3.5, 53.5, [53.5, 40]]);
  });
  it('detects a lead change from Sleeper team totals', () => {
    const e = buildEvents([S(1, [T(1, 1, 50, { a: 50 }), T(2, 1, 55, { b: 55 })]), S(2, [T(1, 1, 60.2, { a: 60.2 }), T(2, 1, 55, { b: 55 })])]);
    const l = e.find((x) => x.kind === 'lead')!; expect([l.r, l.opp]).toEqual([1, 2]);
    expect(e.some((x) => x.kind === 'swing')).toBe(true); // +10.2 in one update
  });
  it('uses the official team score even when it differs from the player sum (custom points)', () => {
    const s = snapFrom([{ roster_id: 1, matchup_id: 1, points: 80, custom_points: 85, starters: ['a'], players_points: { a: 80 } }], 1);
    expect(s.teams[0].p).toBe(85);
  });
  it('never pairs a team with a bye, and never announces a newly added player', () => {
    const a = S(1, [T(1, 1, 10, { a: 10 }), T(2, 1, 5, { b: 5 }), T(3, null, 0, { c: 0 })]);
    expect(pairs(a).length).toBe(1);
    const e = buildEvents([a, S(2, [T(1, 1, 10, { a: 10, z: 12 }, ['a']), T(2, 1, 5, { b: 5 }), T(3, null, 0, { c: 0 })])]);
    expect(e).toEqual([]);
  });
  it('marks bench points as bench, crossing 40 and clubs, and counts changes in the same update', () => {
    const e = buildEvents([S(1, [T(1, 1, 95, { a: 38, b: 0 }, ['a']), T(2, 1, 90, { c: 90 })]), S(2, [T(1, 1, 101, { a: 44, b: 7 }, ['a']), T(2, 1, 90, { c: 90 })])]);
    expect(e.some((x) => x.kind === 'bench' && x.pid === 'b')).toBe(true);
    expect(e.some((x) => x.kind === 'forty' && x.pid === 'a')).toBe(true);
    expect(e.some((x) => x.kind === 'club' && x.club === 100)).toBe(true);
    expect(e.filter((x) => x.kind === 'score').every((x) => x.batch === 2)).toBe(true);
  });
  it('builds the same events every time (no duplicates)', () => {
    const snaps = [S(1, [T(1, 1, 1, { a: 1 }), T(2, 1, 1, { b: 1 })]), S(2, [T(1, 1, 3, { a: 3 }), T(2, 1, 1, { b: 1 })])];
    expect(buildEvents(snaps)).toEqual(buildEvents(snaps));
    expect(new Set(buildEvents(snaps).map((x) => x.id)).size).toBe(buildEvents(snaps).length);
  });
  it('demo mode simulates in memory and its actions do what they say', () => {
    const teams = [{ r: 1, m: 1, s: ['a1', 'a2'], bench: ['a3'] }, { r: 2, m: 1, s: ['b1', 'b2'], bench: ['b3'] }];
    const rng = seeded(1); let s = demoStart(teams, 0);
    for (let i = 0; i < 10; i++) s = demoStep(s, i, rng).snap;
    const before = s.teams.map((t) => t.p);
    const lead = demoAction(s, 99, 'lead', rng).snap;
    const leader = (x: Snap) => (x.teams[0].p >= x.teams[1].p ? 1 : 2);
    expect(leader(lead)).not.toBe(before[0] >= before[1] ? 1 : 2);
  });
});
