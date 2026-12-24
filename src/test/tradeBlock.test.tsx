// @vitest-environment jsdom
// Dec 2026: the trade block. Owners list players and wants; everyone reads every block; players who've left a
// roster drop off; the team page and player page show the block. Isolated test data, no real database.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { FIXTURES } from '../lib/fixtures';
import { buildTeams, type SeasonData } from '../lib/model';
import type { SLeague, SUser, SRoster } from '../lib/sleeper';
import type { PVal } from '../lib/values';
import type { TradeBlockRow } from '../lib/backend';

const L = '1316434193596567552';
const league = FIXTURES[`/league/${L}`] as SLeague;
const users = FIXTURES[`/league/${L}/users`] as SUser[];
// rosters with players (the fixture snapshot has none): Kyle has p1–p4, Alex has p5–p8
const rosters = (FIXTURES[`/league/${L}/rosters`] as SRoster[]).map((r) => ({ ...r, players: r.roster_id === 7 ? ['p1', 'p2', 'p3', 'p4'] : r.roster_id === 1 ? ['p5', 'p6', 'p7', 'p8'] : [] }));
const season: SeasonData = { leagueId: L, season: '2026', league, users, rosters, teams: buildTeams(league, users, rosters), fetchedAt: 0, stale: false };
const kyle = season.teams.find((t) => t.people.includes('kyle-gaunder' as never))!;
const alex = season.teams.find((t) => t.people.includes('alex-warman' as never))!;
const ok = <T,>(data: T) => ({ data, loading: false, refresh: () => {}, updatedAt: Date.now() });
const POS: Record<string, string> = { p1: 'QB', p2: 'RB', p3: 'WR', p4: 'TE', p5: 'WR', p6: 'RB', p7: 'QB', p8: 'WR' };
const vals = new Map<string, PVal>(Object.entries(POS).map(([pid, pos], i) => [pid, { pid, pos, value: 8000 - i * 500, rookie: false } as PVal]));
const players = Object.fromEntries(Object.entries(POS).map(([pid, pos]) => [pid, { player_id: pid, full_name: `Player ${pid.toUpperCase()}`, position: pos, team: 'DET' }]));
const state: { rows: TradeBlockRow[]; calls: unknown[][]; /** the database before update 9 */ old?: boolean } = { rows: [], calls: [] };

vi.mock('../lib/fixtures', async () => ({ ...(await vi.importActual<typeof import('../lib/fixtures')>('../lib/fixtures')), isFixtureMode: () => false }));
vi.mock('../lib/context', () => ({ useLeague: () => ({ current: ok(season), games: ok({ games: [], raw: {}, regularWeeks: 14 }), nfl: ok({ week: 16, season: '2026', season_type: 'regular' }) }) }));
vi.mock('../lib/auth', () => ({ useAuth: () => ({ ready: true, official: false, memberReady: true, provisional: false, session: { user: { id: 'u1' } },
  member: { id: 'm1', user_id: 'u1', email: 'k@example.com', person_id: 'kyle-gaunder', display_name: 'Kyle Gaunder', team_id: 'kyle-gaunder', official_rank: null, active: true }, signOut: () => {}, reload: () => {} }) }));
vi.mock('../lib/backend', async () => {
  const actual = await vi.importActual<typeof import('../lib/backend')>('../lib/backend');
  return { ...actual, backendReady: true, api: {
    tradeBlocks: () => Promise.resolve(state.rows),
    setTradeBlock: (...args: unknown[]) => { state.calls.push(args); const [offering, wants, picks, note, keeping = []] = args as [string[], string[], boolean, string | null, string[] | undefined];
      if (state.old && args[4]) return Promise.reject(new Error('Could not find the function public.set_trade_block(p_keeping, p_note, p_offering, p_picks, p_wants) in the schema cache'));
      state.rows = [...state.rows.filter((r) => r.team_id !== 'kyle-gaunder'), ...(offering.length || wants.length || picks || note || keeping.length ? [{ team_id: 'kyle-gaunder', offering, wants, picks, note, keeping, updated_at: new Date().toISOString() }] : [])]; return Promise.resolve(); },
  } };
});
vi.mock('../pages/valueData', () => ({ useValues: () => ({ vals, curve: { curve: [], samples: 0 }, players: { data: players, loading: false }, all: { data: undefined, loading: true, refresh: () => {} }, moves: { data: undefined, loading: true }, loading: false }) }));
vi.mock('../pages/exploreData', async () => ({ ...(await vi.importActual<typeof import('../pages/exploreData')>('../pages/exploreData')), usePlayers: () => ({ data: players, loading: false }) }));

import TradeBlock from '../pages/TradeBlock';
import { BlockChip, TeamBlockCard } from '../components/TradeBlockBits';
import { refreshTradeBlocks } from '../lib/useTradeBlocks';

const wrap = (el: React.ReactNode) => render(<MemoryRouter initialEntries={['/trade-block']}>{el}</MemoryRouter>);
beforeEach(() => { state.calls = []; state.rows = [{ team_id: 'alex-warman', offering: ['p5', 'p6', 'gone1'], wants: ['QB', 'Picks'], picks: true, note: 'Rebuilding, call me', updated_at: '2026-12-20T15:00:00Z' }]; refreshTradeBlocks(); });
afterEach(cleanup);

describe('trade block page', () => {
  it('shows every block with only players still on the roster, wants, picks and the note', async () => {
    wrap(<TradeBlock />);
    expect(await screen.findByText('Player P5')).toBeTruthy();
    expect(screen.getByText('Player P6')).toBeTruthy();
    expect(screen.getByText(/1 listed player has since left this roster/)).toBeTruthy();
    expect(screen.getByText('Open to moving picks')).toBeTruthy();
    expect(screen.getByText('“Rebuilding, call me”')).toBeTruthy();
    // a link into the calculator with that player moving to Kyle
    const go = screen.getByRole('link', { name: 'Try a trade for Player P5' });
    expect(go.getAttribute('href')).toBe(`/trade-center?tab=calc&lab-teams=${kyle.rosterId},${alex.rosterId}&lab-m=player:p5~${kyle.rosterId}`);
    expect(screen.getByText(/RosterAudit-based/)).toBeTruthy();
  });

  it('saves your block from your own roster and wants, then shows it to everyone', async () => {
    wrap(<TradeBlock />);
    await screen.findByText('Your block');
    // one roster list; the switch above it says what a tap marks
    const P = (n: number) => screen.getByRole('button', { name: new RegExp(`^Player P${n}`) });
    fireEvent.click(P(1)); fireEvent.click(P(3));
    fireEvent.click(screen.getByRole('button', { name: /^Won’t trade/ })); fireEvent.click(P(2));
    // a player is on one list or neither: marking P3 not for trade takes him off the block, and putting him back on the block clears the mark
    fireEvent.click(P(3)); expect(P(3).getAttribute('aria-label')).toBe('Player P3, not for trade');
    fireEvent.click(screen.getByRole('button', { name: /^Would move/ })); fireEvent.click(P(3)); expect(P(3).getAttribute('aria-label')).toBe('Player P3, on your block'); expect(P(2).getAttribute('aria-label')).toBe('Player P2, not for trade');
    fireEvent.click(screen.getByRole('button', { name: 'WR' }));
    fireEvent.click(screen.getByRole('button', { name: 'Youth' }));
    fireEvent.change(screen.getByPlaceholderText(/Anything the other owners should know/), { target: { value: '  Want a young WR  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save my block' }));
    await waitFor(() => expect(state.calls).toHaveLength(1));
    expect(state.calls[0]).toEqual([['p1', 'p3'], ['WR', 'Youth'], false, 'Want a young WR', ['p2']]);
    expect(await screen.findByText('Not for trade')).toBeTruthy();
    expect(await screen.findByText('“Want a young WR”')).toBeTruthy();
    expect(await screen.findByText('Saved.')).toBeTruthy();
    // Alex wants a QB, and Kyle's block has one
    expect(screen.getByText('Your block has a QB they want.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear both lists' }));
    await waitFor(() => expect(state.calls).toHaveLength(2));
    expect(state.calls[1]).toEqual([[], [], false, null, []]);
  });

  it('before the database has update 9, the block still saves and says the not-for-trade list didn’t', async () => {
    state.old = true;
    wrap(<TradeBlock />);
    await screen.findByText('Your block');
    fireEvent.click(screen.getByRole('button', { name: /^Player P1/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Won’t trade/ })); fireEvent.click(screen.getByRole('button', { name: /^Player P2/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save my block' }));
    await waitFor(() => expect(state.calls).toHaveLength(2));
    expect(state.calls[1]).toEqual([['p1'], [], false, null]); // the older four-value save, so the block itself isn't lost
    expect(await screen.findByText(/needs the league database’s update 9/)).toBeTruthy();
    state.old = false;
  });

  it('filters by position offered and by what teams want', async () => {
    wrap(<TradeBlock />);
    await screen.findByText('Player P5');
    fireEvent.change(screen.getByLabelText('Filter by what teams want'), { target: { value: 'TE' } });
    expect(await screen.findByText('No block matches these filters.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Filter by what teams want'), { target: { value: 'Picks' } });
    expect(await screen.findByText('Player P5')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'TE' }));
    expect(await screen.findByText('No block matches these filters.')).toBeTruthy();
  });
});

describe('the block elsewhere', () => {
  it('appears on the team page and as a chip on a listed player', async () => {
    wrap(<><TeamBlockCard t={alex} /><BlockChip pid="p5" owner={alex} /><BlockChip pid="p7" owner={alex} /></>);
    expect(await screen.findByRole('heading', { name: 'On the trade block' })).toBeTruthy();
    expect(screen.getByText(/Looking for:/).parentElement!.textContent).toContain('QB, Picks, open to moving picks');
    const chips = await screen.findAllByRole('link', { name: 'On the trade block' });
    expect(chips).toHaveLength(1);
    expect(chips[0].getAttribute('href')).toBe('/trade-center?tab=block#block-alex-warman');
  });
});
