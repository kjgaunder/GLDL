import { describe, expect, it } from 'vitest';
import { fillGaps, slotLabel } from '../lib/liveReplay';
import { playTimeline, playText, unpack, type PlayFile } from '../lib/plays';
import { buildEvents, type Snap } from '../lib/live';
import { kickLabel, nowOf, until, type NflWeek } from '../lib/nflNow';
import type { SMatchup } from '../lib/sleeper';

const ms = [
  { roster_id: 1, matchup_id: 1, points: 30, starters: ['a', 'b', 'KC'], players: ['a', 'b', 'KC', 'c'], players_points: { a: 10, b: 15, KC: 5, c: 7 } },
  { roster_id: 2, matchup_id: 1, points: 28, starters: ['d', 'e'], players: ['d', 'e'], players_points: { d: 20, e: 8 } },
] as unknown as SMatchup[];
const team: Record<string, string> = { a: 'BUF', b: 'DAL', c: 'BUF', d: 'DAL', e: 'NYJ' };
const E1 = Date.parse('2026-10-04T17:00:00Z'), L = Date.parse('2026-10-04T20:25:00Z'), M = Date.parse('2026-10-06T00:15:00Z');
const games = [{ home: 'BUF', away: 'NYJ', kick: E1, done: true }, { home: 'DAL', away: 'PHI', kick: L, done: true }, { home: 'KC', away: 'LV', kick: M, done: true }];
const gap = { ms, teamOf: (p: string) => team[p], games, weekDone: true };

describe('filling in games nobody recorded', () => {
  it('with nothing recorded: one step per set of games, each player only once his game is over, ending on Sleeper’s result', () => {
    const s = fillGaps([], gap);
    expect(s.map((x) => x.step)).toEqual(['Before kickoff', 'Sun 1:00 PM games final', 'Sun 4:25 PM games final', 'Mon 8:15 PM games final']);
    expect(s.map((x) => x.teams.map((t) => t.p))).toEqual([[0, 0], [10, 8], [25, 28], [30, 28]]);
    expect(s[1].teams[0].pp).toMatchObject({ a: 10, c: 7, b: 0 });
  });
  it('keeps what was recorded and only fills the rest (Sunday rebuilt, Monday recorded)', () => {
    const rec: Snap[] = [0, 1, 5].map((kc, i) => ({ ts: M + (i + 1) * 20 * 60_000, teams: [{ r: 1, m: 1, p: 25 + kc, s: ['a', 'b', 'KC'], pp: { a: 10, b: 15, KC: kc, c: 7 } }, { r: 2, m: 1, p: 28, s: ['d', 'e'], pp: { d: 20, e: 8 } }] }));
    const s = fillGaps(rec, gap);
    expect(s.map((x) => x.step ?? 'recorded')).toEqual(['Before kickoff', 'Sun 1:00 PM games final', 'Sun 4:25 PM games final', 'recorded', 'recorded', 'recorded']);
    expect(s[3].teams.map((t) => t.p)).toEqual([25, 28]);
    const ev = buildEvents(s); expect(ev.filter((e) => e.kind === 'window')).toHaveLength(2); expect(ev.some((e) => e.kind === 'lead' && e.r === 1)).toBe(true);
  });
  it('ends on the official result when a later correction wasn’t recorded, and leaves a live week alone', () => {
    const rec: Snap[] = [1, 2, 3].map((i) => ({ ts: M + i * 20 * 60_000, teams: [{ r: 1, m: 1, p: 29, s: ['a', 'b', 'KC'], pp: { a: 10, b: 15, KC: 4, c: 7 } }, { r: 2, m: 1, p: 28, s: ['d', 'e'], pp: { d: 20, e: 8 } }] }));
    const s = fillGaps(rec, gap); expect(s[s.length - 1]).toMatchObject({ step: 'Official results' }); expect(s[s.length - 1].teams[0].p).toBe(30);
    expect(fillGaps(rec, { ...gap, games: [], weekDone: false })).toEqual(rec);
  });
  it('labels steps by game time', () => { expect(slotLabel(E1)).toBe('Sun 1:00 PM games final'); });
});

const file: PlayFile = { v: 1, season: '2026', week: 4, base: E1 / 1000, games: [['BUF', 'NYJ', 0, 11000, 20, 17], ['DAL', 'PHI', 12300, 23000, 24, 10], ['KC', 'LV', 112500, 123000, 10, 3]], ids: ['a', 'b', 'KC', 'c', 'd', 'e'],
  plays: [[60, 0, 1, '14:00', [0, 1000, 'C', 30], ['A.One', 'J.Allen']], [400, 0, 1, '9:00', [5, 800, 'R', 20]], [11060, 0, 4, '0:00', [3, 700, 'z', 0]], [12500, 1, 1, '14:00', [1, 1500, 'c', 40, 4, 2000, 'P', 40]], [112500, 2, 1, '15:00', [2, 500, 'a', 0]]] };
describe('replaying a week from every play', () => {
  const name = (p: string) => ({ a: 'Al One', b: 'Bo Two', c: 'Cy Three', d: 'Dak Four', e: 'Ed Five', KC: 'Kansas City Chiefs' })[p] ?? p;
  const t = playTimeline(file, ms, name);
  it('starts at zero, steps after every play and finishes exactly on Sleeper’s official scores', () => {
    expect(t.snaps[0].teams.map((x) => x.p)).toEqual([0, 0]);
    expect(t.snaps.map((s) => s.teams[0].p)).toEqual([0, 10, 10, 10, 25, 30]);
    expect(t.snaps[t.snaps.length - 1].teams.map((x) => x.p)).toEqual([30, 28]);
  });
  it('says what happened, with the passer even when nobody rosters him', () => {
    const w = unpack(file); expect(playText(w[0], name)).toBe('Al One 30-yard touchdown catch from J. Allen'); expect(playText(w[1], name)).toBe('Ed Five 20-yard touchdown run');
    const ev = buildEvents(t.snaps, { plays: t.plays, lag: 0 });
    expect(ev.find((e) => e.text?.startsWith('Al One'))).toMatchObject({ kind: 'td', at: [{ pa: 10, pb: 0 }] });
    expect(ev.filter((e) => e.kind === 'small').every((e) => !e.parts.some((p) => p.what === 'final stat adjustment' && p.starter))).toBe(true);
  });
});

describe('is an NFL game on right now', () => {
  const w: NflWeek = { week: 4, exact: true, at: 0, games: [{ home: 'BUF', away: 'NYJ', kick: E1, day: '2026-10-04', state: 'pre' }, { home: 'DAL', away: 'PHI', kick: L, day: '2026-10-04', state: 'pre' }] };
  it('only says it’s on while games are being played, and knows the next kickoff', () => {
    expect(nowOf(w, E1 - 3600_000)).toMatchObject({ on: [], started: false, done: false, next: { kick: E1 } });
    expect(nowOf({ ...w, games: [{ ...w.games[0], state: 'in' }, w.games[1]] }, E1 + 3600_000)!.on).toHaveLength(1);
    const over = nowOf({ ...w, games: w.games.map((g) => ({ ...g, state: 'post' as const })) }, L + 9e7)!; expect([over.on.length, over.done, over.next]).toEqual([0, true, null]);
  });
  it('writes times and countdowns in plain words', () => {
    expect(kickLabel({ kick: M, day: '2026-10-05' }, E1)).toBe('Tomorrow 8:15 PM'); expect(kickLabel({ kick: E1, day: '2026-10-04' }, E1 - 3600_000)).toBe('Today 1:00 PM');
    expect(until(E1, E1 - 25 * 3600_000)).toBe('in 1 day 1 hour'); expect(until(E1, E1 - 60_000)).toBe('in 1 minute');
  });
});
