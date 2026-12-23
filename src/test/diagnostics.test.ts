// Data checks for officials: each check finds the disagreement it's for, and the real 2026 snapshot passes.
import { describe, it, expect } from 'vitest';
import { buildTeams, pairWeek, type Game, type SeasonData } from '../lib/model';
import { FIXTURES } from '../lib/fixtures';
import WEEKS from '../data/snapshot/weeks2026.json';
import { checkAwardField, checkOwnership, checkPoints, checkRecords, checkTradeWeeks, checkUnplayed, runChecks } from '../lib/diagnostics';
import type { AllData, MovesData } from '../lib/allData';
import type { MoveEvent, WeekRoster } from '../lib/moves';
import type { SLeague, SUser, SRoster, SMatchup } from '../lib/sleeper';

const L = '1316434193596567552';
const league = FIXTURES[`/league/${L}`] as SLeague;
const rosters = FIXTURES[`/league/${L}/rosters`] as SRoster[];
const teams = buildTeams(league, FIXTURES[`/league/${L}/users`] as SUser[], rosters);
const sd = { leagueId: L, season: '2026', league, users: [], rosters, teams, fetchedAt: 0, stale: false } as unknown as SeasonData;
const W = WEEKS as unknown as Record<string, SMatchup[]>;
const raw: Record<number, SMatchup[]> = Object.fromEntries(Object.keys(W).map(Number).filter((w) => w <= 14).map((w) => [w, W[String(w)]]));
const games: Game[] = Object.keys(raw).map(Number).flatMap((w) => pairWeek(sd, w, raw[w]).map((p) => ({
  id: `2026-w${w}-${p.matchupId}`, season: '2026', weeks: [w], type: 'regular' as const, a: p.a, b: p.b,
  winner: p.a.points > p.b.points ? 'a' as const : p.b.points > p.a.points ? 'b' as const : 'tie' as const, final: true, state: 'final' as const })));
const zeros = (w: number): SMatchup[] => teams.map((t) => ({ roster_id: t.rosterId, matchup_id: null, points: 0, custom_points: null }));
const all = { chain: [], seasons: [sd], games, raw: { '2026': { games, raw, regularWeeks: 14 } }, sched: { '2026': { ...raw, 16: zeros(16) } }, errors: [] } as unknown as AllData;

describe('data checks', () => {
  it('the real 2026 snapshot passes the records, points, unplayed-week and award checks', () => {
    for (const c of [checkRecords(all), checkPoints(all), checkUnplayed(all), checkAwardField(all)]) expect([c.key, c.status, c.rows]).toEqual([c.key, 'ok', []]);
    expect(runChecks(all)).toHaveLength(8);
  });
  it('flags a record that doesn’t match the games', () => {
    const t0 = { ...teams[0], wins: teams[0].wins + 1, losses: teams[0].losses - 1 };
    const c = checkRecords({ ...all, seasons: [{ ...sd, teams: [t0, ...teams.slice(1)] }] } as AllData);
    expect(c.status).toBe('warn');
    expect(c.rows[0].detail).toContain(`Sleeper says ${t0.wins}–${t0.losses}`);
  });
  it('flags points for that don’t add up to the cent', () => {
    const t0 = { ...teams[0], pf: teams[0].pf + 0.05 };
    expect(checkPoints({ ...all, seasons: [{ ...sd, teams: [t0, ...teams.slice(1)] }] } as AllData).rows).toHaveLength(1);
  });
  it('flags a game marked final in a week that hasn’t kicked off', () => {
    const g16 = { ...games[0], id: 'x', weeks: [16], final: true };
    const c = checkUnplayed({ ...all, games: [...games, g16] } as AllData);
    expect(c.status).toBe('fail');
    expect(c.rows[0].label).toBe('2026 Wk 16');
  });
  it('lists trades accepted after the week they were offered', () => {
    const e = { id: 'T', kind: 'trade', season: '2026', leg: 5, sourceLeg: 1, ts: Date.UTC(2026, 9, 9), legs: [] } as unknown as MoveEvent;
    const c = checkTradeWeeks(all, { events: [e], wr: [] } as unknown as MovesData);
    expect(c.status).toBe('info');
    expect(c.rows[0].detail).toBe('Offered in Week 1, accepted in Week 5. The site counts it from Week 5.');
  });
  it('flags one player on two rosters in the same week', () => {
    const wr: WeekRoster[] = [{ season: '2026', week: 3, roster: 1, players: ['p1'], starters: [], pp: {} }, { season: '2026', week: 3, roster: 2, players: ['p1'], starters: [], pp: {} }];
    const c = checkOwnership(all, { events: [], wr } as unknown as MovesData);
    expect(c.status).toBe('fail');
    expect(c.rows).toHaveLength(1);
  });
  it('flags a played week with a team missing from the lineups', () => {
    const r2 = { ...raw, 14: W['14'].filter((m) => m.roster_id !== 7) };
    const c = checkAwardField({ ...all, raw: { '2026': { games, raw: r2, regularWeeks: 14 } } } as unknown as AllData);
    expect(c.status).toBe('warn');
    expect(c.rows[0].label).toBe('2026 Wk 14');
  });
});
