// @vitest-environment jsdom
// The league provider gives every page the moved-on week once the NFL schedule shows the week is over.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import type { SGame } from '../lib/sleeper';

const sched: { games: SGame[] } = { games: [] };
vi.mock('../lib/sleeper', async () => {
  const actual = await vi.importActual<typeof import('../lib/sleeper')>('../lib/sleeper');
  return { ...actual, sleeper: { ...actual.sleeper,
    state: async () => ({ data: { week: 15, season: '2026', season_type: 'regular', league_season: '2026' } }),
    schedule: async () => ({ data: sched.games }),
  } };
});
vi.mock('../lib/model', async () => {
  const actual = await vi.importActual<typeof import('../lib/model')>('../lib/model');
  return { ...actual,
    resolveCurrentLeague: async () => ({ id: 'L' }),
    loadSeason: async () => ({ leagueId: 'L', season: '2026', league: { season: '2026', status: 'in_season', settings: { playoff_week_start: 15 } }, users: [], rosters: [], teams: [], fetchedAt: 1, stale: false }),
    loadGames: async () => ({ games: [], raw: {}, regularWeeks: 14 }),
  };
});
vi.mock('../lib/fixtures', async () => ({ ...(await vi.importActual<typeof import('../lib/fixtures')>('../lib/fixtures')), isFixtureMode: () => false }));

import { LeagueProvider, useLeague } from '../lib/context';

function Show() { const { week, sleeperWeek } = useLeague(); return <p>site {week} sleeper {sleeperWeek ?? '-'}</p>; }
afterEach(cleanup);
const g = (week: number, status: string, i: number): SGame => ({ week, status, date: '2026-12-21', home: `H${i}`, away: `A${i}`, game_id: `${week}-${i}` });

describe('league provider week', () => {
  it('moves the whole site to Week 16 once every Week 15 game is final', async () => {
    sched.games = [g(15, 'complete', 1), g(15, 'complete', 2), g(16, 'pre_game', 3)];
    render(<LeagueProvider><Show /></LeagueProvider>);
    expect(await screen.findByText('site 16 sleeper 15')).toBeTruthy();
  });
  it('stays on Week 15 while a game is still on', async () => {
    sched.games = [g(15, 'complete', 1), g(15, 'in_game', 2)];
    render(<LeagueProvider><Show /></LeagueProvider>);
    expect(await screen.findByText('site 15 sleeper 15')).toBeTruthy();
  });
});
