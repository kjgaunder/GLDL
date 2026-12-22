import { describe, expect, it } from 'vitest';
import { allowedByPos, buildUsage, shareOf, trendOf } from '../lib/share';

const pos: Record<string, string> = { w1: 'WR', w2: 'WR', r1: 'RB', q1: 'QB', k1: 'K' };
const wk = (rows: [string, string, Record<string, number>][]) => ({ s: new Map(rows.map(([p, , st]) => [p, { gp: 1, ...st }])), m: new Map(rows.map(([p, t]) => [p, { team: t }])) });
const W = [
  wk([['w1', 'GB', { rec_tgt: 6, pts: 10 }], ['w2', 'GB', { rec_tgt: 4, pts: 5 }], ['r1', 'GB', { rush_att: 20, rec_tgt: 2, pts: 15 }], ['q1', 'GB', { pts: 20 }], ['k1', 'GB', { pts: 9 }]]),
  wk([['w2', 'GB', { rec_tgt: 8, pts: 12, off_snp: 40, tm_off_snp: 64, rec_rz_tgt: 2 }], ['r1', 'GB', { rush_att: 10, rec_tgt: 0, pts: 8, rush_rz_att: 2 }], ['w1', 'GB', { gp: 0, rec_tgt: 0 }]]),
];
const stats = new Map(W.map((w, i) => [i + 1, w.s])), meta = new Map(W.map((w, i) => [i + 1, w.m]));
const U = buildUsage(stats as never, meta as never, (p) => pos[p], (st) => st.pts ?? 0);

describe('target and touch share', () => {
  it('counts skill players only and only games played', () => {
    expect(U.teams.get(1)!.get('GB')).toEqual({ tgt: 12, att: 20, air: 0, pts: 50, rz: 0 });
    expect(U.players.get('w1')!.map((l) => l.week)).toEqual([1]);
  });
  it('uses the team total from the games he played', () => {
    const s = shareOf(U.players.get('w1')!, U.teams)!;
    expect([s.tgtShare, s.ptsShare]).toEqual([0.5, 0.2]);
    const r = shareOf(U.players.get('r1')!, U.teams)!; // carries 30/30, targets 2/20
    expect([r.attShare, r.tgtShare, r.oppShare]).toEqual([1, 0.1, 32 / 50]);
  });
  it('has no air-yard share when Sleeper has no air yards', () => {
    expect(shareOf(U.players.get('w2')!, U.teams)!.airShare).toBeNull();
  });
  it('snap share and red-zone share only from weeks Sleeper sent them', () => {
    const s = shareOf(U.players.get('w2')!, U.teams)!;
    expect([s.snapShare, s.rzShare]).toEqual([40 / 64, 0.5]);
    expect(shareOf(U.players.get('w1')!, U.teams)!.snapShare).toBeNull();
  });
  it('needs five games for a trend', () => {
    expect(trendOf(U.players.get('w2')!, U.teams)).toBeNull();
  });
  it('points allowed by each defense to a position, per game it played', () => {
    const st = new Map([[1, new Map([['a', { gp: 1, pts: 20 }], ['b', { gp: 1, pts: 10 }]])], [2, new Map([['a', { gp: 1, pts: 30 }]])]]);
    const mt = new Map([[1, new Map([['a', { opp: 'DET' }], ['b', { opp: 'CHI' }]])], [2, new Map([['a', { opp: 'DET' }]])]]);
    const A = allowedByPos(st as never, mt as never, () => 'RB', (x) => x.pts);
    expect(A.avg.get('DET')!.get('RB')).toBe(25); expect(A.rank('DET', 'RB')).toBe(1); expect(A.rank('CHI', 'RB')).toBe(2); expect(A.rank('GB', 'RB')).toBeNull();
  });
});
