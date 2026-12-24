import { describe, it, expect } from 'vitest';
import { sandbox, flips, ruleGroup, ruleLabel } from '../lib/sandbox';
import type { SMatchup } from '../lib/sleeper';
describe('scoring sandbox', () => {
  it('recalculates with one rule changed and finds flipped games', () => {
    const raw = { 9: [{ roster_id: 1, matchup_id: 2, starters: ['KC', 'x'] }, { roster_id: 2, matchup_id: 2, starters: ['BUF', 'y'] }] as unknown as SMatchup[] };
    const stats = new Map([[9, [{ player_id: 'KC', stats: { def_forced_punts: 6, sack: 2 } }, { player_id: 'BUF', stats: { def_forced_punts: 2, sack: 3 } }, { player_id: 'x', stats: { rec: 10 } }, { player_id: 'y', stats: { rec: 10.25 } }]]]);
    const sc = { def_forced_punts: 0.25, sack: 1, rec: 1 };
    const g = sandbox(raw, stats, sc, 'def_forced_punts', 0, [9]);
    expect(g[0].cur).toEqual([13.5, 13.75]); // 1.5+2+10 vs 0.5+3+10.25
    expect(g[0].test).toEqual([12, 13.25]);
    expect(g[0].stat).toEqual([6, 2]);
    expect(flips(g)).toHaveLength(0);
    const g2 = sandbox(raw, stats, sc, 'def_forced_punts', 1, [9]);
    expect(flips(g2)).toHaveLength(1); // 18 vs 15.25
    expect(ruleGroup('def_forced_punts')).toBe('Team defense');
    expect(ruleLabel('def_forced_punts')).toBe('Forced punt');
  });
});
