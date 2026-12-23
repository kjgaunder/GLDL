import { describe, expect, it } from 'vitest';
import { gameHref, gameWhen, isSeries, weekly } from '../lib/games';
import { entering, ifFlipped, restOfWay } from '../lib/moment';
import { recordsFrom, standings, standingsAt, type Game, type SeasonData, type Team } from '../lib/model';
import { judge, projectedLineup } from '../lib/decide';
import { optimalLineup } from '../lib/analytics';
import { tdsToFlip } from '../pages/MatchupTabs';

const team = (n: number, x: Partial<Team> = {}): Team => ({ key: `2023:${n}`, season: '2023', rosterId: n, people: [`p${n}`] as never, teamName: `T${n}`, wins: 0, losses: 0, ties: 0, pf: 0, pa: 0, division: null, ...x }) as Team;
const side = (n: number, pts: number) => ({ rosterId: n, key: `2023:${n}`, people: [`p${n}`] as never, teamName: `T${n}`, points: pts });
const game = (w: number, a: number, ap: number, b: number, bp: number, x: Partial<Game> = {}): Game => ({ id: `2023-w${w}-${a}`, season: '2023', weeks: [w], type: 'regular', label: undefined, a: side(a, ap), b: side(b, bp), winner: ap > bp ? 'a' : ap < bp ? 'b' : 'tie', final: true, legs: [{ week: w, mid: a, a: ap, b: bp }], ...x }) as unknown as Game;
// four teams, three weeks: 1 beats everyone, 2 and 3 split
const G = [game(1, 1, 120, 2, 100), game(1, 3, 110, 4, 90), game(2, 1, 130, 3, 105), game(2, 2, 108, 4, 80), game(3, 1, 99, 4, 88), game(3, 2, 101, 3, 100.5)];
const final = recordsFrom([1, 2, 3, 4].map((n) => team(n)), G);
const sd = { season: '2023', leagueId: 'x', teams: final, league: { settings: { playoff_teams: 2, playoff_week_start: 4 }, roster_positions: [] } } as unknown as SeasonData;

describe('two-week playoff games', () => {
  const po = { ...game(16, 1, 299.22, 2, 305.68), id: '2023-p1', type: 'playoff', label: 'Championship', weeks: [16, 17], legs: [{ week: 16, mid: 1, a: 190.74, b: 130.34 }, { week: 17, mid: 1, a: 108.48, b: 175.34 }] } as unknown as Game;
  it('opens both weeks together, and each week as a single score with no winner of its own', () => {
    expect(isSeries(po)).toBe(true); expect(gameHref(po)).toBe('/matchup/2023/16/1?view=both');
    const w = weekly([po, G[0]]); expect(w.map((x) => [x.weeks[0], x.a.points, x.b.points, x.winner])).toEqual([[16, 190.74, 130.34, null], [17, 108.48, 175.34, null], [1, 120, 100, 'a']]);
    expect(w[0].leg).toMatchObject({ n: 1, of: 2 }); expect(gameWhen(w[1])).toBe('Championship, week 2 of 2'); expect(gameHref(w[1])).toBe('/matchup/2023/17/1');
  });
});

describe('standings at a week', () => {
  it('uses only the games played by then, never the final records', () => {
    const wk1 = G.filter((g) => g.weeks[0] === 1);
    expect(standingsAt(final, wk1).overall.map((r) => [r.team.rosterId, r.team.wins, r.team.losses])).toEqual([[1, 1, 0], [3, 1, 0], [2, 0, 1], [4, 0, 1]]);
    expect(standings(final, wk1).overall.map((r) => r.team.wins)).toEqual([1, 1, 0, 0]); // the season's own function agrees when it is given part of a season
    expect(standings(final, G).overall.map((r) => [r.team.rosterId, r.team.wins])).toEqual([[1, 3], [2, 2], [3, 1], [4, 0]]);
  });
  it('knows where a team stood going into a week', () => {
    expect(entering(sd, G, 1, 1)).toBeNull();
    expect(entering(sd, G, 3, 3)).toMatchObject({ rank: 2, w: 1, l: 1, run: { r: 'L', n: 1 }, form: ['W', 'L'] });
    expect(entering(sd, G, 1, 3)).toMatchObject({ rank: 1, w: 2, l: 0, run: { r: 'W', n: 2 }, ppg: 125, ppgRank: 1 });
    expect(restOfWay(sd, G, 2, 1)).toEqual({ w: 2, l: 0, t: 0 });
  });
  it('replays the season with one result swapped', () => {
    const f = ifFlipped(sd, G, G[5])!; // 2 beat 3 by half a point; without it 3 takes the last playoff spot
    expect(f.loser).toMatchObject({ rid: 3, was: { in: false, w: 1 }, would: { in: true, seed: 2, w: 2 } });
    expect(f.winner).toMatchObject({ rid: 2, was: { in: true, seed: 2 }, would: { in: false, w: 1 } });
    expect(f.others).toEqual([]);
    expect(ifFlipped({ ...sd }, [...G, game(4, 1, 1, 2, 0, { final: false })], G[5])).toBeNull(); // the season isn't over yet
  });
});

describe('hindsight, questionable, mistake', () => {
  it('judges only on what was known before kickoff', () => {
    expect(judge({ startProj: 17.2, benchProj: 9.1, startSt: 'p' }).call).toBe('hindsight');
    expect(judge({ startProj: 10, benchProj: 12.4, startSt: 'p' }).call).toBe('questionable');
    expect(judge({ startProj: 6, benchProj: 14, startSt: 'p' }).call).toBe('mistake');
    expect(judge({ startProj: null, benchProj: 9, startSt: 'b' })).toEqual({ call: 'mistake', why: 'The starter was on bye.' });
    expect(judge({ startProj: 14, benchProj: 9, startSt: 'o' }).call).toBe('hindsight'); // a late scratch the projections hadn't caught
    expect(judge({ startProj: 8, benchProj: null }).call).toBe('hindsight');
    expect(judge({ startProj: 7, benchProj: 8.4, pos: 'DEF' }).call).toBe('hindsight'); // defenses are too close to call by a point
  });
  it('finds what the best projected lineup would really have scored, without punishing coin flips', () => {
    const P: Record<string, [string, number, number]> = { a: ['RB', 15, 3], b: ['RB', 15.5, 30], c: ['WR', 12, 9], d: ['WR', 20, 11] };
    const r = projectedLineup({ players: Object.keys(P), starters: ['a', 'c'], slots: ['RB', 'WR'], positions: (p) => [P[p][0]], proj: (p) => P[p][1], pts: (p) => P[p][2] });
    expect(r).toEqual({ ids: ['a', 'd'], projected: 35, actual: 14 });
  });
});

describe('best lineup', () => {
  it('is exact when flex spots overlap (2023)', () => {
    // a greedy fill gives the WR/RB spot the best receiver and leaves the WR/TE spot with nobody good
    const p = [{ id: 'w1', positions: ['WR'], points: 20 }, { id: 'r1', positions: ['RB'], points: 18 }, { id: 't1', positions: ['TE'], points: 3 }];
    expect(optimalLineup(p, ['WRRB_FLEX', 'REC_FLEX']).total).toBe(38);
  });
  it('counts the touchdowns a loser was short', () => { expect(tdsToFlip(0.45, 6)).toBe(1); expect(tdsToFlip(6, 6)).toBe(2); expect(tdsToFlip(17.9, 6)).toBe(3); expect(tdsToFlip(11, 11)).toBe(2); });
});
