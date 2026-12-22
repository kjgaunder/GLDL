import { describe as d, it, expect } from 'vitest';
import { analyze, describe, seedRanges, fateOf } from '../lib/playoffPicture';
import type { OTeam, Played, Remaining } from '../lib/odds';

const T = (k: string, div = 1): OTeam => ({ key: k, div, ppg: 100, sd: 20 });
const W = (a: string, b: string): Played => ({ a, b, aPts: 110, bPts: 90 });

d('playoff picture', () => {
  it('seed ranges: a two-way tie uses head-to-head, otherwise points decide (unknown ahead of time)', () => {
    const teams = [T('A'), T('B'), T('C')];
    const r = seedRanges(teams, [W('A', 'C'), W('B', 'C'), W('A', 'B'), W('C', 'A'), W('C', 'B'), W('B', 'A')], true);
    expect(r.get('A')).toEqual({ best: 1, worst: 3 }); // three-way tie
    const r2 = seedRanges(teams, [W('A', 'B'), W('A', 'C'), W('B', 'C')], true);
    expect(r2.get('A')).toEqual({ best: 1, worst: 1 });
    expect(fateOf({ best: 3, worst: 4 }, 3, 1)).toBe('tb');
  });
  it('who to root for and clinch lines in a final week', () => {
    // 4 teams, cut 2, no bye. A 2-0, B 1-1, C 1-1, D 0-2. Final week: A vs B, C vs D.
    const teams = ['A', 'B', 'C', 'D'].map((k) => T(k));
    const played = [W('A', 'C'), W('A', 'D'), W('B', 'D'), W('C', 'B')];
    const rem: Remaining[] = [{ a: 'A', b: 'B', week: 3 }, { a: 'C', b: 'D', week: 3 }];
    const p = analyze(teams, played, rem, 2, 0, true);
    expect(p.exact).toBe(true);
    // B wants to beat A and wants D to beat C
    const [g1, g2] = p.cond.get('B')!;
    expect(g1[1]).toBeGreaterThan(g1[0]);
    expect(g2[1]).toBeGreaterThan(g2[0]);
    const st = p.next!.status.get('B')!;
    const line = describe(2, (c) => st[c] === 'clinched');
    expect(line).not.toBeNull();
    // A clinches with a win (a loss can leave a three-way tie that points decide)
    const a = describe(2, (c) => p.next!.status.get('A')![c] === 'clinched')!;
    expect(a.any.some((t) => t.length === 1 && t[0].game === 0 && t[0].aWins)).toBe(true);
    expect(p.next!.status.get('A')!.some((s) => s === 'eliminated')).toBe(false);
  });
  it('describe finds OR of single results', () => {
    const r = describe(2, (c) => (c & 1) === 1 || (c & 2) === 0)!;
    expect(r.any).toHaveLength(2);
    expect(describe(1, () => true)!.all).toBe(true);
  });
  it('runs 16 games of a 10-team divisional league fast enough', () => {
    const teams = Array.from({ length: 10 }, (_, i) => T(`T${i}`, i < 5 ? 1 : 2));
    const played: Played[] = []; for (let w = 0; w < 11; w++) for (let i = 0; i < 5; i++) played.push(W(`T${(i + w) % 10}`, `T${(9 - i + w) % 10}`));
    const rem: Remaining[] = []; for (let w = 12; w <= 14; w++) for (let i = 0; i < 5; i++) rem.push({ a: `T${(i + w) % 10}`, b: `T${(9 - i + w) % 10}`, week: w });
    const t0 = Date.now(); const p = analyze(teams, played, rem.slice(0, 15), 3, 1, true);
    expect(p.exact).toBe(true);
    expect(Date.now() - t0).toBeLessThan(8000);
    console.log('15 games ms', Date.now() - t0);
  });
});

import { raceLines } from '../lib/playoffPicture';
d('race lines', () => {
  it('says what clinches next week in plain words', () => {
    const teams = ['A', 'B', 'C', 'D'].map((k) => T(k));
    const played = [W('A', 'C'), W('A', 'D'), W('B', 'D'), W('C', 'B')];
    const rem: Remaining[] = [{ a: 'A', b: 'B', week: 3 }, { a: 'C', b: 'D', week: 3 }];
    const p = analyze(teams, played, rem, 2, 0, true);
    const L = raceLines(p, 'A', (k) => `Team ${k}`, 'A', 0)!;
    expect(L.clinch).toMatch(/^A makes the playoffs with a win/);
    expect(L.already).toBeNull();
  });
});
