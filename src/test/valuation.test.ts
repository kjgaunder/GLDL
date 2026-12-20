// Validation cases for valuation model v2. These use a synthetic test league (fixtures), not live Sleeper data.
import { describe, expect, it } from 'vitest';
import { runValuation, scoreOf, tierOf, ageMult, prospectShare, MODEL } from '../lib/valuation';
import type { SPlayer, SStatLine } from '../lib/sleeper';

function league() {
  const players: Record<string, SPlayer> = {}; const cur: SStatLine[] = []; const prev: SStatLine[] = []; const rostered = new Set<string>();
  const add = (id: string, pos: string, ppg: number, age: number, rost: boolean, extra: Partial<SPlayer> = {}, gp = 14) => {
    players[id] = { player_id: id, position: pos, fantasy_positions: [pos], age, team: 'DET', search_rank: Object.keys(players).length + 1, years_exp: 5, ...extra };
    if (gp) { cur.push({ player_id: id, stats: { gp, pts: ppg * gp } }); prev.push({ player_id: id, stats: { gp: 17, pts: ppg * 17 } }); }
    if (rost) rostered.add(id);
  };
  for (let i = 0; i < 26; i++) add(`q${i}`, 'QB', 26 - i * 0.5, 28, i < 20);      // every starting QB rostered (superflex)
  for (let i = 0; i < 60; i++) add(`r${i}`, 'RB', 22 - i * 0.25, 24, i < 40);
  for (let i = 0; i < 20; i++) add(`k${i}`, 'K', 11 - i * 0.15, 28, i < 10);
  return { players, cur, prev, rostered, add };
}
const run = (L: ReturnType<typeof league>) => runValuation({ players: L.players, stats: [L.cur, L.prev, undefined], seasons: ['2026', '2025', '2024'], scoring: { pts: 1 }, rostered: L.rostered, teams: 10 });

describe('valuation v2 (fixture league)', () => {
  it('scores stay on 0–10,000 and tiers follow the published bands', () => {
    expect(scoreOf(-3)).toBe(0); expect(scoreOf(999)).toBe(10000);
    expect(tierOf(9500)).toBe('Generational Asset'); expect(tierOf(9499)).toBe('Franchise Cornerstone'); expect(tierOf(499)).toBe('Replacement Level'); expect(tierOf(0)).toBe('No Current Value');
    expect(MODEL.trade.dynasty + MODEL.trade.winNow + MODEL.trade.market + MODEL.trade.gldl).toBeCloseTo(1);
  });
  it('an elite superflex QB is valued like an elite RB, not crushed by a high cutoff', () => {
    const v = run(league());
    const qb = v.get('q0')!, rb = v.get('r0')!;
    expect(qb.win).toBeGreaterThan(6000); expect(rb.win).toBeGreaterThan(6000);
    expect(Math.abs(qb.win - rb.win)).toBeLessThan(2500);
    expect(qb.diag.waiver.ppg).toBeLessThan(17); // free-agent QBs are the only replacement, and they're poor
  });
  it('an elite kicker stays far below a starting QB because waiver kickers are close behind', () => {
    const v = run(league());
    expect(v.get('k0')!.trade).toBeLessThan(2500);
    expect(v.get('q10')!.trade).toBeGreaterThan(v.get('k0')!.trade * 2);
  });
  it('an injured young star loses Win-Now, keeps most Dynasty, and Trade sits in between', () => {
    const L = league();
    const healthy = run(L).get('r0')!;
    L.players.r0 = { ...L.players.r0, injury_status: 'IR' };
    const hurt = run(L).get('r0')!;
    expect(hurt.win).toBeLessThan(healthy.win * 0.5);
    expect(hurt.dyn).toBeGreaterThan(healthy.dyn * 0.8);
    expect(hurt.trade).toBeGreaterThanOrEqual(Math.round((0.45 * hurt.dyn + 0.3 * healthy.win * MODEL.injuryTradeFloor) / 0.75) - 1);
    expect(hurt.trade).toBeLessThan(healthy.trade);
  });
  it('age moves Dynasty, not Win-Now: a 33-year-old RB fades, a 22-year-old grows', () => {
    const L = league();
    L.add('old', 'RB', 20, 33, true); L.add('kid', 'RB', 20, 22, true);
    const v = run(L);
    expect(v.get('old')!.win).toBe(v.get('kid')!.win);
    expect(v.get('old')!.dyn).toBeLessThan(v.get('old')!.win);
    expect(v.get('kid')!.dyn).toBeGreaterThan(v.get('old')!.dyn);
    expect(ageMult('RB', 29)).toBeLessThan(ageMult('QB', 29));
  });
  it('a rookie with no NFL stats gets a prospect value with very low confidence', () => {
    const L = league();
    L.add('rook', 'RB', 0, 21, true, { search_rank: 5, years_exp: 0 }, 0);
    const v = run(L).get('rook')!;
    expect(v.win).toBe(0); expect(v.dyn).toBeGreaterThan(0); expect(v.conf).toBe('Very Low'); expect(v.rookie).toBe(true);
    expect(prospectShare(0)).toBe(1); expect(prospectShare(8)).toBeCloseTo(0.6); expect(prospectShare(34)).toBeCloseTo(0.1);
  });
  it('no data means no value, not a guess', () => {
    const L = league();
    L.add('ghost', 'WR', 0, 27, false, { search_rank: 9999, team: null }, 0);
    const v = run(L).get('ghost')!;
    expect(v.trade).toBe(0); expect(v.tier).toBe('No Current Value');
  });
  it('flags an empty free-agent pool instead of silently using a rostered player', () => {
    const L = league();
    for (const id of Object.keys(L.players)) if (id.startsWith('q')) L.rostered.add(id);
    expect(run(L).get('q0')!.diag.waiver.fallback).toBe(true);
  });
  it('one big week moves an established player only a little', () => {
    const L = league();
    const base = runValuation({ players: L.players, stats: [L.cur, L.prev, undefined], seasons: ['2026', '2025', '2024'], scoring: { pts: 1 }, rostered: L.rostered, weekly: new Map([['r10', [19, 19, 19, 19, 19]]]) }).get('r10')!;
    const spike = runValuation({ players: L.players, stats: [L.cur, L.prev, undefined], seasons: ['2026', '2025', '2024'], scoring: { pts: 1 }, rostered: L.rostered, weekly: new Map([['r10', [19, 19, 19, 19, 49]]]) }).get('r10')!;
    expect(spike.dyn - base.dyn).toBeLessThan(1500);
  });
});

import { parseRosterAudit, parseDynastyDealer } from '../lib/market';
describe('valuation v2.1: outside market and gone/idle players', () => {
  it('players with no NFL team keep only a fraction; inactive players have none', () => {
    const L = league(); L.players.r1 = { ...L.players.r1, team: null }; L.players.r2 = { ...L.players.r2, active: false };
    const v = run(L), base = run(league());
    expect(v.get('r1')!.dyn).toBeLessThan(base.get('r1')!.dyn * 0.35);
    expect(v.get('r2')!.trade).toBe(0);
  });
  it('a healthy player with a team who has not played this season cannot coast on last season', () => {
    const L = league(); L.cur.splice(L.cur.findIndex((x) => x.player_id === 'r3'), 1);
    const base = run(league()).get('r3')!, idle = run(L).get('r3')!;
    expect(idle.diag.ppg).toBeLessThan(base.diag.ppg);
  });
  it('the market pulls Dynasty and Trade toward what managers pay, and K/DEF stay model-only', () => {
    const L = league();
    const market = { values: new Map([['r50', 7000], ['r0', 2000], ['k0', 9000]]), label: 'test' };
    const v = runValuation({ players: L.players, stats: [L.cur, L.prev, undefined], seasons: ['2026', '2025', '2024'], scoring: { pts: 1 }, rostered: L.rostered, teams: 10, market });
    const b = run(L);
    expect(v.get('r50')!.trade).toBeGreaterThan(b.get('r50')!.trade + 3000); // undervalued by stats, priced by market
    expect(v.get('r0')!.trade).toBeLessThan(b.get('r0')!.trade);
    expect(v.get('k0')!.trade).toBe(b.get('k0')!.trade);
    expect(v.get('r10')!.trade).toBeLessThan(b.get('r10')!.trade); // not on the market list → market says ~0
  });
  it('parses both market feeds and rejects junk', () => {
    const ra: Record<string, unknown> = {}; for (let i = 0; i < 150; i++) ra[String(1000 + i)] = { sf: i * 10, '1qb': 5 };
    expect(parseRosterAudit(ra)!.get('1005')).toBe(50);
    expect(parseRosterAudit({ a: 1 })).toBeNull();
    const dd = { players: Array.from({ length: 150 }, (_, i) => ({ sleeper_id: String(i), position: i === 0 ? 'QB' : 'WR', current_value: 5000 })) };
    expect(parseDynastyDealer(dd)!.get('0')).toBe(6500); expect(parseDynastyDealer(dd)!.get('1')).toBe(5000);
  });
});

import { rankTier } from '../lib/valuation';
describe('rank-based tiers', () => {
  it('top of the league reads as cornerstones; young risers read as prospects', () => {
    expect(rankTier(2, 9600, false)).toBe('Generational Asset');
    expect(rankTier(8, 7000, false)).toBe('Franchise Cornerstone');
    expect(rankTier(60, 4000, true)).toBe('Top Prospect');
    expect(rankTier(60, 4000, false)).toBe('Established Starter');
    expect(rankTier(150, 2000, true)).toBe('Prospect');
    expect(rankTier(5, 0, false)).toBe('No Current Value');
  });
});

describe('kickers and defenses', () => {
  it('only the top two kickers keep any trade value, capped small', () => {
    const L = league();
    const v = run(L);
    const ks = [...v.values()].filter((x) => x.pos === 'K').sort((a, b) => b.trade - a.trade);
    expect(ks.filter((k) => k.trade > 0).length).toBeLessThanOrEqual(2);
    expect(ks[0].trade).toBeLessThanOrEqual(600);
  });
});
