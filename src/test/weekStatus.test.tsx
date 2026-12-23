// @vitest-environment jsdom
// Audit, Dec 2026: Week 16 is current, Sleeper hasn't paired the semifinals yet and nobody has kicked off.
// The games last week's results set are shown as anticipated, never LIVE and never 0–0.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { FIXTURES } from '../lib/fixtures';
import { buildTeams, type Game, type SeasonData, type Side } from '../lib/model';
import type { SLeague, SUser, SRoster, SMatchup } from '../lib/sleeper';

vi.mock('../lib/sleeper', async () => {
  const actual = await vi.importActual<typeof import('../lib/sleeper')>('../lib/sleeper');
  return { ...actual, sleeper: { ...actual.sleeper, projections: async () => ({ data: [] }), schedule: async () => ({ data: [] }) } };
});
vi.mock('../pages/exploreData', () => ({ usePlayers: () => ({ data: {}, loading: false }) }));

import { WeekGames } from '../pages/HomeParts';

afterEach(cleanup);
const L = '1316434193596567552';
const league = FIXTURES[`/league/${L}`] as SLeague;
const users = FIXTURES[`/league/${L}/users`] as SUser[], rosters = FIXTURES[`/league/${L}/rosters`] as SRoster[];
const cur: SeasonData = { leagueId: L, season: '2026', league, users, rosters, teams: buildTeams(league, users, rosters), fetchedAt: 0, stale: false };
const side = (rid: number): Side => { const t = cur.teams.find((x) => x.rosterId === rid)!; return { rosterId: rid, key: t.key, people: t.people, teamName: t.teamName, points: 0 }; };
const semi = (id: string, a: number, b: number): Game => ({ id, season: '2026', weeks: [16], type: 'playoff', label: 'Semifinal', a: side(a), b: side(b), winner: null, final: false, state: 'awaiting' });
const labels = [semi('sf1', 7, 1), semi('sf2', 10, 4)];
// Sleeper's week 16 before the matchups are posted: every roster at zero with no matchup id
const wk16: SMatchup[] = cur.teams.map((t) => ({ roster_id: t.rosterId, matchup_id: null, points: 0, custom_points: null }));

describe('one game status everywhere', () => {
  it('shows anticipated semifinals, not LIVE 0–0, before Sleeper pairs them', () => {
    const { container } = render(<MemoryRouter><WeekGames cur={cur} sg={{ games: labels, raw: { 16: wk16 }, regularWeeks: 14 }} week={16} sel={16} title="Week 16 games" labels={labels} /></MemoryRouter>);
    const text = container.textContent ?? '';
    if (process.env.SHOW) console.log(text);
    expect(text).toContain('Anticipated');
    expect(text).not.toMatch(/\bLIVE\b/);
    expect(text).not.toContain('0–0');
    expect(text).not.toContain('No matchups');
  });
});
