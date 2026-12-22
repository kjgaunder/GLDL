import { describe, it, expect } from 'vitest';
import { tdKeys, tdOf, teamTd, simulate, deltaFor } from '../lib/td';
import { bonusRules, rescore, distinctPlays, keyAt, type BonusPlay } from '../lib/bonus';
import { rankAt, shares, slotsFor, concentration } from '../lib/monopoly';
import { expendables, isExpendable } from '../lib/expendables';
import { classify, forecast, chanceOf, validate, history, type Hist } from '../lib/boom';
import { missedSaves } from '../pages/AutoSubReview';
import type { Game } from '../lib/model';
import type { SMatchup } from '../lib/sleeper';

const sc = { pass_td: 4, rush_td: 6, rec_td: 6, def_td: 6, rec_td_50p: 5, rush_td_50p: 5, rec: 1, rec_yd: 0.1, rush_yd: 0.1 };
const side = (r: number, pts: number) => ({ rosterId: r, key: `k${r}`, people: [`p${r}`], teamName: `T${r}`, points: pts });
const G = (w: number, a: number, ap: number, b: number, bp: number): Game => ({ id: `g${w}${a}${b}`, season: '2025', weeks: [w], type: 'regular', a: side(a, ap), b: side(b, bp), winner: ap > bp ? 'a' : 'b', final: true });

describe('touchdown dependency', () => {
  it('finds touchdown keys including long-TD bonuses', () => {
    expect(tdKeys(sc)).toEqual({ pass: ['pass_td'], rush: ['rush_td', 'rush_td_50p'], rec: ['rec_td', 'rec_td_50p'], def: ['def_td'] });
    const t = tdOf({ rec_td: 2, rec_td_50p: 1, rush_td: 1 }, sc);
    expect(t.pts).toBe(23); expect(t.count).toBe(3); expect(t.by.rec).toEqual({ pts: 17, count: 2 });
  });
  const games = [G(1, 1, 30, 2, 25)];
  const raw: Record<number, SMatchup[]> = { 1: [{ roster_id: 1, matchup_id: 1, points: 30, starters: ['a'] }, { roster_id: 2, matchup_id: 1, points: 25, starters: ['b'] }] };
  const stats = new Map([[1, new Map([['a', { rec_td: 2, rec: 6, rec_yd: 60 }], ['b', { rec: 7, rec_yd: 180 }]])]]);
  it('a win that came from touchdowns', () => {
    const t = teamTd(games, raw, stats, sc);
    expect(t.find((x) => x.rosterId === 1)!.tdWins).toBe(1); expect(t.find((x) => x.rosterId === 1)!.share).toBeCloseTo(0.4);
  });
  it('simulates touchdowns removed, re-valued, and one player removed', () => {
    expect(simulate(games, raw, stats, sc, { rec: 0 })[0].test).toEqual([18, 25]);
    expect(simulate(games, raw, stats, sc, { rec: 7 })[0].test).toEqual([32, 25]);
    expect(deltaFor('a', { rec_td: 1, rec_td_50p: 1 }, sc, { players: ['a'] })).toBe(-11);
    expect(deltaFor('a', { rec_td: 1, rec_td_50p: 1 }, sc, { rec: 8 })).toBe(2); // bonus kept when TDs still count
  });
});

describe('50+ yard bonus', () => {
  it('reads the league bonus rules and rescores', () => {
    const r = bonusRules(sc); expect(r.map((x) => x.key).sort()).toEqual(['rec_td_50p', 'rush_td_50p']); expect(keyAt(r[0], 40)).toMatch(/_40p$/);
    const games = [G(1, 1, 100, 2, 97)];
    const raw: Record<number, SMatchup[]> = { 1: [{ roster_id: 1, matchup_id: 1, points: 100, starters: ['a'], players: ['a', 'x'] }, { roster_id: 2, matchup_id: 1, points: 97, starters: ['b'], players: ['b'] }] };
    const stats = new Map([[1, new Map([['a', { rec_td_50p: 1 }], ['x', { rush_td_50p: 1 }], ['b', {}]])]]);
    const g = rescore(games, raw, stats, r, 0, 50)[0];
    expect(g.test).toEqual([95, 97]); expect(g.bonus).toEqual([5, 0]); expect(g.bench).toEqual([5, 0]);
  });
  it('counts a pass-and-catch once', () => {
    const p = (kind: BonusPlay['kind'], team: string): BonusPlay => ({ season: '2025', week: 1, pid: kind, kind, count: 1, bonus: 5, base: 0, total: 5, owner: null, started: false, team, longest: null });
    expect(distinctPlays([p('pass', 'DET'), p('rec', 'DET'), p('rush', 'CHI')])).toBe(2);
  });
});

describe('positional monopoly', () => {
  const score = new Map([['r1', 300], ['r2', 250], ['r3', 200], ['w1', 280], ['fa', 260]]);
  const pos = (p: string) => (p.startsWith('r') || p === 'fa' ? 'RB' : 'WR');
  const owner = (p: string) => (p === 'fa' ? null : p === 'r3' ? 2 : 1);
  it('ranks, shares and slots', () => {
    const r = rankAt('RB', score, pos, owner, (p) => p === 'r1');
    expect(r.map((x) => x.pid)).toEqual(['r1', 'fa', 'r2', 'r3']);
    const s = shares(r, 3, [1, 2], 1);
    expect(s[0]).toMatchObject({ roster: 1, startedElite: 1, surplus: 1 }); expect(s[0].elite.length).toBe(2);
    expect(rankAt('FLEX', score, pos, owner, () => false).length).toBe(5);
    expect(slotsFor('FLEX', ['QB', 'RB', 'FLEX', 'FLEX', 'SUPER_FLEX'])).toBe(2);
    expect(concentration(s)).toBeCloseTo((2 / 3) ** 2);
  });
});

describe('expendables', () => {
  it('bench depth that would start elsewhere', () => {
    const ppg: Record<string, number> = { q1: 20, r1: 15, r2: 14, q2: 18, r3: 4 };
    const pos = (p: string) => [p.startsWith('q') ? 'QB' : 'RB'];
    const E = expendables([{ rid: 1, players: ['q1', 'r1', 'r2'] }, { rid: 2, players: ['q2', 'r3'] }], (p) => ppg[p], pos, ['QB', 'RB'], () => 0.2);
    const r2 = E.find((e) => e.pid === 'r2')!;
    expect(r2.loss).toBe(0); expect(r2.best).toMatchObject({ rid: 2, gain: 10, replaces: 'r3', starts: true }); expect(isExpendable(r2)).toBe(true);
    expect(isExpendable(E.find((e) => e.pid === 'q1')!)).toBe(false);
  });
});

describe('boom or bust', () => {
  it('classifies with ratio and minimum gaps, boundaries included', () => {
    expect(classify(25, 20, 'WR')).toBe('boom'); expect(classify(24.9, 20, 'WR')).toBe('mid');
    expect(classify(3, 2, 'WR')).toBe('mid'); // 150% but only 1 point over
    expect(classify(15, 20, 'WR')).toBe('mid'); expect(classify(14.9, 20, 'WR')).toBe('bust');
  });
  const h: Hist[] = Array.from({ length: 24 }, (_, i) => ({ season: '2025', week: i + 1, proj: 15, actual: i % 4 === 0 ? 30 : i % 4 === 1 ? 5 : 15 }));
  it('probabilities add to 100% and reflect the history', () => {
    const f = forecast(h, 15, 'WR');
    expect(f.boom + f.mid + f.bust).toBeCloseTo(1); expect(f.confidence).toBe('High');
    expect(f.boom).toBeGreaterThan(0.15); expect(f.bust).toBeGreaterThan(0.15);
    expect(chanceOf(f, 0)).toBeCloseTo(1); expect(f.floor).toBeLessThan(f.median); expect(f.median).toBeLessThan(f.ceiling);
    expect(forecast([], 15, 'WR').confidence).toBe('Low');
  });
  it('validates and summarizes history', () => {
    const v = validate(h, 'WR')!; expect(v.n).toBe(24); expect(v.actBoom).toBe(0.25);
    const H = history(h, 'WR'); expect(H.boomRate).toBe(0.25); expect(H.boomStreak).toBe(1);
  });
});

describe('auto-sub review', () => {
  it('finds a missed save', () => {
    const raw: Record<number, SMatchup[]> = { 1: [{ roster_id: 1, matchup_id: 1, points: 90, starters: ['out', 'q'], players: ['out', 'q', 'b1', 'b2'], players_points: { out: 0, q: 90, b1: 15, b2: 3 } }, { roster_id: 2, matchup_id: 1, points: 100, starters: [], players_points: {} }] };
    const stats = new Map([[1, new Map([['out', { gp: 0 }], ['q', { gp: 1 }], ['b1', { gp: 1 }], ['b2', { gp: 1 }]])]]);
    const m = missedSaves([G(1, 1, 90, 2, 100)], raw, stats, ['RB', 'QB'], (p) => [p === 'q' ? 'QB' : 'RB']);
    expect(m).toHaveLength(1); expect(m[0]).toMatchObject({ out: 'out', sub: 'b1', subPts: 15, flips: true });
  });
});
