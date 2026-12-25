// The alternate season (4.6, Kyle: "display an alternate of as much as we can"): one real season with a rule test's
// scoring, all the way through: weekly scores, standings, the playoff bracket and champion, team pages, records and the
// awards. Every score is the official one plus only what the rule changes add or take away for the players who really
// started, so with no change it is exactly the season as played. Lineups, trades and pickups stay as they happened.
import type { AllData } from './allData';
import type { Game, Side } from './model';
import { weekRosters, type WeekRoster } from './moves';
import type { SMatchup, SStatLine } from './sleeper';
import { fantasyPoints } from './scoring';
import { playSeason, type Meeting, type PostGame, type SeasonPlay, type UniInput } from './universe';
import { uniInput } from './universeData';

const r2 = (x: number) => Math.round(x * 100) / 100;

/** A season's weeks with every player's and team's points moved by the rule change. */
export function rescore(raw: Record<number, SMatchup[]>, stats: Map<number, SStatLine[]>, scoring: Record<string, number>, test: Record<string, number>): Record<number, SMatchup[]> {
  const out: Record<number, SMatchup[]> = {};
  for (const [w, ms] of Object.entries(raw)) {
    const lines = stats.get(+w); if (!lines) { out[+w] = ms; continue; }
    const by = new Map(lines.map((l) => [l.player_id, l.stats])), diff = (p: string) => fantasyPoints(by.get(p), test) - fantasyPoints(by.get(p), scoring);
    out[+w] = ms.map((m) => {
      const add = r2((m.starters ?? []).filter((p) => p && p !== '0').reduce((s, p) => s + diff(p), 0));
      return { ...m, points: r2((m.points ?? 0) + add), custom_points: m.custom_points == null ? m.custom_points : r2(m.custom_points + add),
        players_points: m.players_points && Object.fromEntries(Object.entries(m.players_points).map(([p, v]) => [p, r2(v + diff(p))])) };
    });
  }
  return out;
}

/** The games for third (and, with divisions, fifth) place, which the schedule universe leaves out: Playoff MVP counts them. */
export function placeGames(p: SeasonPlay, U: UniInput): PostGame[] {
  const seed = new Map(p.table.map((t) => [t.id, t.seed])), rank = new Map(p.table.map((t) => [t.id, t.rank]));
  const mk = (name: string, x: PostGame[], ws: number[]): PostGame[] => {
    if (x.length !== 2 || ws.some((w) => !U.post[w])) return [];
    const a = x[0].l, b = x[1].l, pts = (k: string) => r2(ws.reduce((s, w) => s + (U.post[w][k] ?? 0), 0)), as = pts(a), bs = pts(b);
    const better = seed.get(a)! !== seed.get(b)! ? seed.get(a)! < seed.get(b)! : rank.get(a)! < rank.get(b)!, win = as > bs || (as === bs && better);
    return [{ name, a, b, as, bs, weeks: ws.map((w) => U.regWeeks + 1 + w), w: win ? a : b, l: win ? b : a }];
  };
  const semis = p.games.filter((g) => /^Semifinal$|^Division \d final$/.test(g.name));
  return [...mk('Third place', semis, U.divisional ? [2] : [2, 3]), ...(U.divisional ? mk('Fifth place', p.games.filter((g) => /wild card$/.test(g.name)), [1]) : [])];
}

export interface AltTeam { id: string; w: number; l: number; t: number; pf: number; pa: number; seed: number; rank: number; made: boolean; finish: string | null; top: { pid: string; pts: number } | null }
export interface AltRecord { key: string; title: string; teams: string[]; week: number; value: number; score?: [number, number] }
export interface AltSide { play: SeasonPlay; post: PostGame[]; teams: Map<string, AltTeam>; records: AltRecord[]; games: Game[]; wr: WeekRoster[] }
export interface AltSeason { now: AltSide; test: AltSide; U: UniInput; /** the whole regular season is in the test */ full: boolean; weeks: number }

/** Where a team's season ended, in words; null while its playoffs are still being played. */
function finishOf(id: string, p: SeasonPlay, post: PostGame[]): string | null {
  if (p.champion === id) return 'Won the title'; if (p.runnerUp === id) return 'Lost the Championship';
  if (!p.playoffs.includes(id)) return 'Missed the playoffs';
  const place = post.find((g) => (g.name === 'Third place' || g.name === 'Fifth place') && (g.a === id || g.b === id));
  if (place) return place.w === id ? (place.name === 'Third place' ? 'Finished 3rd' : 'Finished 5th') : place.name === 'Third place' ? 'Finished 4th' : 'Finished 6th';
  const out = p.games.find((g) => g.l === id); return out ? `Lost in the ${/wild/.test(out.name) ? 'Wild Card' : 'semifinal'}` : null;
}

/** Regular-season records from the week-by-week scores. */
export function recordsOf(weeks: Meeting[][]): AltRecord[] {
  const all = weeks.flatMap((wk, i) => wk.map((g) => ({ g, week: i + 1, hi: g.as >= g.bs ? g.a : g.b, lo: g.as >= g.bs ? g.b : g.a, hs: Math.max(g.as, g.bs), ls: Math.min(g.as, g.bs) })));
  if (!all.length) return [];
  const best = <T,>(xs: T[], v: (x: T) => number) => xs.reduce((m, x) => (v(x) > v(m) ? x : m));
  const won = all.filter((x) => x.hs !== x.ls), out: AltRecord[] = [];
  const top = best(all, (x) => x.hs), low = best(all, (x) => -x.ls), both = best(all, (x) => x.hs + x.ls);
  out.push({ key: 'high', title: 'Highest score', teams: [top.hi], week: top.week, value: top.hs }, { key: 'low', title: 'Lowest score', teams: [low.lo], week: low.week, value: low.ls });
  if (won.length) {
    const big = best(won, (x) => x.hs - x.ls), close = best(won, (x) => x.ls - x.hs), loss = best(won, (x) => x.ls), win = best(won, (x) => -x.hs);
    out.push({ key: 'blowout', title: 'Biggest blowout', teams: [big.hi, big.lo], week: big.week, value: r2(big.hs - big.ls), score: [big.hs, big.ls] }, { key: 'close', title: 'Closest game', teams: [close.hi, close.lo], week: close.week, value: r2(close.hs - close.ls), score: [close.hs, close.ls] },
      { key: 'loss', title: 'Most points in a loss', teams: [loss.lo], week: loss.week, value: loss.ls }, { key: 'win', title: 'Fewest points in a win', teams: [win.hi], week: win.week, value: win.hs });
  }
  out.push({ key: 'both', title: 'Most points in one game', teams: [both.hi, both.lo], week: both.week, value: r2(both.hs + both.ls), score: [both.hs, both.ls] });
  return out;
}

export function altSeason(all: Pick<AllData, 'seasons' | 'games' | 'raw'>, season: string, stats: Map<number, SStatLine[]>, scoring: Record<string, number>, test: Record<string, number>, opt: { upTo: number; headToHead?: boolean }): AltSeason | null {
  const sd = all.seasons.find((s) => s.season === season), src = all.raw[season]; if (!sd || !src) return null;
  const full = opt.upTo >= src.regularWeeks, keep = (g: Game) => g.season === season && (full || (g.type === 'regular' && g.weeks[0] <= opt.upTo));
  const mine = all.games.filter(keep), team = new Map(sd.teams.map((t) => [String(t.rosterId), t]));
  const build = (raw: Record<number, SMatchup[]>, h2h?: boolean): { side: AltSide; U: UniInput } | null => {
    const U0 = uniInput({ seasons: all.seasons, games: mine, raw: { ...all.raw, [season]: { ...src, raw } } }, season); if (!U0) return null;
    const U = h2h == null ? U0 : { ...U0, headToHead: h2h }, play = playSeason(U, U.real), post = [...play.games, ...placeGames(play, U)];
    const wr = weekRosters(season, raw).filter((x) => full || x.week <= opt.upTo);
    const side = (id: string, points: number): Side => { const t = team.get(id)!; return { rosterId: t.rosterId, key: t.key, people: t.people, teamName: t.teamName, points }; };
    const game = (g: Meeting, type: Game['type'], weeks: number[], n: string, label?: string): Game => ({ id: `alt-${season}-${n}`, season, weeks, type, label, a: side(g.a, g.as), b: side(g.b, g.bs), winner: g.as > g.bs ? 'a' : g.bs > g.as ? 'b' : 'tie', final: true });
    const games = [...play.weeks.flatMap((wk, w) => wk.map((g, i) => game(g, 'regular', [w + 1], `w${w + 1}-${i}`))), ...post.map((g, i) => game(g, /Toilet/.test(g.name) ? 'consolation' : 'playoff', g.weeks, `p${i}`, g.name))];
    const best = new Map<string, Map<string, number>>();
    for (const x of wr) if (x.week <= play.weeks.length) { const m = best.get(String(x.roster)) ?? new Map<string, number>(); for (const p of x.starters) if (p && p !== '0') m.set(p, (m.get(p) ?? 0) + (x.pp[p] ?? 0)); best.set(String(x.roster), m); }
    const teams = new Map(play.table.map((t): [string, AltTeam] => { const top = [...(best.get(t.id) ?? [])].sort((a, b) => b[1] - a[1])[0];
      return [t.id, { id: t.id, w: t.w, l: t.l, t: t.t, pf: t.pf, pa: t.pa, seed: t.seed, rank: t.rank, made: play.playoffs.includes(t.id), finish: full ? finishOf(t.id, play, post) : null, top: top ? { pid: top[0], pts: r2(top[1]) } : null }]; }));
    return { side: { play, post, teams, records: recordsOf(play.weeks), games, wr }, U };
  };
  const now = build(src.raw), alt = build(rescore(src.raw, stats, scoring, test), opt.headToHead);
  return now && alt ? { now: now.side, test: alt.side, U: alt.U, full, weeks: now.side.play.weeks.length } : null;
}
