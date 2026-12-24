import { describe, expect, it } from 'vitest';
import { STAT_MORE, STATS } from '../lib/glossary';

describe('every stat has a full card', () => {
  it('all seven lines are there for every stat in the glossary, and none is empty', () => {
    for (const s of STATS) {
      const more = STAT_MORE[s.key];
      expect(more, s.key).toBeTruthy();
      for (const line of [s.short, s.how, more.uses, more.covers, more.limits, more.why]) expect(line.trim().length, s.key).toBeGreaterThanOrEqual(6);
    }
    expect(Object.keys(STAT_MORE).sort()).toEqual(STATS.map((s) => s.key).sort()); // and no card for a stat that isn't listed
  });
});
