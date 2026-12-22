import { describe, expect, it } from 'vitest';
import { lineupScore, missedSwaps, type MSide } from '../pages/MatchupTabs';

const players = { q1: { player_id: 'q1', position: 'QB' }, q2: { player_id: 'q2', position: 'QB' }, w1: { player_id: 'w1', position: 'WR' }, w2: { player_id: 'w2', position: 'WR' }, r1: { player_id: 'r1', position: 'RB' } } as never;
const slots = ['QB', 'WR', 'FLEX'];
const side = (pp: Record<string, number>): MSide => ({ t: {} as never, starters: ['q1', 'w1', 'r1'], m: { roster_id: 1, matchup_id: 1, points: 0, starters: ['q1', 'w1', 'r1'], players: ['q1', 'w1', 'r1', 'q2', 'w2'], players_points: pp } });

describe('matchup decisions', () => {
  it('finds each bench player once, biggest gain first', () => {
    const s = side({ q1: 10, w1: 5, r1: 4, q2: 18, w2: 12 });
    const sw = missedSwaps(s, slots, players);
    expect(sw.map((x) => [x.out, x.in, x.gain])).toEqual([['q1', 'q2', 8], ['r1', 'w2', 8]]);
  });
  it('scores the lineup against the best one', () => {
    const r = lineupScore(side({ q1: 10, w1: 5, r1: 4, q2: 18, w2: 12 }), slots, players);
    expect(r.actual).toBe(19); expect(r.optimal).toBe(35); expect(r.left).toBe(16); expect(r.inOpt).toBe(1);
  });
  it('a perfect lineup has nothing to swap', () => {
    const s = side({ q1: 20, w1: 15, r1: 14, q2: 3, w2: 2 });
    expect(missedSwaps(s, slots, players)).toEqual([]); expect(lineupScore(s, slots, players).left).toBe(0);
  });
});

import { dayTotals } from '../pages/MatchupTabs';
describe('momentum by game day', () => {
  it('adds starter points by the date of each NFL game, and leaves future days empty', () => {
    const A = side({ q1: 10, w1: 5, r1: 4 }), B = side({ q1: 7, w1: 1, r1: 20 });
    const teams: Record<string, string> = { q1: 'DET', w1: 'CHI', r1: 'KC' };
    const games = [
      { week: 3, date: '2026-09-17', home: 'DET', away: 'GB', status: 'complete', game_id: '1' },
      { week: 3, date: '2026-09-20', home: 'CHI', away: 'MIN', status: 'complete', game_id: '2' },
      { week: 3, date: '2026-09-21', home: 'KC', away: 'BUF', status: 'pre_game', game_id: '3' },
    ];
    const { steps } = dayTotals(A, B, games, 3, (p) => teams[p]);
    expect(steps.map((s) => [s.day, s.a, s.b])).toEqual([['Thu', 10, 7], ['Sun', 15, 8], ['Mon', null, null]]);
  });
});

import { logRows, teamStints } from '../pages/PlayerGameLog';
describe('player game log', () => {
  const line = (team: string, pts: number) => ({ player_id: 'x', team, stats: { p: pts } });
  it('scores each week and pairs it with its projection, skipping weeks with no game', () => {
    const r = logRows({ '1': line('CHI', 10), '2': null, '3': line('CHI', 22) }, { '1': line('CHI', 15) }, { p: 1 });
    expect(r.map((x) => [x.w, x.pts, x.proj])).toEqual([[1, 10, 15], [3, 22, null]]);
  });
  it('groups NFL teams into runs of weeks', () => {
    expect(teamStints({ '1': line('CHI', 1), '2': line('CHI', 1), '4': line('DET', 1), '5': line('DET', 1) })).toEqual([{ team: 'CHI', from: 1, to: 2, games: 2 }, { team: 'DET', from: 4, to: 5, games: 2 }]);
  });
});

import { outlook } from '../pages/PlayerDynasty';
describe('three-year outlook estimate', () => {
  it('declines a running back past his peak', () => {
    const o = outlook('RB', 28, 20, 14, 20, 2026, { player_id: 'x', team: 'DET', depth_chart_order: 1 } as never)!;
    expect(o.years.map((y) => y.season)).toEqual([2027, 2028, 2029]);
    expect(o.years[0].ppg).toBeLessThan(20); expect(o.years[2].ppg).toBeLessThan(o.years[0].ppg);
  });
  it('a young backup gets a small cut, a player with no team a bigger one', () => {
    const young = outlook('WR', 22, 10, 14, null, 2026, { player_id: 'x', team: 'DET', depth_chart_order: 3 } as never)!;
    const none = outlook('WR', 22, 10, 14, null, 2026, { player_id: 'x', team: null } as never)!;
    expect(young.years[0].ppg).toBeGreaterThan(none.years[0].ppg);
  });
  it('gives no estimate without real scoring', () => { expect(outlook('RB', 24, 0, 0, null, 2026)).toBeNull(); });
});

import { dealStyle } from '../pages/PlayerDeals';
describe('trade deal styles', () => {
  it('labels pick-heavy deals Rebuild and win-now player deals Contend now', () => {
    expect(dealStyle([{ id: 'pick:a', label: '1st', value: 80, kind: 'pick' }, { id: 'player:b', label: 'B', value: 20, kind: 'player', win: 10 }])[0]).toBe('rebuild');
    expect(dealStyle([{ id: 'player:a', label: 'A', value: 50, kind: 'player', win: 60 }, { id: 'player:b', label: 'B', value: 50, kind: 'player', win: 50 }])[0]).toBe('contend');
    expect(dealStyle([{ id: 'player:a', label: 'A', value: 60, kind: 'player', win: 20 }, { id: 'pick:b', label: '2nd', value: 40, kind: 'pick' }])[0]).toBe('balanced');
  });
});

import { lineupPpg } from '../pages/PlayerDeals';
describe('lineup points per game', () => {
  it('uses only the spots a lineup really uses (QB 2, RB 3, WR 4, TE 2)', () => {
    const info: Record<string, { pos: string; ppg: number }> = { a: { pos: 'QB', ppg: 20 }, b: { pos: 'QB', ppg: 15 }, c: { pos: 'QB', ppg: 10 }, d: { pos: 'TE', ppg: 8 } };
    expect(lineupPpg(['a', 'b', 'c', 'd'], (id) => info[id])).toBe(43);
  });
});

import { bookRows, series } from '../pages/HallOfFame';
describe('hall of fame', () => {
  const g = (season: string, w: number, a: string, ap: number, b: string, bp: number, type = 'regular') => ({ id: `${season}${w}${a}`, season, weeks: [w], type, final: true, a: { rosterId: 1, key: a, people: [a], teamName: a, points: ap }, b: { rosterId: 2, key: b, people: [b], teamName: b, points: bp } }) as never;
  const games = [g('2025', 1, 'x', 100, 'y', 90), g('2025', 2, 'y', 120, 'x', 115), g('2025', 16, 'x', 130, 'y', 125, 'playoff'), g('2026', 1, 'x', 110, 'z', 100)];
  it('counts an all-time series from either side, with playoff and close games', () => {
    const s = series(games, 'x', 'y');
    expect([s.aw, s.bw, s.games, s.playoff, s.close]).toEqual([2, 1, 3, 1, 2]);
  });
  it('builds a record book with points, records and streaks', () => {
    const r = bookRows(games, 'all', 'regular').find((x) => x.people[0] === 'x')!;
    expect([r.w, r.l, r.pf, r.curStreak, r.bestStreak]).toEqual([2, 1, 325, 1, 1]);
  });
});

import { flagOf, kickoffs } from '../lib/weather';
import { vi } from 'vitest';
describe('game day weather', () => {
  it('flags wind, snow and indoor games', () => {
    expect(flagOf({ temp: 27, wind: 23, gust: 36, precip: 70, code: 73, source: 'open-meteo' }, false).flag).toBe('High wind');
    expect(flagOf({ temp: 30, wind: 8, gust: 12, precip: 70, code: 73, source: 'open-meteo' }, false).flag).toBe('Snow');
    expect(flagOf(undefined, true).flag).toBe('Indoors');
    expect(flagOf({ temp: 60, wind: 5, gust: 8, precip: 0, code: 0, source: 'open-meteo' }, false).score).toBe(0);
  });
  it('falls back to Sleeper dates when ESPN cannot be read', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('blocked'));
    const k = await kickoffs('2026', 15, [{ week: 15, date: '2026-12-20', home: 'BUF', away: 'CLE' }, { week: 14, date: '2026-12-13', home: 'GB', away: 'CHI' }]);
    expect(k).toEqual([{ home: 'BUF', away: 'CLE', when: '2026-12-20T18:00:00Z', source: 'sleeper' }]);
    f.mockRestore();
  });
});
