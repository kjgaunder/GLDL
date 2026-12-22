import { describe, expect, it } from 'vitest';
import { weeklySuperlatives } from '../lib/weekdata';
import type { SeasonData } from '../lib/model';

const sd = { season: '2026', league: { roster_positions: ['QB', 'BN'] }, teams: [1, 2, 3, 4].map((r) => ({ key: `k${r}`, rosterId: r, people: [`p${r}`], teamName: `T${r}` })) } as unknown as SeasonData;
const M = (r: number, mid: number, pts: number, bench = 0) => ({ roster_id: r, matchup_id: mid, points: pts, players: [`q${r}`, `b${r}`], starters: [`q${r}`], starters_points: [pts], players_points: { [`q${r}`]: pts, [`b${r}`]: bench } }) as never;

describe('weekly award runners-up', () => {
  const list = weeklySuperlatives(sd, [M(1, 1, 120.4), M(2, 1, 100), M(3, 2, 120.2, 5), M(4, 2, 90, 7)], undefined);
  const hi = list.find((a) => a.key === 'high')!;
  it('lists 2nd and 3rd place', () => {
    expect(hi.runners?.map((r) => [r.rank, r.who[0]])).toEqual([[2, 'p3'], [3, 'p2']]);
  });
  it('adds a decimal when two places would look tied', () => {
    expect(hi.value).toBe('120.4'); expect(hi.runners![0].value).toBe('120.2'); expect(hi.runners![1].value).toBe('100');
  });
  it('bench MVP runners-up come from the bench only', () => {
    expect(list.find((a) => a.key === 'benchmvp')!.runners?.map((r) => r.note)).toEqual(['Player b3']);
  });
});
