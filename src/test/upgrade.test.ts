import { describe, expect, it } from 'vitest';
import { usage, gameWeeks } from '../lib/usage';
import { dropReversedTrades, dropNamedRescinds, type MoveEvent } from '../lib/moves';
import { rivalries } from '../lib/rivalries';
import { winChance, fantasyPoints } from '../lib/scoring';
import type { Game } from '../lib/model';

const side = (rid: number, people: string[], points: number) => ({ rosterId: rid, key: `k${rid}`, people, teamName: `T${rid}`, points });
const game = (season: string, w: number, a: ReturnType<typeof side>, b: ReturnType<typeof side>, type: Game['type'] = 'regular'): Game => ({ id: `${season}-w${w}-1`, season, weeks: [w], type, a, b, winner: null, final: true });

describe('usage', () => {
  it('splits counted, bench, sat out and started-zero', () => {
    const wr = [1, 2, 3, 4].map((week) => ({ season: '2026', week, roster: 1, players: ['p'], starters: week <= 2 ? ['p'] : [], pp: { p: [20, 0, 0, 12][week - 1] } }));
    const g = [1, 2, 3, 4].map((w) => game('2026', w, side(1, ['a'], 100), side(2, ['b'], 90)));
    const [u] = usage(wr, gameWeeks(g));
    expect(u).toMatchObject({ weeks: 4, started: 2, counted: 20, bench: 12, benchedOut: 1, startedZero: 1, benchScoredWeeks: 1 });
  });
  it('ignores weeks without a finished game', () => {
    const wr = [{ season: '2026', week: 9, roster: 1, players: ['p'], starters: ['p'], pp: { p: 5 } }];
    expect(usage(wr, new Set())).toHaveLength(0);
  });
});

const tr = (id: string, legs: MoveEvent['legs'], ts: number): MoveEvent => ({ id, kind: 'trade', season: '2025', leg: 3, ts, legs });
describe('rescinded trades', () => {
  it('drops a trade and its exact mirror', () => {
    const a = tr('a', [{ asset: 'player:1', from: 1, to: 2 }, { asset: 'player:2', from: 2, to: 1 }], 1);
    const b = tr('b', [{ asset: 'player:1', from: 2, to: 1 }, { asset: 'player:2', from: 1, to: 2 }], 2);
    const c = tr('c', [{ asset: 'player:3', from: 1, to: 3 }], 3);
    const r = dropReversedTrades([a, b, c]);
    expect(r.kept.map((e) => e.id)).toEqual(['c']);
  });
  it('drops the named three-way by people and player', () => {
    const e = tr('x', [{ asset: 'player:9', from: 1, to: 2 }, { asset: 'player:8', from: 2, to: 3 }, { asset: 'player:7', from: 3, to: 1 }], 1);
    const other = tr('y', [{ asset: 'player:9', from: 1, to: 4 }], 2);
    const people: Record<number, string> = { 1: 'john-baird', 2: 'ryan-gaunder', 3: 'colin-brushwyler', 4: 'kyle-gaunder' };
    const r = dropNamedRescinds([e, other], [{ people: ['john-baird', 'ryan-gaunder', 'colin-brushwyler'], playerName: 'Caleb Williams', note: '' }], (_s, rid) => [people[rid]], (pid) => (pid === '9' ? 'Caleb Williams' : 'Someone'));
    expect(r.kept.map((x) => x.id)).toEqual(['y']);
  });
});

describe('rivalries', () => {
  it('excludes the John/Krager pair and ranks close, frequent series', () => {
    const g: Game[] = [];
    for (let i = 1; i <= 6; i++) {
      g.push(game('2025', i, side(1, ['john-baird'], 100 + (i % 2) * 5), side(2, ['kyle-krager'], 102)));
      g.push(game('2025', i, side(3, ['ryan-gaunder'], 100 + (i % 2 ? 3 : -3)), side(4, ['alex-warman'], 100)));
      g.push(game('2025', i, side(5, ['kyle-gaunder'], 140), side(6, ['lucas-meyer'], 90)));
    }
    const r = rivalries(g);
    expect(r.some((x) => [x.a, x.b].includes('john-baird') && [x.a, x.b].includes('kyle-krager'))).toBe(false);
    expect([r[0].a, r[0].b].sort()).toEqual(['alex-warman', 'ryan-gaunder']);
  });
});

describe('scoring', () => {
  it('scores stat lines and win chance is symmetric', () => {
    expect(fantasyPoints({ pass_yd: 300, pass_td: 2, rec: 5 }, { pass_yd: 0.04, pass_td: 4, rec: 1 })).toBe(25);
    expect(winChance(100, 100)).toBeCloseTo(0.5, 5);
    expect(winChance(120, 100) + winChance(100, 120)).toBeCloseTo(1, 5);
    expect(winChance(120, 100)).toBeGreaterThan(0.65);
  });
});
