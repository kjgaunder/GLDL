// 4.6: a whole season under a rule test. Four weeks of an eight-team league with the 2022–2025 playoff format.
import { describe, expect, it } from 'vitest';
import { altSeason, recordsOf, rescore } from '../lib/altSeason';

const SC = { rec: 0, rush_yd: 0.1 };
// team n starts one runner (r<n>) and benches b<n>; every week team n scores 100 - n from yards, and team 8 catches 30 balls
const line = (w: number) => Array.from({ length: 8 }, (_, i) => ({ player_id: `r${i + 1}`, stats: { rush_yd: 1000 - 10 * (i + 1), rec: i === 7 ? 30 : 0 } })).concat([{ player_id: 'b1', stats: { rush_yd: 0, rec: 99 } }]).map((x) => ({ ...x, week: w }));
const PAIRS = [[1, 2], [3, 4], [5, 6], [7, 8]];
const week = (w: number) => PAIRS.flatMap(([a, b], m) => [a, b].map((n) => ({ roster_id: n, matchup_id: m + 1, points: 100 - n, custom_points: null, starters: [`r${n}`], players: n === 1 ? ['r1', 'b1'] : [`r${n}`], players_points: { [`r${n}`]: 100 - n, ...(n === 1 ? { b1: 0 } : {}) }, w })));
const teams = Array.from({ length: 8 }, (_, i) => ({ rosterId: i + 1, key: `2025:${i + 1}`, season: '2025', people: [`p${i + 1}`], teamName: `T${i + 1}`, division: null }));
const side = (n: number) => ({ rosterId: n, key: `2025:${n}`, people: [`p${n}`], teamName: `T${n}`, points: 100 - n });
const REG = 2, raw = Object.fromEntries([1, 2, 3, 4, 5, 6].map((w) => [w, week(w)]));
const games = [1, 2].flatMap((w) => PAIRS.map(([a, b]) => ({ id: `${w}-${a}`, season: '2025', weeks: [w], type: 'regular', a: side(a), b: side(b), winner: 'a', final: true }))).concat([{ id: 'x', season: '2025', weeks: [3, 4], type: 'playoff', a: side(1), b: side(7), winner: 'a', final: true }, { id: 'y', season: '2025', weeks: [5, 6], type: 'playoff', a: side(1), b: side(3), winner: 'a', final: true }] as never);
const all = { seasons: [{ season: '2025', league: { settings: { playoff_week_start: REG + 1, playoff_teams: 4, playoff_round_type: 2 }, scoring_settings: SC }, teams }], games, raw: { 2025: { raw, regularWeeks: REG, games } } } as never;
const stats = new Map([1, 2, 3, 4, 5, 6].map((w) => [w, line(w)])) as never;

describe('the alternate season', () => {
  it('changes nothing when the rules don’t change', () => { const a = altSeason(all, '2025', stats, SC, { ...SC }, { upTo: REG })!; expect(a.test).toEqual(a.now); expect(a.now.play.champion).toBe('1'); });
  it('moves only what the change does, to starters only, on top of the official score', () => {
    const r = rescore(raw as never, stats, SC, { ...SC, rec: 1 })[1];
    expect(r.find((m) => m.roster_id === 8)!.points).toBe(122); // 92 + 30 catches
    expect(r.find((m) => m.roster_id === 1)!.points).toBe(99); expect(r.find((m) => m.roster_id === 1)!.players_points!.b1).toBe(99); // a bench player's points move, his team's don't
    expect((raw as Record<number, { points: number }[]>)[1][0].points).toBe(99); // the real season is untouched
  });
  it('plays it through: record, seed, best starter, bracket and champion', () => {
    const a = altSeason(all, '2025', stats, SC, { ...SC, rec: 1 }, { upTo: REG })!;
    const eight = (s: 'now' | 'test') => a[s].teams.get('8')!;
    expect([eight('now').w, eight('now').made, eight('now').finish]).toEqual([0, false, 'Missed the playoffs']);
    expect([eight('test').w, eight('test').seed, eight('test').finish]).toEqual([2, 1, 'Won the title']); expect(eight('test').top).toEqual({ pid: 'r8', pts: 244 });
    expect(a.test.play.champion).toBe('8'); expect(a.now.play.champion).toBe('1');
    expect(a.test.post.map((g) => g.name)).toContain('Third place');
    expect(a.test.games.filter((g) => g.type === 'playoff').map((g) => g.label).sort()).toEqual(['Championship', 'Semifinal', 'Semifinal', 'Third place']);
  });
  it('a test of only part of the season has no playoffs', () => { const a = altSeason(all, '2025', stats, SC, { ...SC, rec: 1 }, { upTo: 1 })!; expect([a.full, a.weeks, a.test.play.champion, a.test.post.length, a.test.teams.get('8')!.finish]).toEqual([false, 1, null, 0, null]); });
  it('finds the records in the weekly scores', () => {
    const r = Object.fromEntries(recordsOf([[{ a: 'a', b: 'b', as: 100, bs: 99.5 }, { a: 'c', b: 'd', as: 60, bs: 150 }], [{ a: 'a', b: 'c', as: 70, bs: 65 }, { a: 'b', b: 'd', as: 90, bs: 90 }]]).map((x) => [x.key, x]));
    expect([r.high.teams, r.high.value, r.low.teams, r.low.value]).toEqual([['d'], 150, ['c'], 60]);
    expect([r.blowout.teams, r.blowout.value, r.close.teams, r.close.value]).toEqual([['d', 'c'], 90, ['a', 'b'], 0.5]); // a tie is not a close win
    expect([r.loss.value, r.win.value, r.both.value]).toEqual([99.5, 70, 210]); expect(recordsOf([])).toEqual([]);
  });
});
