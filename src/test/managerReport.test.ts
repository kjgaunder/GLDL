import { describe, it, expect } from 'vitest';
import { weekLineup, seasonLineup } from '../lib/managerReport';
import type { SMatchup } from '../lib/sleeper';

const pos: Record<string, string[]> = { q: ['QB'], r1: ['RB'], r2: ['RB'], w1: ['WR'], w2: ['WR'], w3: ['WR'] };
const slots = ['QB', 'RB', 'WR', 'FLEX', 'BN', 'BN'];
const m = { roster_id: 1, matchup_id: 3, starters: ['q', 'r1', 'w1', 'w2'], players: ['q', 'r1', 'r2', 'w1', 'w2', 'w3'], players_points: { q: 20, r1: 5, r2: 15, w1: 10, w2: 8, w3: 12 } } as unknown as SMatchup;

describe('manager report', () => {
  it('splits missed points into reasonable swaps and hindsight', () => {
    const proj: Record<string, number> = { r1: 12, r2: 11, w2: 10, w3: 6 };
    const w = weekLineup(6, m, slots, (p) => pos[p], (p) => proj[p])!;
    expect(w.started).toBe(43);
    expect(w.optimal).toBe(57); // q20 + r2 15 + w3 12 + w1 10
    expect(w.reasonable).toBe(10); // r2 for r1 (11 vs 12 projected: within 2)
    expect(w.hindsight).toBe(4); // w3 for w2 (6 vs 10 projected)
    expect(w.swaps.find((s) => s.in === 'r2')).toMatchObject({ reasonable: true, gain: 10, mid: 3 });
    const S = seasonLineup([w, null]);
    expect(S.eff).toBeCloseTo(43 / 57, 5);
  });
  it('without projections every miss is hindsight', () => {
    const w = weekLineup(1, m, slots, (p) => pos[p], null)!;
    expect(w.reasonable).toBe(0);
    expect(w.hindsight).toBe(14);
  });
});
