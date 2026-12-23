// The super refinement (Dec 23, 2026): the rest of the schedule counts toward playoff chances, every page shares one set
// of chances, and the lines in Home's Your team box say only what's true.
import { describe, expect, it, vi } from 'vitest';
import { FIXTURES } from '../lib/fixtures';
import { buildTeams, pairWeek, loadGames, type Game, type SeasonData } from '../lib/model';
import { sleeper, type SLeague, type SMatchup, type SRoster, type SUser } from '../lib/sleeper';
import { chance, lastWeekDone, oddsAfter, oddsView, proofsAfter, swings } from '../lib/playoffOdds';
import { milestones } from '../lib/milestones';
import { nextRival, upNext } from '../lib/upNext';
import type { ManagerLine } from '../lib/history';
import WEEKS from '../data/snapshot/weeks2026.json';

const L = '1316434193596567552', W = WEEKS as unknown as Record<string, SMatchup[]>;
const league = { ...(FIXTURES[`/league/${L}`] as SLeague), status: 'in_season' as never };
const users = FIXTURES[`/league/${L}/users`] as SUser[], rosters = FIXTURES[`/league/${L}/rosters`] as SRoster[];
const sd: SeasonData = { leagueId: L, season: '2026', league, users, rosters, teams: buildTeams(league, users, rosters), fetchedAt: 0, stale: false };
const upTo = (done: number): Game[] => Array.from({ length: 14 }, (_, i) => i + 1).flatMap((w) => pairWeek(sd, w, W[String(w)]).map((p) => ({ id: `w${w}-${p.matchupId}`, season: '2026', weeks: [w], type: 'regular' as const, a: p.a, b: p.b, final: w <= done, state: w <= done ? 'final' as const : 'scheduled' as const, winner: w > done ? null : p.a.points > p.b.points ? 'a' as const : 'b' as const })));

describe('the rest of the schedule', () => {
  it('loads the weeks still to come during the season, without scores', async () => {
    const spy = vi.spyOn(sleeper, 'matchups').mockImplementation(async (_id: string, w: number) => ({ data: W[String(w)] ?? [] }) as never);
    const r = await loadGames(sd, 8, false); spy.mockRestore();
    expect(r.games.filter((g) => g.type === 'regular')).toHaveLength(70);
    const later = r.games.filter((g) => g.weeks[0] > 8);
    expect(later).toHaveLength(30);
    expect(later.every((g) => !g.final && g.state === 'scheduled' && g.winner == null && g.a.points === 0 && g.b.points === 0)).toBe(true);
    // the raw lineups stop at this week, so nothing downstream can count a week that hasn't been played
    expect(Math.max(...Object.keys(r.raw).map(Number))).toBe(8);
    expect(Object.keys(r.ahead!).map(Number)).toEqual([9, 10, 11, 12, 13, 14]);
  });
  it('never calls a spot settled at midseason', () => {
    const games = upTo(7);
    expect(lastWeekDone(sd, games)).toBe(7);
    expect(oddsView(sd, games, 7).remaining).toHaveLength(35);
    expect([...proofsAfter(sd, games, 7).values()].every((p) => p === 'too-early')).toBe(true);
    const odds = [...oddsAfter(sd, games, 7).values()];
    expect(odds.reduce((t, r) => t + r.playoff, 0)).toBeCloseTo(6, 5);
    expect(odds.reduce((t, r) => t + r.bye, 0)).toBeCloseTo(2, 5);
  });
});

describe('one set of playoff chances', () => {
  const games = upTo(12);
  it('gives the same answer every time, and a result moves a team the way it should', () => {
    expect(oddsAfter(sd, games, 12)).toBe(oddsAfter(sd, games, 12));
    const v = oddsView(sd, games, 12), odds = oddsAfter(sd, games, 12), S = swings(sd, games, 12);
    v.remaining.forEach((g, i) => {
      if (g.week !== 13) return;
      const [win, lose] = S.get(g.a)![i];
      expect(win!).toBeGreaterThanOrEqual(lose!);
      // the chance now sits between the two ways the game can go
      expect(odds.get(g.a)!.playoff).toBeLessThanOrEqual(win! + 0.02); expect(odds.get(g.a)!.playoff).toBeGreaterThanOrEqual(lose! - 0.02);
    });
  });
  it('agrees with the proofs', () => {
    const P = proofsAfter(sd, games, 12), odds = oddsAfter(sd, games, 12);
    for (const [k, p] of P) { if (p === 'eliminated') expect(odds.get(k)!.playoff).toBe(0); if (p === 'clinched' || p === 'clinched-bye') expect(odds.get(k)!.playoff).toBe(1); }
  });
  it('never rounds a live chance to a certainty', () => { expect(chance(0.999)).toBe('>99%'); expect(chance(0.001)).toBe('<1%'); expect(chance(0.5)).toBe('50%'); });
});

const line = (person: string, o: Partial<ManagerLine> = {}): ManagerLine => ({ person: person as never, seasons: ['2024', '2025', '2026'], wins: 20, losses: 20, ties: 0, pf: 6100, knownPfSeasons: 3, titles: [], runnerUps: [], bottoms: [], playoffW: 1, playoffL: 1, jointSeasons: [], ...o });
describe('milestones', () => {
  const base = { season: '2026', champs: [{ season: '2024', people: ['b'] }, { season: '2025', people: ['a'] }], regularLeft: 0, ppg: 0, name: (p: string) => p.toUpperCase() };
  it('sees a back-to-back coming, and says when nobody has done it', () => {
    const lines = [line('a', { titles: ['2025'] }), line('b', { titles: ['2024'] })];
    expect(milestones({ ...base, me: 'a', lines, winsToTitle: 2 })[0].text).toBe('Two wins from the first back-to-back titles in GLDL history.');
    expect(milestones({ ...base, me: 'a', lines, winsToTitle: 1, champs: [...base.champs, { season: '2023', people: ['b'] }] })[0].text).toBe('One win from back-to-back titles.');
  });
  it('counts titles against everyone else’s', () => {
    const lines = [line('a'), line('b', { titles: ['2022', '2024'] }), line('c', { titles: ['2021', '2023'] })];
    expect(milestones({ ...base, me: 'a', lines, winsToTitle: 2, champs: [] })[0].text).toBe('Two wins from your first title.');
    expect(milestones({ ...base, me: 'b', lines, winsToTitle: 2, champs: [] })[0].text).toBe('Two wins from your 3rd title, more than anyone has won.');
    lines[0].titles = ['2020'];
    expect(milestones({ ...base, me: 'a', lines, winsToTitle: 1, champs: [] })[0].text).toBe('One win from your 2nd title, which would match B and C for the most.');
  });
  it('watches round numbers, and says nothing when nothing is close', () => {
    const near = milestones({ ...base, me: 'a', lines: [line('a', { wins: 38 })], winsToTitle: null, regularLeft: 4 });
    expect(near[0].text).toBe('2 wins from 40 for your career.');
    expect(milestones({ ...base, me: 'a', lines: [line('a', { wins: 37 })], winsToTitle: null })[0].text).toBe('Next season starts 3 wins short of 40 for your career.');
    expect(milestones({ ...base, me: 'a', lines: [line('a', { wins: 34 })], winsToTitle: null })).toEqual([]);
    expect(milestones({ ...base, me: 'a', ppg: 130, regularLeft: 3, lines: [line('a', { wins: 34, pf: 5790 })], winsToTitle: null })[0].text).toBe('210 points from 6,000 for your career.');
    // a season with unknown points can't be counted toward a career total
    expect(milestones({ ...base, me: 'a', ppg: 130, regularLeft: 3, lines: [line('a', { wins: 34, pf: 5790, knownPfSeasons: 2 })], winsToTitle: null })).toEqual([]);
  });
});

describe('up next', () => {
  const rid = (p: string) => sd.teams.find((t) => t.people.includes(p as never))!.rosterId, kyle = rid('kyle-gaunder');
  const game = (week: number, label: string, a: number, b: number): Game => { const s = (r: number) => { const t = sd.teams.find((x) => x.rosterId === r)!; return { rosterId: r, key: t.key, people: t.people, teamName: t.teamName, points: 0 }; }; return { id: label, season: '2026', weeks: [week], type: 'playoff', label, a: s(a), b: s(b), final: false, state: 'scheduled', winner: null }; };
  it('lists the next opponents during the season', () => {
    const x = upNext(sd, upTo(7), 8, kyle)!;
    expect(x.text).toMatch(/^After this: .+ \(\d+–\d+\), .+ and .+ \(\d+–\d+\)\.$/);
  });
  it('says what a semifinal win and loss lead to', () => {
    const games = [...upTo(14), game(16, 'Semifinal · Division 1', kyle, rid('alex-warman')), game(16, 'Semifinal · Division 2', rid('creighton-lee'), rid('ryan-gaunder'))];
    expect(upNext(sd, games, 16, kyle)!.text).toBe('Win and you play Creighton or Ryan for the title. Lose and it’s the third-place game, for $125.');
  });
  it('finds next season’s rival: the same seed in the other division, once Week 14 is over', () => {
    expect(nextRival(sd, upTo(13), kyle)).toBeNull();
    const r = nextRival(sd, upTo(14), kyle)!; expect(r.seed).toBe(1); expect(r.t.people).toEqual(['creighton-lee']);
    expect(upNext(sd, upTo(14), 99, kyle)!.text).toBe('Next season opens against Creighton, who also finished 1st in his division.');
  });
});
