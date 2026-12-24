// @vitest-environment jsdom
// Dec 2026: the rookie mock draft (Draft Central) uses the real incoming class plus the likely keeper cuts and the
// best free agents (G3), keeps the position limits, and can be undone, finished and graded. Nothing is saved.
import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { FIXTURES } from '../lib/fixtures';
import { buildTeams, teamPeopleLabel, type SeasonData } from '../lib/model';
import type { SLeague, SUser, SRoster, SPlayer } from '../lib/sleeper';
import type { PVal } from '../lib/values';
import { teamIdFor } from '../lib/backend';
import { PROSPECTS_2027 } from '../data/prospects2027';
import {
  cpuPick, gradeByRank, gradeOf, keeperPlans, poolSource, prospectPool, rookieCurve, seeded, simulate, sleeperRookiePool, slotsFrom, undoMine, veteranPool,
  type MockPick, type PoolPlayer,
} from '../lib/mockDraft';

const L = '1316434193596567552';
const league = FIXTURES[`/league/${L}`] as SLeague;
const users = FIXTURES[`/league/${L}/users`] as SUser[], rosters = FIXTURES[`/league/${L}/rosters`] as SRoster[];
const season: SeasonData = { leagueId: L, season: '2026', league, users, rosters, teams: buildTeams(league, users, rosters), fetchedAt: 0, stale: false };
const ids = season.teams.map((t) => teamIdFor(t.people));
const order = [1, 2, 3, 4, 5, 6, 7].map((r) => ids.map((id, i) => ({ pick: `${r}.${String(i + 1).padStart(2, '0')}`, original: id, current: id })));
const v = (pid: string, pos: string, value: number, extra: Partial<PVal> = {}) => ({ pid, pos, value, dyn: value, rookie: false, team: 'DET', age: 25, ...extra }) as PVal;
// last year's rookie class: 20 valued players, so prospects are priced on the same scale
const vals = new Map<string, PVal>([...Array.from({ length: 20 }, (_, i) => [`r${i}`, v(`r${i}`, i % 4 === 0 ? 'QB' : 'WR', 9000 - i * 300, { rookie: true })] as [string, PVal]), ['fa1', v('fa1', 'RB', 5000)], ['k1', v('k1', 'K', 900)]]);
// the screen tests' league: every team holds two of last year's rookies, and one deep team has 24 players, so by the
// Keeper tracker's rule (best 20) four of its depth players are likely cuts
const deepTeam = season.teams.find((t) => teamIdFor(t.people) !== 'kyle-gaunder')!;
const depth = Array.from({ length: 22 }, (_, i) => `d${i}`);
depth.forEach((d, i) => vals.set(d, v(d, 'WR', 4600 - i * 20)));
const rosters2 = rosters.map((r, i) => ({ ...r, players: [`r${2 * i}`, `r${2 * i + 1}`, ...(r.roster_id === deepTeam.rosterId ? depth : [])] }));
const league2: SeasonData = { ...season, rosters: rosters2, teams: buildTeams(league, users, rosters2) };
const playersData: Record<string, SPlayer> = {
  fa1: { player_id: 'fa1', full_name: 'Free Agent One', position: 'RB', team: 'DET' }, k1: { player_id: 'k1', full_name: 'Kicker One', position: 'K', team: 'DET' },
  ...Object.fromEntries(depth.map((d, i) => [d, { player_id: d, full_name: `Depth Player ${i}`, position: 'WR', team: 'DET' }])),
};
const ok = <T,>(data: T) => ({ data, loading: false, refresh: () => {}, updatedAt: Date.now() });

vi.mock('../lib/context', () => ({ useLeague: () => ({ nfl: ok({ week: 16, season: '2026', season_type: 'regular', league_season: '2026' }) }) }));
let shownVals: Map<string, PVal> | undefined = vals; // what the values hook hands the screen (a test can change it)
vi.mock('../pages/valueData', () => ({ useValues: () => ({ vals: shownVals, curve: { curve: [], samples: 0 }, players: { data: playersData, loading: false }, loading: false }) }));

import MockDraft from '../pages/MockDraft';

describe('the 2027 prospect list', () => {
  it('is a clean ranking of real fantasy prospects with one entry each', () => {
    expect(PROSPECTS_2027.length).toBeGreaterThanOrEqual(60);
    expect(PROSPECTS_2027.map((p) => p.rank)).toEqual(PROSPECTS_2027.map((_, i) => i + 1));
    expect(new Set(PROSPECTS_2027.map((p) => p.name)).size).toBe(PROSPECTS_2027.length);
    expect(PROSPECTS_2027.every((p) => ['QB', 'RB', 'WR', 'TE'].includes(p.pos) && p.school && p.lists >= 1 && p.lists <= 4)).toBe(true);
    expect(PROSPECTS_2027[0]).toMatchObject({ name: 'Jeremiah Smith', pos: 'WR', school: 'Ohio State', lists: 4 });
  });
});

describe('mock draft rules', () => {
  it('uses Sleeper’s rookies once the class is on NFL teams, the prospect list before, and nothing for an unlisted class', () => {
    expect(poolSource('2027', '2027', 0)).toBe('prospects');
    expect(poolSource('2027', '2027', 140)).toBe('sleeper');
    expect(poolSource('2028', '2027', 3)).toBe('none');
  });

  it('counts only the draft class as Sleeper rookies, never last year’s (the shared rookie rule)', () => {
    const players: Record<string, SPlayer> = {
      a: { player_id: 'a', full_name: 'New Rookie', position: 'WR', team: 'CHI', years_exp: 0 },
      b: { player_id: 'b', full_name: 'Last Year', position: 'RB', team: 'GB', years_exp: 0 }, // before Sleeper rolls the league year, 2026's class still shows 0
      c: { player_id: 'c', full_name: 'Unsigned', position: 'QB', team: null, years_exp: 0 },
    };
    const pv = new Map<string, PVal>([['a', v('a', 'WR', 4000, { rookie: true })], ['b', v('b', 'RB', 3000, { rookie: true })]]);
    expect(sleeperRookiePool(players, pv, new Set(), '2027', '2026').map((p) => p.id)).toEqual([]);
    expect(sleeperRookiePool(players, pv, new Set(), '2027', '2027').map((p) => p.id)).toEqual(['a', 'b']);
    expect(sleeperRookiePool(players, pv, new Set(['b']), '2027', '2027').map((p) => p.id)).toEqual(['a']);
  });

  it('prices the nth prospect like the nth most valuable player of last year’s class, and says so', () => {
    const c = rookieCurve(vals, 30);
    expect(c.basis).toBe('rookies');
    expect(c.values[0]).toBe(9000); expect(c.values[19]).toBe(9000 - 19 * 300);
    expect(c.values[20]).toBeLessThan(c.values[19]);
    expect(rookieCurve(new Map(), 10).basis).toBe('rank');
  });

  it('keeps each computer team inside the 5-QB, 3-kicker and 3-defense limits and leaves kickers for the last round', () => {
    const pool: PoolPlayer[] = [{ id: 'q', name: 'Q', pos: 'QB', from: 'x', value: 9000, rookie: true }, { id: 'w', name: 'W', pos: 'WR', from: 'x', value: 5000, rookie: true }, { id: 'k', name: 'K', pos: 'K', from: 'x', value: 9500, rookie: false }];
    const r = seeded(1);
    expect(cpuPick(pool, new Set(), { QB: 5, K: 0, DEF: 0 }, 1, 3, false, r)?.id).toBe('w');
    expect(cpuPick(pool, new Set(), { QB: 2, K: 0, DEF: 0 }, 1, 3, false, r)?.id).toBe('q');
    expect(cpuPick(pool, new Set(), { QB: 3, K: 0, DEF: 0 }, 1, 3, false, r)?.id).toBe('q');
    expect(cpuPick(pool, new Set(), { QB: 3, K: 0, DEF: 0 }, 3, 3, false, r)?.id).toBe('k');
    expect(cpuPick(pool, new Set(), { QB: 3, K: 3, DEF: 0 }, 3, 3, false, r)?.id).toBe('q');
  });

  it('drafts to your pick, undoes your pick with everything after it, and grades against what each slot usually gets', () => {
    const slots = slotsFrom(order, 2);
    expect(slots).toHaveLength(20); expect(slots[10]).toMatchObject({ overall: 11, label: '2.01', round: 2 });
    const pool = prospectPool(PROSPECTS_2027, rookieCurve(vals, 100).values);
    const me = ids[4];
    const base = () => ({ QB: 3, K: 0, DEF: 0 });
    let picks: MockPick[] = simulate(slots, [], me, pool, base, 2, false, seeded(2));
    expect(picks).toHaveLength(4); // picks 1–4, then it's 1.05
    expect(picks.map((p) => p.id)).toEqual(['prospect:1', 'prospect:2', 'prospect:3', 'prospect:4']);
    picks = [...picks, { overall: 5, id: 'prospect:9', mine: true }];
    picks = simulate(slots, picks, me, pool, base, 2, false, seeded(2));
    expect(picks).toHaveLength(14);
    expect(undoMine(picks)).toHaveLength(4);
    const g = gradeOf([{ overall: 5, value: pool[8].value }], pool);
    expect(g.diff).toBe(pool[8].value - pool[4].value); expect(g.letter).toBe('F');
    expect(gradeOf([{ overall: 5, value: pool[0].value }], pool).letter).toBe('A');
    expect(gradeByRank([{ overall: 9, rank: 4 }, { overall: 19, rank: 19 }])).toMatchObject({ avg: 2.5, letter: 'B' });
  });

  it('cuts like the Keeper tracker (best 20 by long-term value, 5-QB limit, kickers and defenses not auto-kept) and offers every cut with the best free agents', () => {
    const big = Array.from({ length: 24 }, (_, i) => `p${i}`); // p0–p6 are quarterbacks
    const pv = new Map<string, PVal>(big.map((p, i) => [p, v(p, i < 7 ? 'QB' : 'WR', 9000 - i * 100)]));
    pv.set('k', v('k', 'K', 300)); pv.set('d', v('d', 'DEF', 0));
    pv.set('fa', v('fa', 'RB', 7100)); pv.set('zero', v('zero', 'RB', 0)); pv.set('rook', v('rook', 'WR', 6000, { rookie: true }));
    const plans = keeperPlans([{ roster_id: 1, players: [...big, 'k'], reserve: ['d'] }], pv);
    expect(plans.get(1)!.keep).toHaveLength(20);
    // the 6th and 7th quarterbacks don't fit the limit, the two lowest receivers miss the 20, and K/DEF aren't kept
    expect(plans.get(1)!.cut).toEqual(['p5', 'p6', 'p22', 'p23', 'k', 'd']);
    const pool = veteranPool({}, pv, plans, new Set([...big, 'k', 'd']), new Set(['rook']));
    // every cut rated above zero (not the defense), and free agents (not the zero, not a player already in the rookie pool)
    expect(pool.map((p) => p.id)).toEqual(['p5', 'p6', 'fa', 'p22', 'p23', 'k']);
    expect(pool.find((p) => p.id === 'p5')).toMatchObject({ cut: true, cutRid: 1 });
    expect(pool.find((p) => p.id === 'fa')).toMatchObject({ cut: false, cutRid: undefined });
    // free agents are capped at the most valuable ones
    expect(veteranPool({}, pv, new Map(), new Set(), new Set(), 2).map((p) => p.id)).toEqual(['p0', 'p1']);
  });
});

describe('mock draft screen', () => {
  beforeAll(() => { window.matchMedia = ((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener: () => {}, removeEventListener: () => {} })) as never; });
  afterEach(cleanup);
  const kyle = ids.find((id) => id === 'kyle-gaunder')!;
  const label = (id: string) => season.teams.find((t) => teamIdFor(t.people) === id)?.people.join(' & ') ?? id;

  it('runs a draft with the real class: the computer picks to you, you pick, undo, and finish with a grade', async () => {
    render(<MemoryRouter><MockDraft cur={league2} order={order} draftSeason="2027" myId={kyle} label={label} projected /></MemoryRouter>);
    expect(screen.getByText(/2027 class · December 2026 rankings, likely cuts and free agents/)).toBeTruthy();
    expect(screen.getByText(/Dynasty Nerds, RotoBaller, Dynasty League Football and Draft Sharks/)).toBeTruthy();
    expect(screen.getByText(/RosterAudit-based/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Follows the board' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start the mock' }));
    const slot = ids.indexOf(kyle) + 1;
    await screen.findByText(new RegExp(`You’re on the clock at 1\\.${String(slot).padStart(2, '0')}`));
    // the computer took the top of the board in order
    expect(screen.queryByRole('button', { name: 'Draft Jeremiah Smith' })).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: /^Draft / })[0]);
    await screen.findByText(new RegExp(`You’re on the clock at 2\\.`));
    expect(screen.getByText('Your picks so far')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Undo my last pick' }));
    await screen.findByText(new RegExp(`You’re on the clock at 1\\.${String(slot).padStart(2, '0')}`));
    expect(screen.queryByText('Your picks so far')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Pick for me' }));
    await screen.findByText(/You’re on the clock at 2\./);
    fireEvent.click(screen.getByRole('button', { name: 'Pick for me' }));
    await waitFor(() => expect(screen.getByLabelText(/^Grade [A-F]$/)).toBeTruthy());
    expect(screen.getByText(/than those slots would usually get here/)).toBeTruthy();
    expect(screen.getAllByText(/Estimates/).length).toBeGreaterThan(0);
    // every pick is listed once the draft is over: 20 rows, each with the player and who took him
    expect(screen.getByText('Every pick')).toBeTruthy();
    expect(document.querySelectorAll('.md-pk').length).toBe(20); expect(document.querySelectorAll('.md-pk.open').length).toBe(0);
  });

  it('always puts the likely cuts and current free agents in the pool with the prospects, and can show each group', async () => {
    render(<MemoryRouter><MockDraft cur={league2} order={order} draftSeason="2027" myId={kyle} label={label} projected={false} /></MemoryRouter>);
    expect(screen.queryByRole('button', { name: /Rookies only|Add free agents/ })).toBeNull();
    expect(screen.getByText(`${PROSPECTS_2027.length} prospects, 4 likely cuts and 2 free agents`)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Start the mock' }));
    await screen.findAllByText(/You’re on the clock/);
    const show = screen.getByLabelText('Show players') as HTMLSelectElement;
    fireEvent.change(show, { target: { value: 'cuts' } });
    expect(screen.getAllByText(new RegExp(`likely cut by ${teamPeopleLabel(deepTeam.people)}`))).toHaveLength(4);
    expect(screen.getByText('Depth Player 18')).toBeTruthy(); expect(screen.queryByText('Depth Player 17')).toBeNull(); // kept: inside the best 20
    fireEvent.change(show, { target: { value: 'free' } });
    expect(screen.getByText('Free Agent One')).toBeTruthy(); expect(screen.queryByText('Depth Player 18')).toBeNull();
    expect(screen.queryByTitle('Estimate')).toBeNull(); // veterans' values are ratings, not estimates
    fireEvent.change(show, { target: { value: 'rookies' } });
    const names = new Set(PROSPECTS_2027.map((p) => p.name));
    const rows = screen.getAllByRole('button', { name: /^Draft / }).map((b) => b.getAttribute('aria-label')!.slice(6));
    expect(rows.length).toBeGreaterThan(0); expect(rows.every((n) => names.has(n))).toBe(true);
    expect(screen.getAllByTitle('Estimate')).toHaveLength(rows.length); // every prospect's value is marked as an estimate
  });

  it('calls a team’s own cuts “your likely cut”', async () => {
    render(<MemoryRouter><MockDraft cur={league2} order={order} draftSeason="2027" myId={teamIdFor(deepTeam.people)} label={label} projected={false} /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Start the mock' }));
    await screen.findAllByText(/You’re on the clock|Your pick is next|picking/);
    fireEvent.change(screen.getByLabelText('Show players'), { target: { value: 'cuts' } });
    expect(screen.getAllByText(/your likely cut/).length).toBeGreaterThan(0);
  });

  it('leaves veterans out, and says why, when there are no values to price the prospects on the same scale', () => {
    // only a couple of players valued (no rookie class, no pick history): the prospects' numbers are only a ranking
    shownVals = new Map([['fa1', v('fa1', 'RB', 5000)]]);
    try {
      render(<MemoryRouter><MockDraft cur={league2} order={order} draftSeason="2027" myId={kyle} label={label} projected /></MemoryRouter>);
      expect(screen.getByText(/Likely cuts and free agents need player values, which didn’t load/)).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Start the mock' }));
      expect(screen.queryByText('Free Agent One')).toBeNull();
      expect(screen.queryByLabelText('Show players')).toBeNull();
    } finally { shownVals = vals; }
  });

  it('runs a veterans-only mock when the class isn’t listed yet', () => {
    render(<MemoryRouter><MockDraft cur={league2} order={order} draftSeason="2028" myId={kyle} label={label} projected /></MemoryRouter>);
    expect(screen.getByText('The 2028 class isn’t listed yet: likely cuts and free agents')).toBeTruthy();
    expect(screen.getByText('4 likely cuts and 2 free agents')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Start the mock' })).toBeTruthy();
  });
});
