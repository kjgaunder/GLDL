// @vitest-environment jsdom
// "Your team" on Home: what needs doing comes first, then the facts in their order (isolated test data).
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { FIXTURES } from '../lib/fixtures';
import { buildTeams, pairWeek, type SeasonData, type Game } from '../lib/model';
import type { SLeague, SUser, SRoster, SMatchup } from '../lib/sleeper';
import WEEKS from '../data/snapshot/weeks2026.json';

const L = '1316434193596567552';
const league = FIXTURES[`/league/${L}`] as SLeague;
const users = FIXTURES[`/league/${L}/users`] as SUser[], rosters = FIXTURES[`/league/${L}/rosters`] as SRoster[];
const season: SeasonData = { leagueId: L, season: '2026', league, users, rosters, teams: buildTeams(league, users, rosters), fetchedAt: 0, stale: false };
const W = WEEKS as unknown as Record<string, SMatchup[]>;
const games: Game[] = Array.from({ length: 14 }, (_, i) => i + 1).flatMap((w) => pairWeek(season, w, W[String(w)]).map((p) => ({ id: `2026-w${w}-${p.matchupId}`, season: '2026', weeks: [w], type: 'regular' as const, a: p.a, b: p.b, final: true, state: 'final' as const,
  winner: p.a.points > p.b.points ? 'a' as const : p.b.points > p.a.points ? 'b' as const : 'tie' as const })));
const alex = season.teams.find((t) => t.people.includes('alex-warman' as never))!;
const other = season.teams.find((t) => t.rosterId !== alex.rosterId)!;
const slots = (league.roster_positions ?? []).filter((s) => !['BN', 'IR', 'TAXI'].includes(s));
// Week 15 before kickoff: slot 1 holds a player ruled out, slot 2 is empty, slot 3 is on bye; the rest are fine
const starters = slots.map((_, i) => (i === 1 ? '0' : `t${i}`));
const raw15: SMatchup[] = [{ roster_id: alex.rosterId, matchup_id: 1, starters, players: starters, points: 0 } as SMatchup, { roster_id: other.rosterId, matchup_id: 1, starters: [], players: [], points: 0 } as SMatchup];
const players = Object.fromEntries(starters.filter((p) => p !== '0').map((p, i) => [p, { player_id: p, full_name: `Starter ${p}`, team: p === 't2' ? 'PIT' : 'MIN', injury_status: p === 't0' ? 'Out' : undefined }]));
const ok = <T,>(data: T) => ({ data, loading: false, refresh: () => {}, updatedAt: Date.now() });

vi.mock('../lib/fixtures', async () => ({ ...(await vi.importActual<typeof import('../lib/fixtures')>('../lib/fixtures')), isFixtureMode: () => false }));
vi.mock('../lib/auth', () => ({ useAuth: () => ({ member: null, ready: true, session: null }) }));
vi.mock('../lib/usePunishment', () => ({ usePunishmentStatuses: () => ({}) }));
vi.mock('../lib/weather', async () => ({ ...(await vi.importActual<typeof import('../lib/weather')>('../lib/weather')),
  kickoffs: async () => [{ home: 'MIN', away: 'GB', when: new Date(Date.now() + 2 * 86400e3).toISOString(), source: 'espn' }] }));
vi.mock('../lib/sleeper', async () => { const a = await vi.importActual<typeof import('../lib/sleeper')>('../lib/sleeper'); return { ...a, sleeper: { ...a.sleeper, schedule: async () => ({ data: [] }) } }; });
vi.mock('../pages/exploreData', async () => ({ ...(await vi.importActual<typeof import('../pages/exploreData')>('../pages/exploreData')),
  useAll: () => ({ data: undefined, loading: true }), useMoves: () => ({ data: undefined, loading: true }), usePlayers: () => ok(players) }));

vi.mock('../lib/news', () => ({ useNews: () => ({ items: [], states: [], loading: false }) }));
vi.mock('../components/YourTrade', () => ({ default: () => null }));

import { ForYou } from '../components/ForYou';

afterEach(cleanup);
describe('Your team', () => {
  it('leads with the lineup check, then the result since the last visit', async () => {
    localStorage.setItem('gldl.lastVisit', JSON.stringify({ t: 0, week: 13, season: '2026' }));
    render(<MemoryRouter><ForYou cur={season} sg={{ games, raw: { ...Object.fromEntries(Object.entries(W)), 15: raw15 }, regularWeeks: 14 }} week={15} me="alex-warman" /></MemoryRouter>);
    const check = await screen.findByText('Lineup check');
    const item = check.closest('a')!;
    expect(item.textContent).toMatch(/spot is empty/);
    expect(item.textContent).toMatch(/Starter t0 is out/);
    expect(item.textContent).toMatch(/Starter t2 is on bye/);
    const result = screen.getByText('Week 14').parentElement!;
    expect(result.textContent).toMatch(/You (beat|lost to|tied) .+, \d+–\d+\. You’re \d+(st|nd|rd|th)/);
    // what needs doing is above the facts, and the hurt starter is among your players
    expect(document.querySelector('.yt')!.children[1].textContent).toContain('Lineup check');
    expect(screen.getByText('Your players').parentElement!.textContent).toContain('Starter t0out'); // 4.1: each player is a magnet, his name over his status
  });
});
