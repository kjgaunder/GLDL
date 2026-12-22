import { describe, it, expect } from 'vitest';
import { pickChains } from '../pages/PickTrail';
import type { MoveEvent } from '../lib/moves';
describe('pick trail', () => {
  it('orders each pick asset’s trades oldest first; the last one says who holds it', () => {
    const a = 'pick:2026:1:5';
    const ev = (id: string, leg: number, from: number, to: number): MoveEvent => ({ id, kind: 'trade', season: '2025', leg, ts: leg, legs: [{ asset: a, from, to }, { asset: 'player:x', from: to, to: from }] });
    const c = pickChains([ev('t2', 9, 9, 3), ev('t1', 4, 5, 9)]).get(a)!;
    expect(c.map((x) => x.e.id)).toEqual(['t1', 't2']);
    expect(c[c.length - 1].to).toBe(3);
  });
});
