import { describe, expect, it } from 'vitest';
import { buildEvents, isLead, pairs, snapFrom, teamsOf, type KnownPlay, type Snap } from '../lib/live';

const T = (r: number, m: number | null, p: number, pp: Record<string, number>, s = Object.keys(pp)) => ({ r, m, p, s, pp });
const S = (ts: number, teams: ReturnType<typeof T>[], step?: string): Snap => ({ ts, teams, step });
const MIN = 60_000;

describe('GLDL LIVE engine', () => {
  it('treats the first snapshot as a baseline: nothing already on the board is announced', () => {
    expect(buildEvents([S(1, [T(1, 1, 50, { a: 50 }), T(2, 1, 40, { b: 40 })])])).toEqual([]);
  });
  it('puts small changes in one matchup on one line, with the score at that moment', () => {
    const e = buildEvents([S(1, [T(1, 1, 50, { a: 40, c: 10 }), T(2, 1, 40, { b: 40 })]), S(2, [T(1, 1, 53.5, { a: 42, c: 11.5 }), T(2, 1, 41, { b: 41 })])]);
    expect(e).toHaveLength(1);
    expect(e[0].kind).toBe('small');
    expect(e[0].parts.map((p) => [p.pid, p.d, p.total])).toEqual([['a', 2, 42], ['c', 1.5, 11.5], ['b', 1, 41]]);
    expect(e[0].at).toEqual([{ a: 1, b: 2, pa: 53.5, pb: 41 }]);
  });
  it('detects a lead change from Sleeper team totals and names who did it', () => {
    const e = buildEvents([S(1, [T(1, 1, 50, { a: 50 }), T(2, 1, 55, { b: 55 })]), S(2, [T(1, 1, 60.2, { a: 60.2 }), T(2, 1, 55, { b: 55 })])]);
    const l = e.find((x) => x.kind === 'lead')!; expect([l.r, l.opp, l.parts[0].pid]).toEqual([1, 2, 'a']);
    expect(e.some((x) => x.kind === 'swing')).toBe(true); // +10.2 with no play known
  });
  it('uses the official team score even when it differs from the player sum (custom points)', () => {
    const s = snapFrom([{ roster_id: 1, matchup_id: 1, points: 80, custom_points: 85, starters: ['a'], players_points: { a: 80 } }], 1);
    expect(s.teams[0].p).toBe(85);
  });
  it('never pairs a team with a bye, and never announces a newly added player', () => {
    const a = S(1, [T(1, 1, 10, { a: 10 }), T(2, 1, 5, { b: 5 }), T(3, null, 0, { c: 0 })]);
    expect(pairs(a).length).toBe(1);
    expect(buildEvents([a, S(2, [T(1, 1, 10, { a: 10, z: 12 }, ['a']), T(2, 1, 5, { b: 5 }), T(3, null, 0, { c: 0 })])])).toEqual([]);
  });
  it('one card per play: scorer and passer on different teams share it, the kicker only gets the extra point, and it carries the lead change', () => {
    const before = S(0, [T(1, 1, 50, { wr: 10, k: 3 }), T(2, 1, 55, { qb: 20 })]);
    const after = S(2 * MIN, [T(1, 1, 60.4, { wr: 19.4, k: 4 }), T(2, 1, 60.36, { qb: 25.36 })]);
    const play: KnownPlay = { id: '9', ts: MIN, td: true, text: 'WR 34-yard touchdown catch from QB', clock: 'Q2 5:31', parts: [{ pid: 'wr', pts: 9.4 }, { pid: 'qb', pts: 5.36 }, { pid: 'k', pts: 1, what: 'extra point' }] };
    const e = buildEvents([before, after], { plays: [play] });
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ kind: 'td', r: 1, opp: 2, ts: MIN, at: [{ a: 1, b: 2, pa: 60.4, pb: 60.36 }] });
    expect(e[0].parts.map((p) => [p.pid, p.d, p.total])).toEqual([['wr', 9.4, 19.4], ['qb', 5.36, 25.36], ['k', 1, 4]]);
    expect(e[0].also).toEqual([{ kind: 'lead', r: 1, opp: 2 }]);
    expect(isLead(e[0])).toBe(true); expect(teamsOf(e[0]).sort()).toEqual([1, 2]);
  });
  it('shows no score for a play when no update came near it (never the final score)', () => {
    const e = buildEvents([S(0, [T(1, 1, 0, { a: 0 }), T(2, 1, 0, { b: 0 })]), S(90 * MIN, [T(1, 1, 9, { a: 9 }), T(2, 1, 0, { b: 0 })], 'Sun 1:00 PM games final')], { plays: [{ id: '1', ts: 5 * MIN, td: true, text: 'A 3-yard touchdown run', parts: [{ pid: 'a', pts: 6.3 }] }] });
    expect(e.find((x) => x.kind === 'td')!.at).toEqual([]);
    expect(e.find((x) => x.kind === 'window')).toMatchObject({ label: 'Sun 1:00 PM games final', at: [{ pa: 9, pb: 0 }] });
  });
  it('bench points stay off the big cards unless the gain is big; crossing 40 and 100 are noted', () => {
    const e = buildEvents([S(1, [T(1, 1, 95, { a: 38, b: 0, c: 0 }, ['a']), T(2, 1, 90, { d: 90 })]), S(2, [T(1, 1, 101, { a: 44, b: 9, c: 6 }, ['a']), T(2, 1, 90, { d: 90 })])]);
    expect(e.filter((x) => x.kind === 'bench').map((x) => x.parts[0].pid)).toEqual(['b']);
    expect(e.some((x) => x.kind === 'forty' && x.parts[0].pid === 'a')).toBe(true);
    expect(e.some((x) => x.kind === 'club' && x.club === 100)).toBe(true);
  });
  it('a defense opening with points for allowing nothing is not a big gain; a change after the game is a stat correction', () => {
    const e = buildEvents([S(1, [T(1, 1, 0, { DET: 0, a: 9 }), T(2, 1, 5, { b: 5 })]), S(2, [T(1, 1, 10, { DET: 11, a: 8 }), T(2, 1, 5, { b: 5 })])], { over: (p) => p === 'a' });
    expect(e.some((x) => x.kind === 'swing')).toBe(false);
    expect(e.find((x) => x.kind === 'correction')!.parts[0]).toMatchObject({ pid: 'a', d: -1 });
  });
  it('builds the same events every time (no duplicates)', () => {
    const snaps = [S(1, [T(1, 1, 1, { a: 1 }), T(2, 1, 1, { b: 1 })]), S(2, [T(1, 1, 3, { a: 3 }), T(2, 1, 1, { b: 1 })])];
    expect(buildEvents(snaps)).toEqual(buildEvents(snaps));
    expect(new Set(buildEvents(snaps).map((x) => x.id)).size).toBe(buildEvents(snaps).length);
  });
});
