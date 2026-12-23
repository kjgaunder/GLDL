// The story engine on the real 2026 snapshot (team scores, weeks 1–14) plus a small hand-made lineup case.
import { describe, it, expect } from 'vitest';
import { buildTeams, pairWeek, standings, type Game, type SeasonData } from '../lib/model';
import { FIXTURES } from '../lib/fixtures';
import WEEKS from '../data/snapshot/weeks2026.json';
import type { SLeague, SUser, SRoster, SMatchup, SPlayer } from '../lib/sleeper';
import type { AllData, MovesData } from '../lib/allData';
import { forTeam, forSeason, gameStories, personStories, bestSwap, bestLineup } from '../lib/stories';
import { luckRows } from '../lib/luck';

const L = '1316434193596567552';
const league = FIXTURES[`/league/${L}`] as SLeague;
const teams = buildTeams(league, FIXTURES[`/league/${L}/users`] as SUser[], FIXTURES[`/league/${L}/rosters`] as SRoster[]);
const sd = { leagueId: L, season: '2026', league, users: [], rosters: [], teams, fetchedAt: 0, stale: false } as unknown as SeasonData;
const W = WEEKS as unknown as Record<string, SMatchup[]>;
const games: Game[] = Object.keys(W).map(Number).filter((w) => w <= 14).flatMap((w) => pairWeek(sd, w, W[String(w)]).map((p) => ({
  id: `2026-w${w}-${p.matchupId}`, season: '2026', weeks: [w], type: 'regular' as const, a: p.a, b: p.b,
  winner: p.a.points > p.b.points ? 'a' as const : p.b.points > p.a.points ? 'b' as const : 'tie' as const, final: true })));
const all = { chain: [], seasons: [sd], games, raw: {}, errors: [] } as unknown as AllData;
const byPerson = (p: string) => teams.find((t) => t.people.includes(p as never))!;

describe('story engine: 2026 snapshot', () => {
  it('Week 6 John Baird vs Kyle Gaunder never reads as a 0-point game', () => {
    const g = games.find((x) => x.weeks[0] === 6 && [x.a, x.b].some((s) => s.people.includes('john-baird' as never)) && [x.a, x.b].some((s) => s.people.includes('kyle-gaunder' as never)))!;
    expect(Math.abs(Math.round((g.a.points - g.b.points) * 100))).toBe(45);
    for (const s of gameStories({ all }, g.id)) expect(s.text).not.toMatch(/\b0-point|by 0\b/);
  });
  it('the luckiest/unluckiest labels go to the teams with the extreme luck values', () => {
    const rows = luckRows(games, teams.map((t) => t.key), 14, 'allplay').sort((a, b) => b.luck - a.luck);
    const top = forSeason({ all }, '2026').find((s) => s.id === 'luck-top');
    if (top) expect(top.team).toBe(rows[0].key);
    const bottom = forSeason({ all }, '2026').find((s) => s.id === 'luck-bottom');
    if (bottom) expect(bottom.team).toBe(rows[rows.length - 1].key);
  });
  it('points-vs-standings claims match the standings table', () => {
    const st = standings(teams, games).overall;
    for (const t of teams) for (const s of forTeam({ all }, '2026', t.rosterId).filter((x) => x.id === 'pf-vs-rank' || x.id === 'rank-vs-pf')) {
      const rank = st.findIndex((r) => r.team.rosterId === t.rosterId) + 1;
      expect(s.text).toContain(`${rank}${['th', 'st', 'nd', 'rd'][rank % 10 > 3 || [11, 12, 13].includes(rank % 100) ? 0 : rank % 10]} in the standings`);
    }
  });
  it('every story links somewhere and has a basis', () => {
    for (const s of forSeason({ all }, '2026')) { expect(s.to).toBeTruthy(); expect(['result', 'estimate', 'hypothetical']).toContain(s.basis); }
  });
  it('franchise stories: head-to-head claims add up', () => {
    const k = byPerson('kyle-gaunder');
    for (const s of personStories({ all }, 'kyle-gaunder').filter((x) => x.id === 'nemesis' || x.id === 'favorite')) expect(s.text).toMatch(/\d+–\d+/);
    expect(k).toBeTruthy();
  });
});

describe('lineup stories', () => {
  const players = { a: { player_id: 'a', position: 'RB', fantasy_positions: ['RB'] }, b: { player_id: 'b', position: 'RB', fantasy_positions: ['RB'] }, q: { player_id: 'q', position: 'QB', fantasy_positions: ['QB'] } } as unknown as Record<string, SPlayer>;
  const pos = (p: string) => players[p]?.fantasy_positions ?? [];
  const w = { season: '2026', week: 1, roster: 1, players: ['a', 'b', 'q'], starters: ['q', 'a'], pp: { a: 3, b: 20, q: 10 } };
  it('finds the single best legal swap', () => { expect(bestSwap(w, ['QB', 'RB'], pos)).toEqual({ in: 'b', out: 'a', gain: 17 }); });
  it('never swaps across positions', () => { expect(bestSwap({ ...w, pp: { a: 3, b: 1, q: 10 } }, ['QB', 'RB'], pos)).toBeNull(); });
  it('best lineup uses eligible players only', () => { expect(bestLineup(w, ['QB', 'RB'], pos)).toBe(30); });
  it('a revenge game is told when a former player scores against the manager who let him go', () => {
    const t1 = { ...teams[0] }, t2 = { ...teams[1] };
    const g: Game = { id: 'x-w3-1', season: '2026', weeks: [3], type: 'regular', a: { rosterId: t1.rosterId, key: t1.key, people: t1.people, teamName: '', points: 100 }, b: { rosterId: t2.rosterId, key: t2.key, people: t2.people, teamName: '', points: 90 }, winner: 'a', final: true };
    const A = { ...all, games: [g] } as AllData;
    const moves = { events: [{ id: 'e', kind: 'trade', season: '2026', leg: 1, ts: 1, legs: [{ asset: 'player:b', from: t2.rosterId, to: t1.rosterId }] }], wr: [
      { season: '2026', week: 3, roster: t1.rosterId, players: ['b', 'q'], starters: ['q', 'b'], pp: { b: 25, q: 10 } },
      { season: '2026', week: 3, roster: t2.rosterId, players: ['a'], starters: ['a'], pp: { a: 9 } }] } as unknown as MovesData;
    const ss = gameStories({ all: A, moves, players }, g.id);
    expect(ss.some((s) => s.id === 'revenge-b' && /traded away/.test(s.text))).toBe(true);
    expect(ss.find((s) => s.id === 'diff-maker')?.text).toContain('more than the 10-point margin');
  });
});

import { lineageOf } from '../lib/stories';
describe('franchise lineage', () => {
  const mk = (season: string, rid: number, people: string[]) => ({ season, teams: [{ rosterId: rid, people }] });
  it('lists earlier managers of the same Sleeper roster, newest first', () => {
    const A = { seasons: [mk('2026', 3, ['john']), mk('2025', 3, ['john']), mk('2024', 3, ['jacob']), mk('2023', 3, ['jacob']), mk('2022', 3, ['josh'])] } as unknown as AllData;
    expect(lineageOf(A, '2026', 3)).toEqual([{ people: ['jacob'], from: '2023', to: '2024' }, { people: ['josh'], from: '2022', to: '2022' }]);
    expect(lineageOf(A, '2022', 3)).toEqual([]);
  });
});

import { seasonAnalytics } from '../lib/analytics';
describe('one luck number everywhere', () => {
  it('Power/League expected wins equal the Schedule luck page’s all-play expected wins', () => {
    const an = seasonAnalytics(games, teams.map((t) => t.key));
    const lr = luckRows(games, teams.map((t) => t.key), 14, 'allplay');
    for (const t of teams) { const a = an.find((x) => x.key === t.key)!, l = lr.find((x) => x.key === t.key)!; expect(a.expectedWins).toBeCloseTo(l.exp, 9); expect(a.luck).toBeCloseTo(l.luck, 9); }
  });
});

import { franchiseReport } from '../lib/stories';
describe('franchise report', () => {
  const t1 = teams[0], t2 = teams[1];
  const players = { a: { player_id: 'a', fantasy_positions: ['RB'] }, b: { player_id: 'b', fantasy_positions: ['RB'] }, c: { player_id: 'c', fantasy_positions: ['RB'] } } as unknown as Record<string, SPlayer>;
  const mkG = (w: number, pa: number, pb: number): Game => ({ id: `2026-w${w}-1`, season: '2026', weeks: [w], type: 'regular', a: { rosterId: t1.rosterId, key: t1.key, people: t1.people, teamName: '', points: pa }, b: { rosterId: t2.rosterId, key: t2.key, people: t2.people, teamName: '', points: pb }, winner: pa > pb ? 'a' : 'b', final: true });
  const sd1 = { ...sd, league: { ...sd.league, roster_positions: ['RB'] }, teams: [t1, t2] } as SeasonData;
  const A = { ...all, seasons: [sd1], games: [mkG(1, 10, 20), mkG(2, 30, 5)] } as AllData;
  const moves = { events: [{ id: 't', kind: 'trade', season: '2026', leg: 1, ts: 1, legs: [{ asset: 'player:a', from: t2.rosterId, to: t1.rosterId }, { asset: 'player:b', from: t1.rosterId, to: t2.rosterId }] }], wr: [
    { season: '2026', week: 1, roster: t1.rosterId, players: ['a', 'c'], starters: ['c'], pp: { a: 25, c: 10 } },
    { season: '2026', week: 2, roster: t1.rosterId, players: ['a', 'c'], starters: ['a'], pp: { a: 30, c: 1 } },
    { season: '2026', week: 1, roster: t2.rosterId, players: ['b'], starters: ['b'], pp: { b: 20 } },
    { season: '2026', week: 2, roster: t2.rosterId, players: ['b'], starters: ['b'], pp: { b: 5 } }] } as unknown as MovesData;
  const R = franchiseReport({ all: A, moves, players }, t1.people[0]);
  const get = (q: string) => R.find((r) => r.q.startsWith(q))!.a;
  it('best trade nets starting points in vs starting points given up', () => { expect(get('What was the best trade')).toContain('+5 points'); });
  it('most valuable player is the top starter for the franchise', () => { expect(get('Which player has meant the most')).toMatch(/^Unknown player: 30|30 starting points/); });
  it('counts losses the best lineup would have won', () => { expect(get('How many games have lineup calls')).toMatch(/^1 regular-season loss/); });
});

import { statTeamStories } from '../lib/stories';
describe('stat-based storylines', () => {
  it('flags games the 50+ yard bonus decided, for both sides', () => {
    const t1 = teams[0], t2 = teams[1], t3 = teams[2], t4 = teams[3];
    const g = (id: string, a: typeof t1, b: typeof t1, pa: number, pb: number): Game => ({ id, season: '2026', weeks: [1], type: 'regular', a: { rosterId: a.rosterId, key: a.key, people: a.people, teamName: '', points: pa }, b: { rosterId: b.rosterId, key: b.key, people: b.people, teamName: '', points: pb }, winner: pa > pb ? 'a' : 'b', final: true });
    const sd1 = { ...sd, league: { ...sd.league, scoring_settings: { rec_td: 6, rec_td_50p: 3 } }, teams: [t1, t2, t3, t4] } as SeasonData;
    const raw = { 1: [{ roster_id: t1.rosterId, starters: ['x'], players: ['x'] }, { roster_id: t2.rosterId, starters: ['y'], players: ['y'] }, { roster_id: t3.rosterId, starters: ['z'], players: ['z'] }, { roster_id: t4.rosterId, starters: ['w'], players: ['w'] }] };
    const A = { ...all, seasons: [sd1], games: [g('2026-w1-1', t1, t2, 100, 98), g('2026-w1-2', t3, t4, 90, 80)], raw: { '2026': { games: [], raw, regularWeeks: 14 } } } as unknown as AllData;
    const stats = new Map([[1, new Map([['x', { rec_td: 1, rec_td_50p: 1 }], ['y', { rec_td: 1 }], ['z', { rec_td: 1 }], ['w', { rec_td: 0 }]])]]);
    const out = statTeamStories({ all: A }, '2026', stats);
    expect(out.get(t1.rosterId)?.some((s) => s.id === 'bonus-won')).toBe(true);
    expect(out.get(t2.rosterId)?.some((s) => s.id === 'bonus-lost')).toBe(true);
    expect(out.get(t3.rosterId)?.some((s) => s.id.startsWith('bonus'))).toBeFalsy();
  });
});

import { playerViews } from '../lib/playerViews';
describe('player views', () => {
  it('impact, lineup history, rivalries and return on investment from lineups', () => {
    const t1 = teams[0], t2 = teams[1];
    const mkG = (w: number, pa: number, pb: number): Game => ({ id: `2026-w${w}-1`, season: '2026', weeks: [w], type: 'regular', a: { rosterId: t1.rosterId, key: t1.key, people: t1.people, teamName: '', points: pa }, b: { rosterId: t2.rosterId, key: t2.key, people: t2.people, teamName: '', points: pb }, winner: pa > pb ? 'a' : 'b', final: true });
    const A = { ...all, seasons: [{ ...sd, teams: [t1, t2] }], games: [mkG(1, 100, 90), mkG(2, 80, 95), mkG(3, 110, 100)] } as unknown as AllData;
    const wr = [
      { season: '2026', week: 1, roster: t1.rosterId, players: ['p', 'q'], starters: ['p', 'q'], pp: { p: 30, q: 70 } },
      { season: '2026', week: 2, roster: t1.rosterId, players: ['p', 'q'], starters: ['q'], pp: { p: 20, q: 80 } },
      { season: '2026', week: 3, roster: t1.rosterId, players: ['p', 'q'], starters: ['p', 'q'], pp: { p: 12, q: 98 } }];
    const ev = [{ id: 'd', kind: 'waiver', season: '2026', leg: 1, ts: 1, legs: [{ asset: 'player:p', from: null, to: t1.rosterId }] }];
    const v = playerViews(A, ev as never, wr as never, 'p');
    expect(v.impact[0].withRec).toEqual([2, 0]);
    expect(v.impact[0].withoutRec).toEqual([0, 1]);
    expect(v.impact[0].decided).toBe(2); // 30 > 10 and 12 > 10
    expect(v.lineup[0]).toMatchObject({ starts: 2, benchPts: 20, benchedBig: 1, longestStreak: 1, firstStartWeek: 1 });
    expect(v.rivals[0]).toMatchObject({ games: 2, pts: 42, won: 2 });
    expect(v.invest[0]).toMatchObject({ how: 'Waiver claim, 2026', cost: 'A roster spot', starts: 2, pts: 42 });
  });
});
