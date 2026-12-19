import { describe, it, expect } from 'vitest';
import { buildBracket, decide, type Seeded } from '../lib/bracket';

const seeds: Seeded[] = [];
['K', 'L', 'A', 'C', 'J'].forEach((k, i) => seeds.push({ key: k, div: 1, seed: i + 1, overallRank: [1, 4, 6, 7, 10][i] }));
['CR', 'R', 'KK', 'F', 'JT'].forEach((k, i) => seeds.push({ key: k, div: 2, seed: i + 1, overallRank: [2, 3, 5, 8, 9][i] }));

const scores: Record<string, [number, number]> = {
  '15:L:A': [120, 110], '15:R:KK': [100, 130], '15:C:J': [90, 95], '15:F:JT': [101, 99],
  '16:K:L': [140, 100], '16:CR:KK': [110, 110], '16:A:R': [80, 90], '16:J:F': [60, 61], '16:C:JT': [70, 71],
  '17:K:CR': [150, 149], '17:L:KK': [100, 99],
};
const score = (w: number, a: string, b: string) => { const s = scores[`${w}:${a}:${b}`]; return s ? { a: s[0], b: s[1], matchupVerified: true } : undefined; };

describe('F1–F3 bracket', () => {
  it('seeds Week 15 by division: 2v3 and 4v5, No. 1 seeds bye', () => {
    const b = buildBracket({ seeds, startWeek: 15, currentWeek: 15, seasonComplete: false, score });
    const g = Object.fromEntries(b.games.map((x) => [x.id, x]));
    expect([g.wc1.a?.key, g.wc1.b?.key]).toEqual(['L', 'A']);
    expect([g.lb2.a?.key, g.lb2.b?.key]).toEqual(['F', 'JT']);
    expect(g.wc1.status).toBe('live');
    expect(g.sf1.b).toBeNull(); // awaiting wild card winner
    expect(b.champion).toBeUndefined();
  });
  it('higher seed wins a tied postseason game', () => {
    const b = buildBracket({ seeds, startWeek: 15, currentWeek: 18, seasonComplete: false, score });
    const sf2 = b.games.find((x) => x.id === 'sf2')!;
    expect(sf2.winner?.key).toBe('CR');
    expect(sf2.tieRule).toMatch(/higher seed/);
  });
  it('equal seeds across divisions use overall standings', () => {
    const a = seeds[1], b = seeds[6]; // both No. 2 seeds: L (overall 4), R (overall 3)
    expect(decide(a, b, { a: 10, b: 10, matchupVerified: true }).w.key).toBe('R');
  });
  it('produces placements 1–10 and only crowns a champion when the season is complete', () => {
    const live = buildBracket({ seeds, startWeek: 15, currentWeek: 18, seasonComplete: false, score });
    expect(live.champion).toBeUndefined();
    expect(live.provisionalChampion?.key).toBe('K');
    const done = buildBracket({ seeds, startWeek: 15, currentWeek: 99, seasonComplete: true, score });
    expect(done.champion?.key).toBe('K');
    expect(done.placements).toMatchObject({ K: 1, CR: 2, L: 3, KK: 4, R: 5, A: 6, F: 7, J: 8, JT: 9, C: 10 });
    // fifth place game does not affect the toilet bowl
    expect(Object.keys(done.placements)).toHaveLength(10);
  });
});
