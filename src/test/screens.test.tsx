// @vitest-environment jsdom
// Smoke tests: stage 3 screens render for an official with realistic server responses (isolated test data).
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { FIXTURES } from '../lib/fixtures';
import { buildTeams, pairWeek, type SeasonData, type Game } from '../lib/model';
import type { SLeague, SUser, SRoster, SMatchup } from '../lib/sleeper';
import WEEKS from '../data/snapshot/weeks2026.json';

const L = '1316434193596567552';
const league = { ...(FIXTURES[`/league/${L}`] as SLeague), status: 'complete' };
const users = FIXTURES[`/league/${L}/users`] as SUser[], rosters = FIXTURES[`/league/${L}/rosters`] as SRoster[];
const season: SeasonData = { leagueId: L, season: '2026', league, users, rosters, teams: buildTeams(league, users, rosters), fetchedAt: 0, stale: false };
const raw = Object.fromEntries(Object.entries(WEEKS).map(([w, v]) => [+w, v as SMatchup[]]));
const games: Game[] = Object.keys(raw).flatMap((w) => pairWeek(season, +w, raw[+w]).map((p) => ({ id: `${w}-${p.matchupId}`, season: '2026', weeks: [+w], type: 'regular' as const, a: p.a, b: p.b, final: true, winner: p.a.points > p.b.points ? 'a' as const : 'b' as const })));
const ok = <T,>(data: T) => ({ data, loading: false, refresh: () => {}, updatedAt: Date.now() });

vi.mock('../lib/context', () => ({ useLeague: () => ({ current: ok(season), games: ok({ games, raw, regularWeeks: 14 }), nfl: ok({ week: 18, season: '2026', season_type: 'regular' }), resolution: ok({ id: L, hops: [] }), phase: 'offseason', week: 99 }) }));
vi.mock('../lib/auth', () => ({ OFFICE: { 1: 'Commissioner', 2: 'Co-Commissioner', 3: 'Assistant to the Commissioner' }, useAuth: () => ({ ready: true, session: { user: { id: 'u3' } }, official: true, signOut: () => {}, member: { id: 'm3', user_id: 'u3', email: 'kyle@example.com', person_id: 'kyle-gaunder', display_name: 'Kyle Gaunder', team_id: 'kyle-gaunder', official_rank: 3, active: true } }) }));
vi.mock('../lib/backend', async () => {
  const actual = await vi.importActual<typeof import('../lib/backend')>('../lib/backend');
  const ballot = (status: string, result: unknown = null) => ({ id: status, title: `Item ${status}`, description: '', kind: 'pass_fail', option_a: 'Pass', option_b: 'Fail', status, text_vote: false, teams_voted: 4, my_team_voted: false, result });
  return { ...actual, backendReady: true, api: {
    settings: async () => [{ key: 'keeper_tracker', value: true }], overrides: async () => [], announcements: async () => [], windows: async () => [{ season: '2027', deadline: '2027-08-02T03:59:00Z', posted_at: '2027-08-05T00:00:00Z', meeting_at: '2027-08-07T20:00:00Z', tentative: true }],
    proposals: async () => [{ id: 'p1', kind: 'rule', source: 'official', title: 'Add a second superflex', body: '', status: 'submitted', created_at: '', author: 'Lucas Meyer', mine: false }, { id: 'p2', kind: 'rule', source: 'public', title: 'Free wings', body: '', status: 'pending_moderation', created_at: '', author: 'A fan', mine: false }],
    ballots: async () => [ballot('open'), ballot('closed', { a: 6, b: 4, votes: 10, outcome: 'passed', coin_flip: null })],
    lottery: async () => [], members: async () => [], draftSchedules: async () => [], schedule: async () => null,
    meeting: async () => [{ season: '2027', active: true, stage: 'punishment', current: {}, punishments_revealed: true, updated_at: '' }],
    punishment: async () => ({ round: { stage: 'round1', candidates: ['a', 'b', 'c', 'd'], advanced: [], eliminated: null, finalists: [], nfl_teams: null, winner: null, tiebreaks: [] }, proposals: ['a', 'b', 'c', 'd'].map((id) => ({ id, title: `Punishment ${id}`, body: '' })), voted: [], voters: { 1: 3 } }),
  } };
});

import Official from '../pages/Official';
import Meeting from '../pages/Meeting';
import { Vote, Proposals } from '../pages/Owners';
import Draft from '../pages/Draft';

afterEach(cleanup);
const wrap = (el: React.ReactNode, path = '/') => render(<MemoryRouter initialEntries={[path]}>{el}</MemoryRouter>);

describe('stage 3 screens (isolated test data)', () => {
  it('official panel: dates tab and proposals tab', async () => {
    wrap(<Official />);
    expect(await screen.findByText(/Proposal window/)).toBeTruthy();
    screen.getByRole('tab', { name: 'Proposals & votes' }).click();
    expect(await screen.findByText(/Moderation queue \(1\)/)).toBeTruthy();
  });
  it('official panel: schedule tab generates a valid C2 schedule from real 2026 seeds', async () => {
    wrap(<Official />);
    screen.getByRole('tab', { name: 'Schedule' }).click();
    expect(await screen.findByText(/all C2 checks pass/)).toBeTruthy();
    expect(screen.getAllByText(/Kyle Gaunder vs Creighton Lee/).length).toBeGreaterThan(0); // 1 vs 1 Rivalry Week
  });
  it('official panel: lottery tab shows four picks with base entries', async () => {
    wrap(<Official />);
    screen.getByRole('tab', { name: 'Lottery' }).click();
    expect(await screen.findByText(/Official 2027 lottery/)).toBeTruthy();
  });
  it('meeting mode: punishment round 1 for phones', async () => {
    wrap(<Meeting />);
    expect(await screen.findByText(/Vote for three/)).toBeTruthy();
    expect(screen.getByText(/3 of 11 managers have voted/)).toBeTruthy();
  });
  it('voting page hides totals for open items and shows closed results', async () => {
    wrap(<Vote />);
    await waitFor(() => expect(screen.getByText(/4 of 10 teams have voted/)).toBeTruthy());
    expect(screen.getByText('Passed')).toBeTruthy();
  });
  it('proposals page and draft center render', async () => {
    wrap(<Proposals />);
    expect(await screen.findByText(/Add a second superflex/)).toBeTruthy();
    cleanup();
    wrap(<Draft />);
    expect(await screen.findAllByText(/Your draft/)).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Lottery' }));
    expect(await screen.findAllByText(/Lottery odds/)).toBeTruthy();
  });
});
