// @vitest-environment jsdom
// Dec 2026: weekly picks, phone alerts and official award winners render and call the database the right way
// (isolated test data; nothing here reaches a real database).
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { FIXTURES } from '../lib/fixtures';
import { buildTeams, pairWeek, type SeasonData, type Game } from '../lib/model';
import type { SLeague, SUser, SRoster, SMatchup } from '../lib/sleeper';
import WEEKS from '../data/snapshot/weeks2026.json';
import { regularTotals } from '../lib/awards';

const L = '1316434193596567552';
const league = FIXTURES[`/league/${L}`] as SLeague;
const users = FIXTURES[`/league/${L}/users`] as SUser[], rosters = FIXTURES[`/league/${L}/rosters`] as SRoster[];
const season: SeasonData = { leagueId: L, season: '2026', league, users, rosters, teams: buildTeams(league, users, rosters), fetchedAt: 0, stale: false };
const W = WEEKS as unknown as Record<string, SMatchup[]>;
const games: Game[] = [13, 14].flatMap((w) => pairWeek(season, w, W[String(w)]).map((p) => ({ id: `2026-w${w}-${p.matchupId}`, season: '2026', weeks: [w], type: 'regular' as const, a: p.a, b: p.b, final: true, state: 'final' as const,
  winner: p.a.points > p.b.points ? 'a' as const : p.b.points > p.a.points ? 'b' as const : 'tie' as const })));
// Week 15 as an upcoming week (no points yet)
const upcoming: Game[] = pairWeek(season, 14, W['14']).map((p) => ({ id: `2026-w15-${p.matchupId}`, season: '2026', weeks: [15], type: 'regular' as const, a: { ...p.a, points: 0 }, b: { ...p.b, points: 0 }, final: false, winner: null, state: 'scheduled' as const }));
const all = [...games, ...upcoming];
const ok = <T,>(data: T) => ({ data, loading: false, refresh: () => {}, updatedAt: Date.now() });
const kyle = season.teams.find((t) => t.people.includes('kyle-gaunder' as never))!;
const future = new Date(Date.now() + 2 * 86400e3).toISOString();

const calls: { fn: string; args: unknown[] }[] = [];
const state: { locked: boolean; awardRows: unknown[] } = { locked: false, awardRows: [] };
vi.mock('../lib/fixtures', async () => ({ ...(await vi.importActual<typeof import('../lib/fixtures')>('../lib/fixtures')), isFixtureMode: () => false }));
vi.mock('../lib/context', () => ({ useLeague: () => ({ current: ok(season), games: ok({ games: all, raw: {}, regularWeeks: 14 }), nfl: ok({ week: 15, season: '2026', season_type: 'regular' }) }) }));
vi.mock('../lib/auth', () => ({ OFFICE: { 1: 'Commissioner', 2: 'Co-Commissioner', 3: 'Assistant to the Commissioner' }, useAuth: () => ({ ready: true, session: { user: { id: 'u1' } }, official: true, memberReady: true, provisional: false,
  member: { id: 'm1', user_id: 'u1', email: 'kyle@example.com', person_id: 'kyle-gaunder', display_name: 'Kyle Gaunder', team_id: 'kyle-gaunder', official_rank: 3, active: true }, signOut: () => {}, reload: () => {} }) }));
vi.mock('../lib/backend', async () => {
  const actual = await vi.importActual<typeof import('../lib/backend')>('../lib/backend');
  const gameKey = (g: Game) => [g.a.rosterId, g.b.rosterId].sort((x, y) => x - y).join('-'); // not imported: lib/picks must load with this mock
  // every value is worked out when it's called, after the test data above exists
  const rec = (fn: string, value: () => unknown) => (...args: unknown[]) => { calls.push({ fn, args }); return Promise.resolve(value()); };
  const g14 = () => gameKey(games.find((g) => g.weeks[0] === 14)!);
  const side = (i: 0 | 1) => Number(g14().split('-')[i]);
  return { ...actual, backendReady: true, api: {
    settings: rec('settings', () => [{ key: 'push_public_key', value: 'BPublicKey' }]),
    pickLocks: rec('pickLocks', () => [{ season: '2026', week: 15, lock_at: future, source: 'espn' }]),
    weekPicks: rec('weekPicks', () => (state.locked
      ? { lock_at: new Date(Date.now() - 6e4).toISOString(), locked: true, pickers: 2, picks: [{ person_id: 'alex-warman', name: 'Alex Warman', game: g14(), pick: side(0), mine: false }, { person_id: 'jake-taylor', name: 'Jake Taylor', game: g14(), pick: side(0), mine: false }] }
      : { lock_at: future, locked: false, pickers: 3, picks: [] })),
    seasonPicks: rec('seasonPicks', () => [{ person_id: 'alex-warman', name: 'Alex Warman', week: 14, game: g14(), pick: side(0) }, { person_id: 'jake-taylor', name: 'Jake Taylor', week: 14, game: g14(), pick: side(1) }]),
    submitPick: rec('submitPick', () => undefined), setPickLocks: rec('setPickLocks', () => 1),
    savePush: rec('savePush', () => undefined), pushStatus: rec('pushStatus', () => ({ prefs: { announcements: true, matchup: true, picks: true }, last_ok_at: null, fails: 0, sender: false })),
    pushTest: rec('pushTest', () => undefined), removePush: rec('removePush', () => undefined), awards: rec('awards', () => []), setAward: rec('setAward', () => undefined),
    pushOverview: rec('pushOverview', () => ({ sender_url: null, devices: 0, owners: 0, waiting: 0, recent: [] })), setPushTarget: rec('setPushTarget', () => undefined), setSetting: rec('setSetting', () => undefined),
    submitTrivia: rec('submitTrivia', () => undefined),
    triviaBoard: rec('triviaBoard', () => ({ day: [{ person_id: 'alex-warman', name: 'Alex Warman', score: 7 }, { person_id: 'kyle-gaunder', name: 'Kyle Gaunder', score: 6 }], leaders: [{ person_id: 'kyle-gaunder', name: 'Kyle Gaunder', days: 3, total: 19, perfect: 1 }], alltime: [{ person_id: 'kyle-gaunder', name: 'Kyle Gaunder', days: 40, total: 250, perfect: 6 }] })),
  } };
});
vi.mock('../lib/useAwardRows', () => ({ useAwardRows: () => state.awardRows, refreshAwardRows: () => {} }));
vi.mock('../lib/pwa', async () => ({ ...(await vi.importActual<typeof import('../lib/pwa')>('../lib/pwa')), pushSupported: () => true, isIOS: () => false, isStandalone: () => false,
  currentSubscription: async () => null, subscribe: async () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/x', p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) }) }));
vi.mock('../pages/exploreData', async () => ({ ...(await vi.importActual<typeof import('../pages/exploreData')>('../pages/exploreData')),
  useAll: () => ok({ chain: [], seasons: [season], games, raw: {}, sched: {}, errors: [] }), useMoves: () => ({ data: undefined, loading: true }), usePlayers: () => ({ data: {}, loading: false }) }));

import Picks from '../pages/Picks';
import AppPage from '../pages/AppPage';
import OfficialAwards from '../pages/OfficialAwards';
import OfficialAlerts from '../pages/OfficialAlerts';
import Trivia from '../pages/Trivia';
import { AwardsPanel } from '../pages/Insights';
import { dailySeed } from '../lib/trivia';

const wrap = (el: React.ReactNode, path = '/') => render(<MemoryRouter initialEntries={[path]}>{el}</MemoryRouter>);
beforeEach(() => { calls.length = 0; state.locked = false; state.awardRows = []; (globalThis as { Notification?: unknown }).Notification = { permission: 'default', requestPermission: async () => 'granted' }; });
afterEach(cleanup);

describe('weekly picks page', () => {
  it('opens the coming week with its lock time and saves a pick by game key', async () => {
    wrap(<Picks />, '/picks');
    expect(await screen.findByText(/Week 15 picks/)).toBeTruthy();
    expect(await screen.findByText(/Locks at kickoff/)).toBeTruthy();
    expect(screen.getByText(/3 owners picked so far/)).toBeTruthy();
    const g = upcoming[0];
    fireEvent.click(screen.getAllByRole('button', { name: new RegExp(g.a.teamName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) })[0]);
    await waitFor(() => expect(calls.find((c) => c.fn === 'submitPick')?.args).toEqual(['2026', 15, [g.a.rosterId, g.b.rosterId].sort((x, y) => x - y).join('-'), g.a.rosterId]));
  });
  it('shows everyone’s picks once a week locks, and the leaderboard from final games', async () => {
    state.locked = true;
    wrap(<Picks />, '/picks?w=14');
    expect(await screen.findByText(/Locked at kickoff/)).toBeTruthy();
    expect((await screen.findAllByText(/2 picks/)).length).toBe(1);
    const board = await screen.findByRole('table');
    expect(board.textContent).toMatch(/Alex Warman|Jake Taylor/);
    expect(board.textContent).toMatch(/1.*(Alex Warman|Jake Taylor)/);
  });
});

describe('phone app and alerts page', () => {
  it('turns alerts on for this device with the owner’s choices and current team', async () => {
    wrap(<AppPage />, '/app');
    fireEvent.click(await screen.findByRole('button', { name: 'Turn on alerts for this device' }));
    await waitFor(() => expect(calls.find((c) => c.fn === 'savePush')).toBeTruthy());
    const a = calls.find((c) => c.fn === 'savePush')!.args;
    expect(a.slice(3)).toEqual([{ announcements: true, matchup: true, picks: false }, L, kyle.rosterId]);
    expect(await screen.findByText(/Alerts are on for this device/)).toBeTruthy();
    expect(screen.getByText(/alert sender isn’t connected yet/)).toBeTruthy();
  });
});

describe('official panel: awards and phone alerts', () => {
  it('records Manager of the Year from the site’s leader', async () => {
    wrap(<OfficialAwards />);
    const row = (await screen.findByText('Manager of the Year')).closest('.aw-admin-row') as HTMLElement;
    fireEvent.click(row.querySelector('button')!);
    fireEvent.click(await screen.findByRole('button', { name: /Use the site’s leader/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save winner' }));
    await waitFor(() => expect(calls.find((c) => c.fn === 'setAward')).toBeTruthy());
    const [s, award, winners] = calls.find((c) => c.fn === 'setAward')!.args as [string, string, { people: string[] }[]];
    const reg = regularTotals(games, '2026'); // the site's leader comes from the games it has (Weeks 13–14 here)
    const top = [...season.teams].sort((x, y) => (reg.get(y.rosterId)?.pf ?? 0) - (reg.get(x.rosterId)?.pf ?? 0))[0];
    expect([s, award]).toEqual(['2026', 'Manager of the Year']);
    expect(winners[0].people).toEqual(top.people);
  });
  it('walks through alert setup with the sender code ready to copy', async () => {
    wrap(<OfficialAlerts />);
    expect(await screen.findByText(/1. Make the alert keys/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy the sender code' })).toBeTruthy();
    expect(screen.getByText(/Sender:/).textContent).toMatch(/not connected/);
  });
});

describe('league trivia board', () => {
  it('saves today’s first score once and shows the league board', async () => {
    const { day } = dailySeed();
    localStorage.setItem('gldl.trivia', JSON.stringify({ days: { [day]: 6 }, best: 6 }));
    localStorage.removeItem('gldl.trivia.sent');
    wrap(<Trivia />, '/trivia');
    expect(await screen.findByText('Today in the league')).toBeTruthy();
    await waitFor(() => expect(calls.filter((c) => c.fn === 'submitTrivia').map((c) => c.args)).toEqual([[day, 6]]));
    expect(await screen.findByText('Alex Warman')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Last 30 days' })).toBeTruthy();
    // the all-time board (update 8 adds it): every day ever played, with right answers per day
    fireEvent.click(screen.getByRole('tab', { name: 'All time' }));
    expect(screen.getByRole('heading', { name: 'All time' })).toBeTruthy();
    expect(screen.getByText('250')).toBeTruthy(); expect(screen.getByText('6.3')).toBeTruthy();
    cleanup(); calls.length = 0;
    wrap(<Trivia />, '/trivia');
    expect(await screen.findByText('Alex Warman')).toBeTruthy();
    expect(calls.some((c) => c.fn === 'submitTrivia')).toBe(false); // already sent from this device
  });
});

describe('award ceremony', () => {
  it('shows the leaders, then reveals the recorded winner', async () => {
    state.awardRows = [{ season: '2026', award: 'Manager of the Year', winners: [{ people: ['kyle-gaunder'], team: 'Revenge of the Smith' }], note: 'Most points', updated_at: '' }];
    wrap(<AwardsPanel presentable season="2026" />);
    expect((await screen.findAllByText(/Official/)).length).toBeGreaterThan(0);
    const present = screen.getAllByRole('button').find((b) => /present|show|tv/i.test(b.textContent ?? ''));
    expect(present, screen.getAllByRole('button').map((b) => b.textContent).join(' | ')).toBeTruthy();
    fireEvent.click(present!);
    // MVP first (no recorded winner): straight to Next; then Manager of the Year waits for the reveal
    fireEvent.click(await screen.findByRole('button', { name: 'Next award' }));
    const reveal = await screen.findByRole('button', { name: 'Reveal the winner' });
    expect(screen.queryByText('The winner')).toBeNull();
    fireEvent.click(reveal);
    expect(await screen.findByText('The winner')).toBeTruthy();
    const stage = within(screen.getByRole('dialog'));
    expect(stage.getByText('Kyle Gaunder')).toBeTruthy();
    expect(stage.getByText('Most points')).toBeTruthy();
  });
});
