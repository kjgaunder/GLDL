import { describe, it, expect } from 'vitest';
import { luckRows, recordWithSchedule } from '../lib/luck';
import type { Game } from '../lib/model';

const side = (key: string, points: number) => ({ rosterId: 0, key, people: [], teamName: key, points });
const G = (w: number, a: string, ap: number, b: string, bp: number): Game => ({ id: `2026-w${w}-1`, season: '2026', weeks: [w], type: 'regular', a: side(a, ap), b: side(b, bp), winner: ap > bp ? 'a' : 'b', final: true });
// week 1: A 150 beats B 140 (B 2nd best, unlucky); C 100 beats D 90 (C lucky)
const games = [G(1, 'A', 150, 'B', 140), G(1, 'C', 100, 'D', 90), G(2, 'A', 80, 'C', 120), G(2, 'B', 130, 'D', 70)];

describe('schedule luck', () => {
  it('all-play expected wins and luck', () => {
    const r = luckRows(games, ['A', 'B', 'C', 'D'], 2, 'allplay');
    const B = r.find((x) => x.key === 'B')!;
    expect(B.weeks[0]).toMatchObject({ result: 'L', rank: 2, apW: 2, apL: 1 });
    expect(B.exp).toBeCloseTo(2 / 3 + 1, 5);
    expect(B.luck).toBeCloseTo(1 - (2 / 3 + 1), 5);
    const med = luckRows(games, ['A', 'B', 'C', 'D'], 2, 'median');
    expect(med.find((x) => x.key === 'C')!.exp).toBe(1); // week 1 below median, week 2 above
  });
  it('record with another schedule, playing them in the week you met', () => {
    // C with A's schedule: wk1 vs B (100<140 L), wk2 vs C→ plays A instead (120>80 W)
    expect(recordWithSchedule(games, 'C', 'A', 2)).toEqual({ w: 1, l: 1, t: 0 });
    expect(recordWithSchedule(games, 'D', 'B', 1)).toEqual({ w: 0, l: 1, t: 0 });
  });
});

import { need } from '../pages/ScheduleLuck';
describe('luck decimals', () => {
  it('whole numbers unless that would hide a difference', () => {
    expect(need([6, 7.8, -1.8])).toBe(0);
    expect(need([6, 6.4, -0.4])).toBe(1); // 6.4 looks like 6 and −0.4 like 0
    expect(need([8.1, 6.6])).toBe(0);
    expect(need([8.1, 7.9])).toBe(1);
  });
});
