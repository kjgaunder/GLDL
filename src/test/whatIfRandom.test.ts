import { describe, expect, it } from 'vitest';
import { randomTimeline, rng } from '../lib/whatIfRandom';
import type { MoveEvent } from '../lib/moves';

const draft = (pickNo: number, pid: string, to: number): MoveEvent => ({ id: `d${pickNo}`, kind: 'draft', season: '2024', leg: 0, ts: 1e12 + pickNo, legs: [{ asset: `player:${pid}`, from: null, to }], draft: { round: 1, pickNo, n: pickNo, slot: pickNo, orig: to, pick: `pick:2024:1:${to}` } });
const ctx = (events: MoveEvent[]) => ({ events, mine: (_s: string, r: number | null | undefined) => r === 1, pos: () => 'WR', live: (p: string) => p !== 'retired', name: (p: string) => p, chance: 1 });

describe('random timeline', () => {
  it('is repeatable for the same seed', () => {
    const a = rng(42), b = rng(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
  it('swaps a draft pick only for a live player taken within five picks', () => {
    const ev = [draft(1, 'mine', 1), draft(2, 'retired', 2), draft(3, 'alt', 3), draft(9, 'far', 4)];
    for (let s = 1; s < 20; s++) {
      const t = randomTimeline(['mine', 'x'], ctx(ev), s);
      expect(t.roster).not.toContain('retired');
      expect(t.roster).not.toContain('far');
      if (t.changes.length) expect(t.roster).toContain('alt');
    }
  });
  it('ignores decisions about players no longer on the roster', () => {
    const t = randomTimeline(['x'], ctx([draft(1, 'mine', 1), draft(2, 'alt', 2)]), 7);
    expect(t.changes).toHaveLength(0);
    expect(t.roster).toEqual(['x']);
  });
});
