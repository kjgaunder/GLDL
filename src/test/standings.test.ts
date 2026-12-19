import { describe, it, expect } from 'vitest';
import { rankC4, type StandTeam, type H2HGame } from '../lib/standings';

const T = (key: string, w: number, l: number, pf: number, pa = 0, t = 0): StandTeam => ({ key, wins: w, losses: l, ties: t, pf, pa });
const G = (a: string, b: string, aPts: number, bPts: number): H2HGame => ({ a, b, aPts, bPts });

describe('C4 standings', () => {
  it('ranks by winning percentage, ties count as half', () => {
    const r = rankC4([T('a', 7, 7, 1), T('b', 7, 6, 1, 0, 1), T('c', 9, 5, 1)], []);
    expect(r.map((x) => x.team.key)).toEqual(['c', 'b', 'a']);
  });
  it('two-way tie: head-to-head before Points For', () => {
    const r = rankC4([T('alex', 6, 8, 2182.02), T('colin', 6, 8, 1998.18)], [G('alex', 'colin', 100, 120), G('colin', 'alex', 130, 90)]);
    expect(r[0].team.key).toBe('colin');
    expect(r[0].note).toMatch(/head-to-head/);
  });
  it('split head-to-head falls to Points For', () => {
    const r = rankC4([T('alex', 6, 8, 2182.02), T('colin', 6, 8, 1998.18)], [G('alex', 'colin', 100, 120), G('colin', 'alex', 90, 130)]);
    expect(r.map((x) => x.team.key)).toEqual(['alex', 'colin']);
  });
  it('three-way tie: once one team separates, restart head-to-head for the rest', () => {
    // a beats b and c (2-0). Among b,c: c beat b. PF would favor b, but restart uses h2h.
    const games = [G('a', 'b', 110, 100), G('a', 'c', 110, 100), G('c', 'b', 101, 100)];
    const r = rankC4([T('a', 8, 6, 1500), T('b', 8, 6, 2000), T('c', 8, 6, 1600)], games);
    expect(r.map((x) => x.team.key)).toEqual(['a', 'c', 'b']);
  });
  it('multi-way: h2h separates the bottom team, top two restart', () => {
    // a 1-1, b 1-1 vs the group; d 0-2 ... design: a beat b, b beat c?, construct:
    const games = [G('a', 'd', 1, 0), G('b', 'd', 1, 0), G('c', 'd', 1, 0), G('a', 'b', 0, 1), G('b', 'c', 0, 1), G('c', 'a', 0, 1)];
    // a,b,c each 2-1 within group, d 0-3 -> d last; a,b,c restart: circular 1-1 -> PF
    const r = rankC4([T('a', 5, 5, 300), T('b', 5, 5, 200), T('c', 5, 5, 100), T('d', 5, 5, 999)], games);
    expect(r.map((x) => x.team.key)).toEqual(['a', 'c', 'b', 'd']); // PF lifts a, then c beat b on restart
  });
  it('falls through to Points Against, then flags a coin flip', () => {
    const r = rankC4([T('x', 5, 5, 100, 90), T('y', 5, 5, 100, 95)], []);
    expect(r[0].team.key).toBe('y');
    const r2 = rankC4([T('x', 5, 5, 100, 90), T('y', 5, 5, 100, 90)], []);
    expect(r2.every((x) => x.coinFlipNeeded)).toBe(true);
    const r3 = rankC4([T('x', 5, 5, 100, 90), T('y', 5, 5, 100, 90)], [], ['y', 'x']);
    expect(r3[0].team.key).toBe('y');
    expect(r3[0].coinFlipNeeded).toBe(false);
  });
  it('preserves regular-season ties in head-to-head', () => {
    const r = rankC4([T('a', 5, 5, 100), T('b', 5, 5, 200)], [G('a', 'b', 100, 100)]);
    expect(r[0].team.key).toBe('b'); // h2h 0.5-0.5, PF decides
  });
  it('2026–27 F7: no head-to-head step (Points For decides)', () => {
    const games = [G('colin', 'alex', 130, 90), G('colin', 'alex', 120, 100)]; // Colin swept Alex
    const r = rankC4([T('alex', 6, 8, 2182.02), T('colin', 6, 8, 1998.18)], games, [], { headToHead: false });
    expect(r[0].team.key).toBe('alex');
    expect(r[0].note).toMatch(/Points For/);
  });
});
