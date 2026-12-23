import { describe, it, expect } from 'vitest';
import { buildPicks, exactOdds, simulateDraw, roundOrder, keeperCuts } from '../lib/lottery';
import { mulberry32 } from '../lib/schedule';
import { readFileSync } from 'node:fs';

const np = [{ team: 'colin', roster: 5 }, { team: 'foreigns', roster: 9 }, { team: 'jake', roster: 6 }, { team: 'john', roster: 3 }];

describe('G1 lottery engine', () => {
  it('reads base and bonus separately; a traded pick stays at base entries with no bonus', () => {
    const { picks, flags } = buildPicks('2027', np, { colin: 8, foreigns: 7, jake: 9, john: 10 }, (r) => (r === 9 ? { team: 'kyle', traded: true } : { team: np.find((x) => x.roster === r)!.team, traded: false }));
    expect(picks.map((p) => [p.base, p.bonus, p.entries])).toEqual([[11, 1, 12], [12, 0, 12], [13, 0, 13], [14, 0, 14]]);
    expect(picks[1].current_team).toBe('kyle');
    expect(picks[1].traded).toBe(true);
    expect(flags.some((f) => f.includes('traded'))).toBe(false); // the rule is settled, nothing for officials to rule on
  });
  it('flags unknown bonuses before the losers bracket is final', () => {
    const { flags } = buildPicks('2027', np, {}, (r) => ({ team: String(r), traded: false }));
    expect(flags).toHaveLength(4);
  });
  it('counts a bonus entry as soon as it is locked in: opening-game winners can finish no worse than 8th', () => {
    const own = (r: number) => ({ team: String(r), traded: false });
    const { picks, flags } = buildPicks('2027', np, { colin: [7, 8], foreigns: [7, 8], jake: [9, 10], john: [9, 10] }, (r) => (r === 5 ? { team: '3', traded: true } : own(r)));
    expect(picks.map((p) => [p.base, p.bonus, p.bonusMax, p.entries, p.bonusKnown])).toEqual([[11, 0, 0, 11, true], [12, 1, 2, 13, false], [13, 0, 0, 13, true], [14, 0, 0, 14, true]]);
    expect(flags).toEqual(['foreigns: 1 bonus entry locked in, 2 for finishing 7th']);
  });
  it('exact odds: 1.01 equals entries / total; every slot and every pick sums to 1', () => {
    const picks = [{ pick_id: 'a', entries: 13 }, { pick_id: 'b', entries: 12 }, { pick_id: 'c', entries: 13 }, { pick_id: 'd', entries: 14 }];
    const o = exactOdds(picks);
    expect(o.a[0]).toBeCloseTo(13 / 52);
    for (let s = 0; s < 4; s++) expect(picks.reduce((t, p) => t + o[p.pick_id][s], 0)).toBeCloseTo(1);
    for (const p of picks) expect(o[p.pick_id].reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });
  it('one manager can win several picks; only the winning pick leaves the pool', () => {
    const { picks } = buildPicks('2027', np, { colin: 7, foreigns: 8, jake: 9, john: 10 }, (r) => ({ team: r === 9 || r === 3 ? 'kyle' : String(r), traded: r === 9 || r === 3 }));
    const r = simulateDraw(picks, mulberry32(4));
    expect(new Set(r.map((x) => x.pick_id)).size).toBe(4);
    expect(r[1].pool_total).toBe(r[0].pool_total - r[0].entries);
    expect(r.filter((x) => x.current_team === 'kyle').length).toBe(2);
  });
  it('simulation frequencies match exact odds', () => {
    const picks = buildPicks('2027', np, { colin: 7, foreigns: 8, jake: 9, john: 10 }, (r) => ({ team: String(r), traded: false })).picks;
    const o = exactOdds(picks); const rng = mulberry32(99); const n = 20000; const c: Record<string, number> = {};
    for (let i = 0; i < n; i++) { const r = simulateDraw(picks, rng); c[r[0].pick_id] = (c[r[0].pick_id] ?? 0) + 1; }
    for (const p of picks) expect(c[p.pick_id] / n).toBeCloseTo(o[p.pick_id][0], 1);
  });
  it('the simulator is isolated: no network or database code', () => {
    const src = readFileSync(new URL('../lib/lottery.ts', import.meta.url), 'utf8');
    expect(src).not.toMatch(/supabase|fetch\(|sleeper/i);
  });
});

describe('G2 draft order', () => {
  const finals = { champ: 1, ru: 2, third: 3, fourth: 4, f5: 5, f6: 6, s7: 7, s8: 8, s9: 9, s10: 10 };
  it('round 1: lottery, Wild Card losers by reverse regular-season standing, 4th, 3rd, runner-up, champion', () => {
    expect(roundOrder(1, finals, ['f6', 'f5'], ['s9', 's10', 's7', 's8'])).toEqual(['s9', 's10', 's7', 's8', 'f6', 'f5', 'fourth', 'third', 'ru', 'champ']);
  });
  it('rounds 2–7 follow reverse final placement, unaffected by the lottery, with Wild Card losers ordered by regular season', () => {
    expect(roundOrder(2, finals, ['f6', 'f5'])).toEqual(['s10', 's9', 's8', 's7', 'f6', 'f5', 'fourth', 'third', 'ru', 'champ']);
  });
});

describe('2026–27 edition draft order (E3, F6) for the 2027 draft', () => {
  const finals = { champ: 1, ru: 2, third: 3, fourth: 4, f5: 5, f6: 6, s7: 7, s8: 8, s9: 9, s10: 10 };
  it('picks 1.05–1.10 follow reverse Championship bracket finish, so the fifth-place game counts', () => {
    expect(roundOrder(1, finals, [], ['s9', 's10', 's7', 's8'])).toEqual(['s9', 's10', 's7', 's8', 'f6', 'f5', 'fourth', 'third', 'ru', 'champ']);
  });
  it('rounds 2–7 follow reverse final standings', () => {
    expect(roundOrder(3, finals, [])).toEqual(['s10', 's9', 's8', 's7', 'f6', 'f5', 'fourth', 'third', 'ru', 'champ']);
  });
});

describe('D2 keeper cuts', () => {
  it('counts IR players toward the 20-player limit', () => {
    expect(keeperCuts(29, 3)).toEqual({ total: 29, ir: 3, cuts: 9 });
    expect(keeperCuts(18, 0).cuts).toBe(0);
  });
});
