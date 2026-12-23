import { describe, expect, it } from 'vitest';
import { usage, gameWeeks } from '../lib/usage';
import { ageFactor, demand, pickCurve, playerValues } from '../lib/values';
import { packageValue } from '../pages/TradeLab';
import type { Game } from '../lib/model';
import type { SPlayer, SStatLine } from '../lib/sleeper';

describe('should-have-started', () => {
  it('counts a bench player who beat an eligible starter', () => {
    const wr = [{ season: '2026', week: 1, roster: 1, players: ['qb', 'rb1', 'rb2', 'wr'], starters: ['qb', 'rb1', 'wr'], pp: { qb: 20, rb1: 4, rb2: 15, wr: 10 } }];
    const g: Game[] = [{ id: '2026-w1-1', season: '2026', weeks: [1], type: 'regular', a: { rosterId: 1, key: 'a', people: ['x'] as never, teamName: 'A', points: 34 }, b: { rosterId: 2, key: 'b', people: ['y'] as never, teamName: 'B', points: 30 }, winner: 'a', final: true }];
    const pos: Record<string, string[]> = { qb: ['QB'], rb1: ['RB'], rb2: ['RB'], wr: ['WR'] };
    const u = usage(wr, gameWeeks(g), (p) => pos[p], { '2026': ['QB', 'FLEX', 'WR'] });
    const rb2 = u.find((x) => x.pid === 'rb2')!;
    expect(rb2.shouldStart).toBe(1);
    expect(rb2.missed).toBe(11);
  });
});

describe('value model', () => {
  it('splits flex and superflex demand', () => {
    const d = demand(['QB', 'RB', 'WR', 'TE', 'FLEX', 'FLEX', 'FLEX', 'FLEX', 'SUPER_FLEX', 'K', 'DEF'], 10);
    expect(d.QB).toBe(19); expect(d.RB).toBe(26); expect(d.WR).toBe(29); expect(d.TE).toBe(16);
  });
  it('ages running backs faster than quarterbacks', () => {
    expect(ageFactor('RB', 29)).toBeLessThan(ageFactor('QB', 29));
    expect(ageFactor('WR', 23)).toBeGreaterThan(1);
  });
  it('values a high scorer above replacement and leaves the replacement at zero', () => {
    const players: Record<string, SPlayer> = {};
    const lines: SStatLine[] = [];
    for (let i = 0; i < 40; i++) { const id = `r${i}`; players[id] = { player_id: id, position: 'RB', fantasy_positions: ['RB'], age: 25, team: 'DET', search_rank: i + 1 }; lines.push({ player_id: id, stats: { gp: 10, pts: 200 - i * 4 } }); }
    const v = playerValues(players, lines, [], { pts: 1 }, ['RB'], 10);
    expect(v.get('r0')!.value).toBeGreaterThan(v.get('r5')!.value);
    expect(v.get('r39')!.value).toBe(0);
  });
  it('pick curve never rises with later picks', () => {
    const vals = new Map([['a', { value: 50 }], ['b', { value: 80 }], ['c', { value: 5 }]] as [string, never][]);
    const ev = [1, 2, 3].map((n, i) => ({ id: `d${n}`, kind: 'draft', season: '2025', leg: 0, ts: n, legs: [{ asset: `player:${'abc'[i]}`, from: null, to: 1 }], draft: { round: 1, pickNo: n, n, slot: n, orig: 1, pick: `pick:2025:1:${n}` } }));
    const { curve } = pickCurve(ev as never, vals as never, 3, 1);
    expect(curve[1]).toBeLessThanOrEqual(curve[0]); expect(curve[2]).toBeLessThanOrEqual(curve[1]);
  });
  it('package of two is worth less than the sum', () => {
    expect(packageValue([50, 50])).toBeLessThan(100);
    expect(packageValue([100])).toBe(100);
  });
});
