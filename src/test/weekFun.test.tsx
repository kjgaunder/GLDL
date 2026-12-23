// @vitest-environment jsdom
// Dec 2026: how the league picked each game (only once a week locks) and "This week in GLDL history".
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Game, Side } from '../lib/model';
import { groupPicks } from '../lib/leaguePicks';
import { pickRecords } from '../lib/picks';
import { setTextSize, textSize } from '../components/prefs';
import { LeaguePicksCard, PicksLine, upsetNote } from '../components/LeaguePicks';
import { sameWeekGames } from '../components/ThisWeekHistory';

afterEach(cleanup);
const pick = (name: string, game: string, p: number) => ({ person_id: name.toLowerCase(), name, game, pick: p, mine: false });

describe('league picks', () => {
  it('shows nothing before the lock and groups a locked week by game and side', () => {
    expect(groupPicks({ lock_at: null, locked: false, pickers: 3, picks: [pick('Alex', '3-7', 7)] })).toBeNull();
    const m = groupPicks({ lock_at: '2026-12-17T01:15:00Z', locked: true, pickers: 4, picks: [pick('Alex', '3-7', 7), pick('Jake', '3-7', 7), pick('Ryan', '3-7', 3), pick('Kyle', '1-2', 2)] })!;
    expect(m.get('3-7')?.total).toBe(3);
    expect(m.get('3-7')?.by.get(7)).toEqual(['Alex', 'Jake']);
    expect(m.get('1-2')?.by.get(2)).toEqual(['Kyle']);
  });

  it('calls an upset only when a third or fewer picked the winner, with at least three picks', () => {
    const g = { total: 4, by: new Map([[7, ['Alex', 'Jake', 'Ryan']], [3, ['Kyle']]]) };
    expect(upsetNote(g, { rosterId: 3, teamName: 'Underdogs' })).toBe('Upset: only 1 of 4 picked Underdogs');
    expect(upsetNote(g, { rosterId: 7, teamName: 'Favorites' })).toBeNull();
    expect(upsetNote({ total: 2, by: new Map([[7, ['A', 'B']]]) }, { rosterId: 3, teamName: 'X' })).toBeNull();
    expect(upsetNote({ total: 3, by: new Map([[7, ['A', 'B', 'C']]]) }, { rosterId: 3, teamName: 'X' })).toBe('Upset: nobody picked X');
  });

  it('draws the split on a scoreboard card and the names on the matchup page', () => {
    const picks = groupPicks({ lock_at: 'x', locked: true, pickers: 3, picks: [pick('Alex', '3-7', 7), pick('Jake', '3-7', 7), pick('Ryan', '3-7', 3)] });
    const a = { rosterId: 7, teamName: 'Revenge of the Smith' }, b = { rosterId: 3, teamName: 'Suka My Bazooka' };
    render(<MemoryRouter><PicksLine picks={picks} a={a} b={b} /><LeaguePicksCard picks={picks} a={a} b={b} week={15} winner={b} /></MemoryRouter>);
    expect(screen.getByLabelText('League picks: 2 for Revenge of the Smith, 1 for Suka My Bazooka')).toBeTruthy(); // no winner passed: no upset line
    expect(screen.getByText('Alex, Jake')).toBeTruthy();
    expect(screen.getByText('Upset: only 1 of 3 picked Suka My Bazooka.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Weekly picks ›' }).getAttribute('href')).toBe('/picks?w=15');
  });

  it('draws nothing for a game nobody picked', () => {
    const { container } = render(<MemoryRouter><PicksLine picks={null} a={{ rosterId: 1, teamName: 'A' }} b={{ rosterId: 2, teamName: 'B' }} /></MemoryRouter>);
    expect(container.innerHTML).toBe('');
  });
});

describe('this week in GLDL history', () => {
  const side = (rosterId: number, points: number, who: string): Side => ({ rosterId, key: `k${rosterId}`, people: [who as never], teamName: `T${rosterId}`, points });
  const game = (season: string, weeks: number[], a: number, b: number, extra: Partial<Game> = {}): Game => ({ id: `${season}-${weeks.join('')}-${a}-${b}`, season, weeks, type: 'regular', a: side(1, a, 'alex-warman'), b: side(2, b, 'kyle-gaunder'), final: true, state: 'final', winner: a > b ? 'a' : b > a ? 'b' : 'tie', ...extra } as Game);

  it('picks one game per earlier season: a title game first, else the biggest win, newest season first', () => {
    const games = [
      game('2025', [16], 150, 90), game('2025', [16, 17], 120, 118, { type: 'playoff' as never, label: 'Championship' }),
      game('2024', [16], 100, 99), game('2024', [16], 140, 80),
      game('2023', [15], 130, 70),
      game('2026', [16], 160, 60), // this season: not history
      game('2022', [16], 110, 100, { final: false, state: 'live' as never }),
    ];
    const r = sameWeekGames(games, '2026', 16);
    expect(r.map((x) => [x.g.season, x.why])).toEqual([['2025', 'Championship'], ['2024', 'Biggest win that week']]);
    expect(r[1].g.a.points).toBe(140);
  });
});

describe('picks records', () => {
  const side = (rosterId: number, points: number): Side => ({ rosterId, key: `k${rosterId}`, people: [], teamName: `T${rosterId}`, points });
  const g = (week: number, a: number, b: number, ra: number, rb: number, final = true): Game => ({ id: `w${week}-${a}`, season: '2026', weeks: [week], type: 'regular', a: side(a, ra), b: side(b, rb), final, state: final ? 'final' : 'live', winner: ra > rb ? 'a' : 'b' } as Game);
  // week 1: three games, all final; week 2: one game still live
  const games = [g(1, 1, 2, 100, 90), g(1, 3, 4, 80, 95), g(1, 5, 6, 120, 110), g(2, 1, 3, 100, 99, false)];
  const p = (person: string, week: number, game: string, pick: number) => ({ person_id: person, name: person.toUpperCase(), week, game, pick });
  it('finds the best week, perfect weeks, weekly wins and the best season, counting only finished weeks for the middle two', () => {
    const picks = [p('al', 1, '1-2', 1), p('al', 1, '3-4', 4), p('al', 1, '5-6', 5), p('jt', 1, '1-2', 1), p('jt', 1, '3-4', 3), p('jt', 1, '5-6', 5), p('jt', 2, '1-3', 1)];
    const r = pickRecords([{ season: '2026', picks }], games);
    expect(r.map((x) => [x.label, x.value, x.who.map((w) => w.name).join('+')])).toEqual([
      ['Best week', 3, 'AL'], ['Most perfect weeks', 1, 'AL'], ['Most weekly wins', 1, 'AL'], ['Best season', 3, 'AL'],
    ]);
    expect(r[0].who[0].when).toBe('2026 Week 1');
    expect(pickRecords([{ season: '2026', picks: [] }], games)).toEqual([]);
  });
});

describe('text size setting', () => {
  it('remembers the choice and marks the page before it draws', () => {
    expect(textSize()).toBe(0);
    setTextSize(2); expect(textSize()).toBe(2); expect(document.documentElement.dataset.text).toBe('xl');
    setTextSize(1); expect(document.documentElement.dataset.text).toBe('lg');
    setTextSize(0); expect(textSize()).toBe(0); expect(document.documentElement.dataset.text).toBeUndefined();
  });
});
