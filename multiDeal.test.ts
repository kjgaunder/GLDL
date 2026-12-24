import { describe, expect, it } from 'vitest';
import { findDeals, findTrios, readLeague, type TA } from '../lib/tradeBrain';
import { findMany, findRings, gets, isLoop, legs, playRing, sends, trioRing } from '../lib/multiDeal';
import { ringLink } from '../lib/tradeLinks';

const SLOTS = ['QB', 'RB', 'WR', 'TE', 'FLEX', 'SUPER_FLEX'], sum = (v: number[]) => v.reduce((a, b) => a + b, 0), nm = (r: number) => `Team ${r}`;
const P = (id: string, pos: string, value: number, ppg: number, age = 25): TA => ({ id: `player:${id}`, label: id, kind: 'player', pos, value, ppg, win: ppg * 10, dyn: value, age });
const Pk = (s: number, r: number, o: number, value: number): TA => ({ id: `pick:${s}:${r}:${o}`, label: `${s} round ${r}`, kind: 'pick', value });
const roster = (t: string, k: number, age: number): TA[] => [P(`${t}q1`, 'QB', 5000 * k, 20 * k, age), P(`${t}q2`, 'QB', 3500 * k, 16 * k, age), P(`${t}q3`, 'QB', 1200 * k, 13.5 * k, age), P(`${t}r1`, 'RB', 4000 * k, 16 * k, age), P(`${t}r2`, 'RB', 1800 * k, 9 * k, age), P(`${t}w1`, 'WR', 4500 * k, 16 * k, age), P(`${t}w2`, 'WR', 2500 * k, 11 * k, age), P(`${t}w3`, 'WR', 1500 * k, 8 * k, age), P(`${t}t1`, 'TE', 2000 * k, 9 * k, age)];
// 1 contends, is thin at running back and has a young receiver who doesn't play yet. 2 has the back but no quarterback.
// 3 has a spare quarterback and no tight end. 4 is rebuilding with an old tight end. Nobody can pay the team before it directly.
const world = (locked?: Set<string>) => readLeague(new Map([
  [1, [...roster('a', 1.2, 28).filter((x) => x.pos !== 'RB' && x.id !== 'player:aq3'), P('ar1', 'RB', 700, 6, 28), P('ar2', 'RB', 500, 5, 28), P('kid', 'WR', 4000, 2, 22)]],
  [2, [...roster('b', 1, 27).filter((x) => x.pos !== 'QB' && x.pos !== 'TE'), P('bq1', 'QB', 2000, 13, 29), P('bq2', 'QB', 600, 7, 29), P('bt', 'TE', 3000, 14, 27), P('target', 'RB', 4000, 15, 27)]],
  [3, [...roster('c', 1.1, 27).filter((x) => x.pos !== 'TE'), P('cq4', 'QB', 4000, 16, 27), P('ct', 'TE', 300, 3, 27)]],
  [4, [...roster('d', 0.5, 30), P('dte', 'TE', 4000, 10.5, 30), Pk(2027, 2, 4, 900)]]]), { season: 2026, slots: SLOTS, size: 12, aging: null, tend: new Map(), open: true, combine: sum, locked });
const W = world(), ask = { aim: 'win' as const, pos: ['RB'], starters: true };
const ids = (L: typeof W) => [...L.teams.values()].flatMap((t) => t.list.map((q) => q.id)).sort(), has = (L: typeof W, r: number, id: string) => L.teams.get(r)!.list.some((a) => a.id === id);

describe('trades with any number of teams', () => {
  it('finds a four-team deal when no two or three teams can do it, and every piece moves once', () => {
    expect(findDeals(W, 1, ask, nm).hold).toBeTruthy(); expect(findTrios(W, 1, ask, nm).trios).toHaveLength(0);
    const r = findRings(W, 1, ask, nm, 4).rings.find((x) => x.key === 'player:target')!; expect(r).toBeTruthy();
    expect(r.teams).toEqual([1, 4, 3, 2]); expect(r.loop).toBe(true); expect(r.level).toBeGreaterThanOrEqual(2); expect(r.mine.myPpg).toBeGreaterThan(1);
    expect(legs(r).map(([f, t, l]) => `${f}>${t}:${l.map((a) => a.label)}`)).toEqual(['1>4:kid', '4>3:dte', '3>2:cq4', '2>1:target']);
    expect([...r.sides.keys()].sort()).toEqual([2, 3, 4]); expect([...r.sides.values()].every((e) => e.feas.level >= 2)).toBe(true);
    for (const m of r.moves) expect(has(W, m.from, m.a.id)).toBe(true); expect(new Set(r.moves.map((m) => m.a.id)).size).toBe(r.moves.length);
    const n = playRing(W, r); expect(ids(n)).toEqual(ids(W)); expect(has(n, 1, 'player:target')).toBe(true); expect(has(n, 4, 'player:kid')).toBe(true); expect(has(n, 2, 'player:cq4')).toBe(true); expect(has(W, 1, 'player:kid')).toBe(true); // the real league is untouched
    expect(ringLink(r.teams, r.moves)).toContain('teams=1,4,3,2'); expect(decodeURIComponent(ringLink(r.teams, r.moves))).toContain('player:kid~4');
  });
  it('a smaller deal is taken first: the bigger one isn’t shown for the same player', () => {
    const m = findMany(W, 1, ask, nm, 4), all = m.bySize.flatMap((s) => s.rings.map((r) => [s.size, r.key] as const)), forTarget = all.filter(([, k]) => k === 'player:target');
    expect(forTarget).toHaveLength(1); expect(forTarget[0][0]).toBe(3); expect(m.bySize.every((s) => s.rings.every((r) => r.teams.length === s.size && r.teams[0] === 1))).toBe(true);
    expect(findMany(W, 1, ask, nm, 2).bySize).toHaveLength(0); expect(findRings(W, 1, ask, nm, 9).rings).toHaveLength(0); // more teams than the league has
  });
  it('a team that comes up short can be topped up by another team in the deal, and it still adds up', () => {
    const r = findMany(W, 1, ask, nm, 3).bySize[0].rings.find((x) => x.key === 'player:target')!; expect(sends(r.moves, 1).length).toBeGreaterThanOrEqual(2);
    expect([...r.sides.values()].every((e) => e.feas.level >= 2)).toBe(true); expect(gets(r.moves, 1).map((a) => a.id)).toEqual(['player:target']); expect(ids(playRing(W, r))).toEqual(ids(W));
    // a circle is one team in and one team out for everybody; a second destination makes it not a circle
    expect(isLoop([1, 2, 3], [{ a: P('x', 'WR', 1, 1), from: 1, to: 2 }, { a: P('y', 'WR', 1, 1), from: 2, to: 3 }, { a: P('z', 'WR', 1, 1), from: 3, to: 1 }])).toBe(true);
    expect(isLoop([1, 2, 3], [{ a: P('x', 'WR', 1, 1), from: 1, to: 2 }, { a: P('y', 'WR', 1, 1), from: 2, to: 3 }, { a: P('z', 'WR', 1, 1), from: 3, to: 1 }, { a: P('q', 'WR', 1, 1), from: 1, to: 3 }])).toBe(false);
  });
  it('never offers or asks for a player marked not for trade', () => {
    const noKid = world(new Set(['player:kid'])), a = findMany(noKid, 1, ask, nm, 4).bySize.flatMap((s) => s.rings); expect(a.every((r) => r.moves.every((m) => m.a.id !== 'player:kid'))).toBe(true);
    const noTarget = world(new Set(['player:target'])); expect(findMany(noTarget, 1, ask, nm, 4).bySize.flatMap((s) => s.rings).some((r) => r.key === 'player:target')).toBe(false);
    expect(findDeals(noTarget, 1, { ...ask, want: 'player:target' }, nm).deals).toHaveLength(0); expect(findDeals(world(new Set(['player:aw2'])), 1, ask, nm).deals.every((e) => e.deal.give.every((x) => x.id !== 'player:aw2'))).toBe(true);
  });
  it('moving a player works through more teams too: he goes out once and what comes back comes to me', () => {
    const k = { aim: 'win' as const, sell: ['player:kid'], back: 'any' as const }, rings = findMany(W, 1, k, nm, 4).bySize.flatMap((s) => s.rings); expect(rings.length).toBeGreaterThan(0);
    for (const r of rings) { expect(r.mode).toBe('sell'); expect(sends(r.moves, 1).map((a) => a.id)).toEqual(['player:kid']); expect(gets(r.moves, 1).length).toBeGreaterThan(0); expect([...r.sides.values()].every((e) => e.feas.level >= 2)).toBe(true); expect(ids(playRing(W, r))).toEqual(ids(W)); }
    expect(findMany(W, 1, { ...k, back: 'picks' }, nm, 4).bySize).toHaveLength(0); // nobody has a pick worth him
  });
  it('an older three-team find reads the same in the general shape', () => {
    const t = { a: 2, b: 3, t: P('t', 'RB', 1, 1), x: [P('x', 'WR', 1, 1)], y: [P('y', 'QB', 1, 1)], z: [P('z', 'WR', 1, 1)], mine: {} as never, aSide: { feas: { level: 2 } } as never, bSide: { feas: { level: 3 } } as never, score: 1 }, r = trioRing(t, 1);
    expect(r.teams).toEqual([1, 3, 2]); expect(r.loop).toBe(false); expect(r.level).toBe(2); expect(legs(r).map(([f, to, l]) => `${f}>${to}:${l.map((a) => a.label)}`)).toEqual(['1>3:x', '1>2:z', '3>2:y', '2>1:t']);
  });
});
