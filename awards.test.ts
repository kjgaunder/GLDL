import { describe, expect, it } from 'vitest';
import { seasonAwards, regularTotals } from '../lib/awards';
import { ranked } from '../lib/ties';
import type { Game, SeasonData } from '../lib/model';
import type { MoveEvent, WeekRoster } from '../lib/moves';

const side = (r: number, pts: number) => ({ key: `k${r}`, rosterId: r, people: [`p${r}`], points: pts }) as never;
const G = (wk: number, type: Game['type'], a: [number, number], b: [number, number]): Game => ({ id: `${wk}-${a[0]}`, season: '2026', weeks: [wk], type, a: side(...a), b: side(...b), winner: null, final: true });
const sd = { season: '2026', teams: [1, 2, 3, 4].map((r) => ({ key: `k${r}`, rosterId: r, people: [`p${r}`], wins: 0, losses: 0, ties: 0, pf: 999, pa: 999 })) } as unknown as SeasonData;
const WR = (week: number, roster: number, pp: Record<string, number>): WeekRoster => ({ season: '2026', week, roster, players: Object.keys(pp), starters: Object.keys(pp), pp });
// regular season = weeks 1-2; week 3 = playoff (1 v 2) + consolation (3 v 4)
const games = [G(1, 'regular', [1, 100], [2, 90]), G(1, 'regular', [3, 80], [4, 70]), G(2, 'regular', [1, 100], [3, 95]), G(2, 'regular', [2, 60], [4, 50]), G(3, 'playoff', [1, 50], [2, 40]), G(3, 'consolation', [3, 300], [4, 200])];
const wr = [WR(1, 1, { a: 30 }), WR(2, 1, { a: 30 }), WR(1, 3, { b: 40 }), WR(2, 3, { b: 15 }), WR(3, 1, { a: 10 }), WR(3, 3, { b: 100 }), WR(3, 2, { c: 25 })];
const fa: MoveEvent = { id: 'f', kind: 'free_agent', season: '2026', leg: 2, ts: 0, legs: [{ asset: 'player:b', from: null, to: 3 }] } as never;
const late: MoveEvent = { id: 'l', kind: 'waiver', season: '2026', leg: 3, ts: 0, legs: [{ asset: 'player:c', from: null, to: 2 }] } as never;
const aw = seasonAwards({ season: '2026', sd, games, regW: 2, wr, events: [fa, late], hasPP: true, isRookie: () => false });

describe('season awards', () => {
  it('ranks the top n and keeps ties at the cutoff', () => {
    const r = ranked([5, 9, 9, 7, 3, 3, 1], (x) => x, 5);
    expect(r.map((x) => x.rank)).toEqual([1, 1, 3, 4, 5, 5]);
  });
  it('counts regular-season games only for team awards', () => {
    expect(regularTotals(games, '2026').get(3)).toMatchObject({ pf: 175, pa: 170, wins: 1, games: 2 });
    expect(aw.moty.map((x) => [x.x.t.rosterId, x.v])).toEqual([[1, 200], [3, 175], [2, 150], [4, 120]]);
    expect(aw.unlucky.map((x) => [x.x.t.rosterId, x.v])).toEqual([[1, 185], [3, 170], [2, 150], [4, 140]]);
  });
  it('MVP leaves out playoff and consolation weeks', () => {
    expect(aw.mvp.map((x) => [x.x.pid, x.v])).toEqual([['a', 60], ['b', 55]]);
  });
  it('Playoff MVP counts bracket games only, not consolation', () => {
    expect(aw.playoffMvp.map((x) => [x.x.pid, x.v])).toEqual([['c', 25], ['a', 10]]);
  });
  it('Free Agent Acquisition leaves out kickers and defenses', () => {
    const k: MoveEvent = { id: 'k', kind: 'waiver', season: '2026', leg: 1, ts: 0, legs: [{ asset: 'player:kick', from: null, to: 1 }] } as never;
    const d: MoveEvent = { id: 'd', kind: 'waiver', season: '2026', leg: 1, ts: 0, legs: [{ asset: 'player:KC', from: null, to: 1 }] } as never;
    const wr2 = [...wr, WR(2, 4, { kick: 99, KC: 88 })].map((w) => (w.roster === 1 && w.week <= 2 ? { ...w, players: [...w.players, 'kick', 'KC'], starters: [...w.starters, 'kick', 'KC'], pp: { ...w.pp, kick: 50, KC: 40 } } : w));
    const open = seasonAwards({ season: '2026', sd, games, regW: 2, wr: wr2, events: [fa, k, d], hasPP: true, isRookie: () => false });
    expect(open.freeAgent.map((x) => x.x.pid)).toEqual(['kick', 'b']); // a defense is caught by its id even with no position
    const ruled = seasonAwards({ season: '2026', sd, games, regW: 2, wr: wr2, events: [fa, k, d], hasPP: true, isRookie: () => false, posOf: (pid) => (pid === 'kick' ? 'K' : pid === 'KC' ? 'DEF' : 'WR') });
    expect(ruled.freeAgent.map((x) => x.x.pid)).toEqual(['b']);
  });
  it('Trade Maker: trades first, value moved only splits a tie', () => {
    const T = (id: string, a: number, b: number, asset: string): MoveEvent => ({ id, kind: 'trade', season: '2026', leg: 1, ts: 0, legs: [{ asset, from: a, to: b }] }) as never;
    const ev = [T('t1', 1, 2, 'player:big'), T('t2', 3, 4, 'player:small'), T('t3', 3, 4, 'player:small2')];
    const val = (a: string) => (a === 'player:big' ? 9000 : 100);
    const plain = seasonAwards({ season: '2026', sd, games, regW: 2, wr, events: ev, hasPP: true, isRookie: () => false });
    expect(plain.tradeMaker.map((x) => [x.x.rosterId, x.x.trades, x.rank])).toEqual([[3, 2, 1], [4, 2, 1], [1, 1, 3], [2, 1, 3]]);
    const more = seasonAwards({ season: '2026', sd, games, regW: 2, wr, events: [...ev, T('t4', 1, 4, 'player:big')], hasPP: true, isRookie: () => false, tradeValue: val });
    // 4 has three trades; 1 and 3 have two each, and 1 moved far more value; 9,000 of value never beats a whole trade
    expect(more.tradeMaker.map((x) => [x.x.rosterId, x.x.trades, x.x.value, x.rank])).toEqual([[4, 3, 9200, 1], [1, 2, 18000, 2], [3, 2, 200, 3], [2, 1, 9000, 4]]);
  });
  it('Free agent points stop at the regular season and late pickups are left out', () => {
    expect(aw.freeAgent.map((x) => [x.x.pid, x.v])).toEqual([['b', 15]]);
  });
});
