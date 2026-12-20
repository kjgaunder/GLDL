import { describe, expect, it } from 'vitest';
import { findPackages, needsOf, teamStrengths, type FAsset } from '../lib/tradeFinder';

const P = (id: string, value: number, pos = 'WR', win = value): FAsset => ({ id, label: id, value, kind: 'player', pos, win });
const sum = (v: number[]) => v.reduce((s, x) => s + x, 0);

describe('trade finder', () => {
  it('finds packages within -5% to +12% of the target', () => {
    const mine = [P('a', 5000), P('b', 3000), P('c', 2100), P('d', 400), P('e', 9000)];
    const pk = findPackages(5000, mine, sum);
    expect(pk.length).toBeGreaterThan(0);
    for (const p of pk) { expect(p.value).toBeGreaterThanOrEqual(4750); expect(p.value).toBeLessThanOrEqual(5600); expect(p.assets.length).toBeLessThanOrEqual(3); }
    expect(pk[0].assets.map((x) => x.id)).toEqual(['a']); // one even piece beats a bundle
  });
  it('never uses excluded assets', () => {
    const pk = findPackages(5000, [P('a', 5000), P('b', 2600), P('c', 2500)], sum, { exclude: new Set(['a']) });
    expect(pk.every((p) => !p.assets.some((x) => x.id === 'a'))).toBe(true);
  });
  it('ranks positions and lists bottom-half needs', () => {
    const teams = new Map<number, FAsset[]>([[1, [P('q1', 900, 'QB'), P('q2', 800, 'QB')]], [2, [P('q3', 100, 'QB')]], [3, [P('q4', 500, 'QB')]], [4, [P('q5', 50, 'QB')]]]);
    const s = teamStrengths(teams);
    expect(s.get(1)!.find((x) => x.pos === 'QB')!.rank).toBe(1);
    expect(needsOf(s.get(4), 4)).toContain('QB');
    expect(needsOf(s.get(1), 4)).not.toContain('QB');
  });
});
