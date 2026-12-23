// Dec 2026 refinement: trophies and badges from real results, and GLDL trivia.
import { describe, it, expect } from 'vitest';
import { buildTeams, pairWeek, teamPeopleLabel, type Game, type SeasonData } from '../lib/model';
import { FIXTURES } from '../lib/fixtures';
import WEEKS from '../data/snapshot/weeks2026.json';
import { HISTORY } from '../data/history';
import { seasonRows } from '../lib/history';
import { managerBadges, playerBadges, playerFeats, teamSeasonBadges } from '../lib/badges';
import { dailySeed, makeQuiz } from '../lib/trivia';
import type { WeekRoster } from '../lib/moves';
import type { SLeague, SUser, SRoster, SMatchup } from '../lib/sleeper';

const L = '1316434193596567552';
const league = FIXTURES[`/league/${L}`] as SLeague;
const rosters = FIXTURES[`/league/${L}/rosters`] as SRoster[];
const teams = buildTeams(league, FIXTURES[`/league/${L}/users`] as SUser[], rosters);
const sd = { leagueId: L, season: '2026', league, users: [], rosters, teams, fetchedAt: 0, stale: false } as unknown as SeasonData;
const W = WEEKS as unknown as Record<string, SMatchup[]>;
const games: Game[] = Object.keys(W).map(Number).filter((w) => w <= 14).flatMap((w) => pairWeek(sd, w, W[String(w)]).map((p) => ({
  id: `2026-w${w}-${p.matchupId}`, season: '2026', weeks: [w], type: 'regular' as const, a: p.a, b: p.b,
  winner: p.a.points > p.b.points ? 'a' as const : p.b.points > p.a.points ? 'b' as const : 'tie' as const, final: true, state: 'final' as const })));
const rows = seasonRows({ season: '2026', teams });
const kyle = teams.find((t) => t.people.includes('kyle-gaunder'))!;

describe('trophies and badges', () => {
  it('a team season gets its real points crown, top-score weeks and the records it set', () => {
    const b = teamSeasonBadges(sd, kyle.rosterId, rows, games, [], true);
    const ids = b.map((x) => x.id);
    expect(ids).toContain('pts');
    expect(b.find((x) => x.id === 'tops')!.label).toMatch(/^Top score ×\d+$/);
    expect(ids).toContain('rec-high'); // 248 in Week 2 is the best week in the data
    expect(b.find((x) => x.id === 'rec-high')!.detail).toContain('2026 Wk 2');
    expect(ids).not.toContain('seed'); // the regular season is over in the snapshot, but No. 1 overall goes to the tiebreak leader only
  });
  it('a team that did none of it gets an empty shelf rather than invented badges', () => {
    const last = [...teams].sort((a, b) => a.pf - b.pf)[0];
    const b = teamSeasonBadges(sd, last.rosterId, rows, games, [], true);
    expect(b.every((x) => x.id !== 'pts' && !x.id.startsWith('rec-'))).toBe(true);
  });
  it('a manager’s shelf counts titles from the league history', () => {
    const champ = HISTORY.find((h) => h.champions.length)!;
    const p = champ.champions[0].people[0];
    const b = managerBadges(p, rows, games);
    const c = b.find((x) => x.id === 'champ')!;
    expect(c.detail).toContain(champ.season);
  });
  it('player rings, Players of the Week and the record week come from real lineups, never unplayed weeks', () => {
    const final: Game = { id: 'c', season: '2025', weeks: [17], type: 'playoff', label: 'Championship', a: { ...games[0].a, rosterId: 1 }, b: { ...games[0].b, rosterId: 2 }, winner: 'a', final: true };
    const wr: WeekRoster[] = [
      { season: '2025', week: 17, roster: 1, players: ['qb', 'rb'], starters: ['qb', 'rb'], pp: { qb: 30, rb: 12 } },
      { season: '2025', week: 17, roster: 2, players: ['wr'], starters: ['wr'], pp: { wr: 41 } },
      { season: '2026', week: 16, roster: 1, players: ['qb'], starters: ['qb'], pp: { qb: 0 } }, // not played yet
    ];
    const f = playerFeats(wr, [final]);
    expect(f.rings.get('qb')?.map((r) => r.season)).toEqual(['2025']);
    expect(f.rings.has('wr')).toBe(false);
    expect(f.mvps.get('wr')?.length).toBe(1);
    expect(f.mvps.has('qb')).toBe(false);
    expect(f.best).toMatchObject({ pid: 'wr', pts: 41 });
    const b = playerBadges('wr', f, () => 'Team');
    expect(b.map((x) => x.id)).toEqual(['rec', 'mvp']);
  });
});

describe('GLDL trivia', () => {
  const input = { rows, games, name: teamPeopleLabel };
  it('the same seed gives the same questions (today’s quiz is the same for everyone)', () => {
    const a = makeQuiz(input, 20261222), b = makeQuiz(input, 20261222);
    expect(a.map((q) => q.id)).toEqual(b.map((q) => q.id));
    expect(a.length).toBeGreaterThanOrEqual(4);
  });
  it('every question has one right answer among distinct options and says why', () => {
    for (const seed of [1, 2, 3, 20261222]) for (const q of makeQuiz(input, seed)) {
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThan(q.options.length);
      expect(new Set(q.options).size).toBe(q.options.length);
      expect(q.why.length).toBeGreaterThan(5);
    }
  });
  it('the daily seed follows the date in Detroit', () => {
    expect(dailySeed(new Date('2026-12-23T03:30:00Z')).day).toBe('2026-12-22'); // 10:30 pm on the 22nd in Detroit
  });
});

describe('this season in the history tables (Dec 2026)', () => {
  it('shows a real place once games are played, and none before', () => {
    const y = seasonRows({ season: '2026', teams, games }).find((h) => h.season === '2026')!;
    expect(y.standings.map((r) => r.rank).sort((a, b) => a! - b!)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(y.standings.find((r) => r.rank === 1)!.wins).toBe(Math.max(...teams.map((t) => t.wins)));
    const fresh = teams.map((t) => ({ ...t, wins: 0, losses: 0, ties: 0, pf: 0 }));
    expect(seasonRows({ season: '2026', teams: fresh, games: [] }).find((h) => h.season === '2026')!.standings.every((r) => r.rank === null)).toBe(true);
  });
});
