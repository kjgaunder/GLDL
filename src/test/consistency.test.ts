// Cross-page number checks on the real 2026 snapshot (weeks 1–14 team scores). Every page that shows a total,
// record or close game derives it from the same games, so these must agree to the hundredth of a point.
import { describe, it, expect } from 'vitest';
import { buildTeams, pairWeek, standings, type Game, type SeasonData } from '../lib/model';
import { FIXTURES } from '../lib/fixtures';
import WEEKS from '../data/snapshot/weeks2026.json';
import { seasonAnalytics } from '../lib/analytics';
import { scoreRecords } from '../lib/scoreRecords';
import { closeGames, closeRecord } from '../lib/seasonStories';
import { allPlay, medianResults } from '../lib/whatifPlus';
import type { SLeague, SUser, SRoster, SMatchup } from '../lib/sleeper';

const L = '1316434193596567552';
const league = FIXTURES[`/league/${L}`] as SLeague;
const teams = buildTeams(league, FIXTURES[`/league/${L}/users`] as SUser[], FIXTURES[`/league/${L}/rosters`] as SRoster[]);
const sd = { leagueId: L, season: '2026', league, users: [], rosters: [], teams, fetchedAt: 0, stale: false } as unknown as SeasonData;
const W = WEEKS as unknown as Record<string, SMatchup[]>;
const games: Game[] = Object.keys(W).map(Number).filter((w) => w <= 14).flatMap((w) => pairWeek(sd, w, W[String(w)]).map((p) => ({
  id: `2026-w${w}-${p.matchupId}`, season: '2026', weeks: [w], type: 'regular' as const, a: p.a, b: p.b,
  winner: p.a.points > p.b.points ? 'a' as const : p.b.points > p.a.points ? 'b' as const : 'tie' as const, final: true })));
const c = (x: number) => Math.round(x * 100);

describe('numbers agree across pages (2026 snapshot)', () => {
  it('70 games, every team plays 14', () => {
    expect(games).toHaveLength(70);
    for (const t of teams) expect(games.filter((g) => g.a.rosterId === t.rosterId || g.b.rosterId === t.rosterId)).toHaveLength(14);
  });
  it('records and points from games match Sleeper’s standings (League page vs scores)', () => {
    for (const t of teams) {
      const mine = games.flatMap((g) => (g.a.rosterId === t.rosterId ? [[g.a, g.b]] : g.b.rosterId === t.rosterId ? [[g.b, g.a]] : []));
      expect(c(mine.reduce((s, [m]) => s + m.points, 0))).toBe(c(t.pf));
      expect(c(mine.reduce((s, [, o]) => s + o.points, 0))).toBe(c(t.pa));
      expect(mine.filter(([m, o]) => c(m.points) > c(o.points)).length).toBe(t.wins);
      expect(mine.filter(([m, o]) => c(m.points) < c(o.points)).length).toBe(t.losses);
    }
  });
  it('power/odds analytics use the same records and points', () => {
    const an = seasonAnalytics(games, teams.map((t) => t.key));
    for (const t of teams) { const a = an.find((x) => x.key === t.key)!; expect(a.wins).toBe(t.wins); expect(c(a.pf)).toBe(c(t.pf)); }
    const st = standings(teams, games);
    expect(st.overall).toHaveLength(teams.length);
  });
  it('Score records’ closest games equal Around the League’s narrowest finishes', () => {
    const rec = scoreRecords(games, { limit: 5 }).find((x) => x.key === 'closest')!.rows.map((r) => r.game.id);
    const around = closeGames({ season: '2026', games, wr: [], regWeeks: 14, pos: () => '?' }).slice(0, 5).map((x) => x.g.id);
    expect(around).toEqual(rec);
  });
  it('close-game records balance league-wide and stay within each team’s overall record', () => {
    const cl = closeGames({ season: '2026', games, wr: [], regWeeks: 14, pos: () => '?' });
    const rs = teams.map((t) => ({ t, r: closeRecord(cl, t.rosterId) }));
    expect(rs.reduce((s, x) => s + x.r.w, 0)).toBe(rs.reduce((s, x) => s + x.r.l, 0));
    for (const { t, r } of rs) { expect(r.w).toBeLessThanOrEqual(t.wins); expect(r.l).toBeLessThanOrEqual(t.losses); }
  });
  it('the top single score is the same everywhere', () => {
    const top = Math.max(...games.flatMap((g) => [g.a.points, g.b.points]));
    expect(scoreRecords(games, { limit: 1 }).find((x) => x.key === 'high')!.rows[0].sortKey).toBe(c(top));
  });
  it('What If all-play wins match analytics, and median adds one result per team-week', () => {
    const wg = games.map((g) => ({ week: g.weeks[0], a: g.a.key, b: g.b.key, aPts: g.a.points, bPts: g.b.points }));
    const ap = allPlay(wg); const med = medianResults(wg); const an = seasonAnalytics(games, teams.map((t) => t.key));
    expect([...ap.values()].reduce((s, x) => s + x.w + x.l + x.t, 0)).toBe(14 * 10 * 9);
    for (const t of teams) { expect(ap.get(t.key)!.w).toBe(an.find((x) => x.key === t.key)!.allPlayW); const m = med.get(t.key)!; expect(m.w + m.l).toBe(14); }
  });
});

import { aroundItems } from '../pages/AroundLeague';
describe('Home highlights', () => {
  it('has many stories from team scores alone, each with a link', () => {
    const items = aroundItems({ seasons: [sd], games } as never, undefined);
    expect(items.length).toBeGreaterThanOrEqual(6);
    expect(items.every((x) => x.to && x.text && !/NaN|undefined/.test(x.text))).toBe(true);
  });
});
