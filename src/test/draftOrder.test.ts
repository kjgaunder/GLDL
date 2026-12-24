import { describe, expect, it } from 'vitest';
import { lottery2025, DRAFT_2025_ID, realPick, relabeled, SUPPLEMENTAL_2026 } from '../data/draftOrder';
import { parsePick, pickLabel, pickName } from '../lib/moves';

describe('the 2026 draft as it really ran', () => {
  it('turns Sleeper’s overall numbers into seven real rounds and 26 compensation picks', () => {
    const all = Array.from({ length: 96 }, (_, i) => realPick(i + 1)!);
    expect(all.every(Boolean)).toBe(true);
    expect(all.filter((p) => p.round === 0)).toHaveLength(26); expect(SUPPLEMENTAL_2026).toHaveLength(26);
    for (let r = 1; r <= 7; r++) { const x = all.filter((p) => p.round === r); expect(x.map((p) => p.slot)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]); expect(new Set(x.map((p) => p.orig)).size).toBe(10); }
    expect(new Set(all.map((p) => p.asset)).size).toBe(96); // every pick is its own asset
  });
  it('numbers them the way the league does', () => {
    expect(pickLabel(realPick(35)!)).toBe('4.01'); expect(pickLabel(realPick(94)!)).toBe('Comp. 24'); expect(pickLabel(realPick(87)!)).toBe('7.10');
    expect(pickName(realPick(94)!.asset)).toBe('2026 compensation pick 24');
    expect(realPick(97)).toBeNull();
  });
  it('knows whose lottery picks they were: the new teams were in the 2026 lottery', () => {
    expect([1, 2, 3, 4, 5, 6].map((n) => realPick(n)!.orig)).toEqual([9, 6, 10, 5, 8, 3]);
    expect(lottery2025(DRAFT_2025_ID, 2)).toBe(4); expect(lottery2025(DRAFT_2025_ID, 1)).toBeUndefined(); expect(lottery2025('other', 2)).toBeUndefined();
  });
  it('reads trades made after the officials moved the picks by Sleeper’s columns', () => {
    expect(parsePick(relabeled(1, 10)!)).toEqual({ season: '2026', round: 1, orig: 6 }); // "Creighton's first" was the 1.02, Jake T.'s own lottery pick
    expect(parsePick(relabeled(4, 2)!)).toEqual({ season: '2026', round: 4, orig: 6 }); // "Ryan's fourth" was the 4.05, Jake T.'s
    expect(parsePick(relabeled(10, 8)!)).toEqual({ season: '2026', round: 0, orig: 24 }); // "Lucas's tenth" was a compensation pick
    expect(parsePick(relabeled(5, 1)!)).toEqual({ season: '2026', round: 0, orig: 8 });
  });
});
