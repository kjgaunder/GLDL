import { describe, it, expect } from 'vitest';
import { review, byManager, redraftRound, type BoardPick } from '../lib/stillOnBoard';
import { playoffSeason, summarize } from '../lib/byeEffect';
import { corrections, cutoffAfter, likelyStat } from '../lib/corrections';
import { allStarts, against, forMe } from '../lib/nemeses';
import { continuity, type CWeek } from '../lib/continuity';
import type { Game, SeasonData } from '../lib/model';
import type { SMatchup } from '../lib/sleeper';

const P = (pickNo: number, pid: string, value: number, who = 'a', points = 0, starts = 0): BoardPick => ({ id: pid, pid, season: '2026', round: 1, slot: pickNo, pickNo, people: [who], value, rookie: null, points, starts, specialist: false });

describe('still on the board', () => {
  const d = [P(1, 'x', 5000), P(2, 'mendoza', 3261, 'cl'), P(3, 'tate', 4115, 'ce'), P(4, 'lemon', 1405), P(5, 'tyson', 2435), P(6, 'norate', 0)];
  it('finds the best player still there and the gap', () => {
    const r = review(d, d[1], 'value', '3');
    expect(r.best?.pid).toBe('tate'); expect(r.gap).toBe(854); expect(r.better).toBe(1);
  });
  it('skips players with no rating instead of treating them as 0', () => {
    const r = review(d, d[4], 'value', 'all');
    expect(r.best).toBeNull(); expect(r.gap).toBeNull();
    expect(review(d, d[5], 'value', '3').gap).toBeNull();
  });
  it('totals misses by drafter and redrafts a round', () => {
    const m = byManager(d, 'value', '3');
    expect(m.find((x) => x.key === 'cl')?.missed).toBe(854);
    const rr = redraftRound(d, 'value');
    expect(rr.find((x) => x.p.pid === 'tate')?.would).toBe(2);
    expect(rr.find((x) => x.p.pid === 'norate')?.would).toBeNull();
  });
});

const side = (r: number, k: string, pts: number) => ({ rosterId: r, key: `x:${r}`, people: [k], teamName: k, points: pts });
const G = (id: string, w: number, label: string, a: [number, string, number], b: [number, string, number], type: Game['type'] = 'playoff'): Game => ({ id, season: '2026', weeks: [w], type, label, a: side(...a), b: side(...b), winner: a[2] > b[2] ? 'a' : 'b', final: true });

describe('bye week effect', () => {
  const sd = { season: '2026', teams: [1, 2, 3, 4, 5, 6].map((r) => ({ key: `x:${r}`, rosterId: r, people: [`p${r}`] })) } as unknown as SeasonData;
  const games = [
    G('r1', 1, '', [1, 'p1', 120], [2, 'p2', 100], 'regular'),
    G('wc1', 15, 'Wild Card · Division 1', [2, 'p2', 140], [3, 'p3', 130]),
    G('wc2', 15, 'Wild Card · Division 2', [5, 'p5', 110], [6, 'p6', 150]),
    G('sf1', 16, 'Semifinal · Division 1', [1, 'p1', 100], [2, 'p2', 120]),
    G('sf2', 16, 'Semifinal · Division 2', [4, 'p4', 130], [6, 'p6', 90]),
    G('p5', 16, 'Fifth-place game', [3, 'p3', 1], [5, 'p5', 2]),
    G('ch', 17, 'Championship', [2, 'p2', 150], [4, 'p4', 151]),
  ];
  const raw: Record<number, SMatchup[]> = { 15: [{ roster_id: 1, matchup_id: null, points: 118.4, starters: ['a'] }, { roster_id: 4, matchup_id: null, points: 0, starters: [] }, { roster_id: 2, matchup_id: 1, points: 140 }] };
  const s = playoffSeason(sd, games, raw)!;
  it('finds bye teams, their bye-week score and the what-if', () => {
    const t1 = s.teams.find((t) => t.key === 'x:1')!, t4 = s.teams.find((t) => t.key === 'x:4')!;
    expect(t1.bye).toBe(true); expect(t1.byeScore).toBe(118.4);
    expect(t1.whatIf).toEqual({ opp: ['p2'], oppScore: 140, margin: -21.6 });
    expect(t4.byeScore).toBeNull(); // no lineup: missing, not 0
    expect(t4.wonTitle).toBe(true);
    expect(s.teams.some((t) => t.key === 'x:3' && !t.bye)).toBe(true);
  });
  it('knows a bye team before its first game exists', () => {
    const early = playoffSeason(sd, games.filter((g) => g.weeks[0] <= 15), raw, ['x:1', 'x:4'])!;
    expect(early.teams.filter((t) => t.bye).map((t) => t.key).sort()).toEqual(['x:1', 'x:4']);
    expect(early.teams.find((t) => t.key === 'x:1')!.byeScore).toBe(118.4);
  });
  it('summarizes both groups', () => {
    const sm = summarize([s]);
    expect(sm.bye.teams).toBe(2); expect(sm.bye.reachedFinal).toBe(1); expect(sm.bye.wonTitle).toBe(1);
    expect(sm.nobye.teams).toBe(4); expect(sm.nobye.wonFirst).toBe(2); expect(sm.nobye.reachedFinal).toBe(1);
  });
});

describe('score corrections', () => {
  const thu = Date.parse('2026-10-22T20:00:00-04:00');
  it('cuts off at Tuesday 4 AM Eastern', () => {
    expect(new Date(cutoffAfter(thu)).toISOString()).toBe('2026-10-27T08:00:00.000Z');
  });
  const team = (r: number, m: number, p: number, pp: Record<string, number>) => ({ r, m, p, s: Object.keys(pp), pp });
  const snaps = [
    { ts: thu, teams: [team(1, 1, 10, { a: 10 }), team(2, 1, 9, { b: 9 })] },
    { ts: Date.parse('2026-10-27T00:30:00-04:00'), teams: [team(1, 1, 142.1, { a: 142.1 }), team(2, 1, 142, { b: 142 })] },
    { ts: Date.parse('2026-10-28T12:00:00-04:00'), teams: [team(1, 1, 141.9, { a: 141.9 }), team(2, 1, 142, { b: 142 })] },
  ];
  it('finds a flipped result and the player change after the baseline', () => {
    const c = corrections(snaps, null, Date.parse('2026-10-30T00:00:00Z'));
    expect(c.ready).toBe(true);
    expect(c.matchups[0].flipped).toBe(true);
    expect(c.changes).toEqual([{ ts: snaps[2].ts, r: 1, pid: 'a', before: 142.1, after: 141.9 }]);
  });
  it('waits until the week is over and reads Sleeper now as the last step', () => {
    expect(corrections(snaps, null, Date.parse('2026-10-26T12:00:00Z')).ready).toBe(false);
    const c = corrections(snaps, [{ r: 1, p: 141.9, pp: { a: 141.9 } }, { r: 2, p: 148, pp: { b: 148 } }], Date.parse('2026-10-30T00:00:00Z'));
    expect(c.changes.at(-1)).toEqual({ ts: null, r: 2, pid: 'b', before: 142, after: 148 });
    expect(c.matchups[0].flipped).toBe(true);
  });
  it('guesses a likely stat', () => {
    const sc = { rec_td: 6, rush_td: 6, rec_yd: 0.1, rush_yd: 0.1, rec: 1 };
    expect(likelyStat(-0.2, 'RB', sc)).toBe('2 fewer yards');
    expect(likelyStat(1, 'WR', sc)).toBe('1 more catch');
    expect(likelyStat(0.37, 'WR', sc)).toBeNull();
  });
});

describe('nemeses', () => {
  const g = (id: string, w: number, a: number, ap: string, b: number, bp: string): Game => ({ id, season: '2025', weeks: [w], type: 'regular', a: side(a, ap, 0), b: side(b, bp, 0), winner: 'a', final: true });
  const games = [g('1', 1, 1, 'kyle', 2, 'ryan'), g('2', 2, 1, 'kyle', 3, 'alex'), g('3', 3, 2, 'ryan', 3, 'alex')];
  const m = (r: number, st: string[], pp: Record<string, number>, p: number): SMatchup => ({ roster_id: r, matchup_id: 1, points: p, starters: st, players_points: pp });
  const raw = { '2025': { raw: { 1: [m(1, ['k1'], { k1: 10 }, 100), m(2, ['jj'], { jj: 38.6 }, 104.2)], 2: [m(1, ['k1'], { k1: 20 }, 120), m(3, ['al'], { al: 5 }, 90)], 3: [m(2, ['jj'], { jj: 10 }, 99), m(3, ['al'], { al: 7 }, 98)] } } };
  const st = allStarts(games, raw);
  it('splits a player against you vs everyone else', () => {
    const jj = against(st, 'kyle').find((x) => x.pid === 'jj')!;
    expect(jj.games).toBe(1); expect(jj.ppg).toBeCloseTo(38.6); expect(jj.otherPpg).toBe(10); expect(jj.lost).toBe(1);
    expect(jj.best?.byScore).toBe(104.2);
  });
  it('lists my own starters by opponent', () => {
    expect(forMe(st, 'kyle', 'alex')[0]).toMatchObject({ pid: 'k1', games: 1, pts: 20, otherPpg: 10 });
  });
});

describe('lineup continuity', () => {
  const W = (week: number, starters: string[], players: string[], pp: Record<string, number> = {}): CWeek => ({ week, starters, players, pp });
  const ws = [W(8, ['q', 'r1', 'w1', 'f1', 't1'], ['q', 'r1', 'w1', 'f1', 't1', 'r2', 'f2', 't2']), W(9, ['q', 'r2', 'w1', 'f2', 't2'], ['q', 'r1', 'w1', 'f1', 'r2', 'f2', 't2'], { r1: 0, f1: 12 })];
  const c = continuity(ws, ['QB', 'RB', 'WR', 'FLEX', 'TE'], (p, w) => p === 'r1' && w === 9);
  it('counts returning starters and explains each change', () => {
    expect(c.unique).toBe(8); expect(c.everyWeek).toEqual(['q', 'w1']); expect(c.avgReturning).toBe(2);
    expect(c.pairs[0].changes).toEqual([
      { slot: 'RB', out: 'r1', in: 'r2', reason: 'bye', outPts: 0 },
      { slot: 'FLEX', out: 'f1', in: 'f2', reason: 'bench', outPts: 12 },
      { slot: 'TE', out: 't1', in: 't2', reason: 'left', outPts: null },
    ]);
    expect(c.streaks[0]).toMatchObject({ longest: 2 });
  });
});
