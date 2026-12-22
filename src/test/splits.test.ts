import { describe, expect, it } from 'vitest';
import { byFantasyPart, byMonth, byOpp, byStretch, byVenue } from '../lib/splits';
import { distinct } from '../lib/format';
const L = (week: number, pts: number, opp: string, date: string, home = true) => ({ season: '2025', week, date, team: 'GB', opp, home, pts });
const lines = [L(1, 10, 'DET', '2025-09-07'), L(2, 20, 'CHI', '2025-09-14', false), L(10, 30, 'DET', '2025-11-09'), L(15, 40, 'MIN', '2025-12-14'), L(18, 0, 'CHI', '2026-01-04', false)];
describe('player splits', () => {
  it('groups by stretch of the season with the difference from his average (20)', () => {
    expect(byStretch(lines).map((b) => [b.key, b.games, b.avg, b.diff])).toEqual([['Weeks 1–4', 2, 15, -5], ['Weeks 10–14', 1, 30, 10], ['Weeks 15–17', 1, 40, 20], ['Week 18', 1, 0, -20]]);
  });
  it('uses the game date for months, with January after December', () => {
    expect(byMonth(lines).map((b) => b.key)).toEqual(['Sep', 'Nov', 'Dec', 'Jan']);
  });
  it('ranks opponents by average and keeps every game', () => {
    expect(byOpp(lines).map((b) => [b.key, b.games, b.avg])).toEqual([['MIN', 1, 40], ['DET', 2, 20], ['CHI', 2, 10]]);
  });
  it('splits home and away, and the fantasy playoffs from the league playoff start', () => {
    expect(byVenue(lines).map((b) => [b.key, b.avg])).toEqual([['Home', 80 / 3], ['Away', 10]]);
    expect(byFantasyPart(lines, 15).map((b) => [b.key, b.games])).toEqual([['Fantasy regular season', 3], ['Fantasy playoffs', 1]]);
  });
  it('adds a decimal only to values that would look the same', () => {
    expect(distinct([14.3, 14.1, 9])).toEqual(['14.3', '14.1', '9']);
  });
});
