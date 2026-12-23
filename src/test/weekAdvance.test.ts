// Dec 2026: the site moves to the next week as soon as every NFL game of the week is final, instead of waiting a day
// or two for Sleeper's own week to change.
import { describe, it, expect } from 'vitest';
import { advanceWeek, derivePhase, schedPollMs, weekFor } from '../lib/context';
import type { SGame, SLeague, SNflState } from '../lib/sleeper';

const nfl = (week: number, season_type = 'regular'): SNflState => ({ week, season: '2026', season_type, league_season: '2026' });
const game = (week: number, status: string, i = 0): SGame => ({ week, status, date: '2026-12-21', home: `H${i}`, away: `A${i}`, game_id: `${week}-${i}` });
const league = { season: '2026', status: 'in_season', settings: { playoff_week_start: 15 } } as unknown as SLeague;

describe('moving to the next week', () => {
  it('moves on once every game of Sleeper’s week is final, and not before', () => {
    expect(advanceWeek(nfl(15), [game(15, 'complete', 1), game(15, 'in_game', 2), game(16, 'pre_game')])?.week).toBe(15);
    expect(advanceWeek(nfl(15), [game(15, 'complete', 1), game(15, 'complete', 2), game(16, 'pre_game')])?.week).toBe(16);
    // a postponed game keeps the week open
    expect(advanceWeek(nfl(15), [game(15, 'complete', 1), game(15, 'pre_game', 2)])?.week).toBe(15);
  });

  it('leaves Sleeper’s week alone without a schedule, outside the regular season and at Week 18', () => {
    const s = nfl(15);
    expect(advanceWeek(s, null)).toBe(s);
    expect(advanceWeek(s, [])).toBe(s);
    expect(advanceWeek(nfl(3, 'post'), [game(3, 'complete')])?.week).toBe(3);
    expect(advanceWeek(nfl(18), [game(18, 'complete')])?.week).toBe(18);
    expect(advanceWeek(nfl(15), [game(14, 'complete')])?.week).toBe(15); // no games listed for that week
  });

  it('flows into the week and phase the whole site uses', () => {
    const moved = advanceWeek(nfl(14), [game(14, 'complete', 1), game(14, 'complete', 2)]);
    expect(weekFor(moved, league)).toBe(15);
    expect(derivePhase(moved, league)).toBe('playoffs');
    expect(derivePhase(nfl(14), league)).toBe('regular');
  });

  it('checks the schedule often while games are on, rarely before, and not at all once the week is done', () => {
    expect(schedPollMs([game(15, 'pre_game', 1), game(15, 'pre_game', 2)], 15)).toBe(30 * 60_000);
    expect(schedPollMs([game(15, 'complete', 1), game(15, 'pre_game', 2)], 15)).toBe(5 * 60_000);
    expect(schedPollMs([game(15, 'complete', 1), game(15, 'complete', 2)], 15)).toBe(0);
    expect(schedPollMs(null, 15)).toBe(30 * 60_000);
  });
});
