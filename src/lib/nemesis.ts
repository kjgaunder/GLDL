// League nemesis: the NFL players who do the most damage to each manager, whoever has them. Only points that counted in an
// opposing starting lineup are damage. "Normal" is what the player averaged in his other NFL games that season (GLDL
// scoring), so a star isn't a nemesis just for being a star.
//
// The score (0–100) adds up five things, each capped:
//   Beats his normal   up to 30   points above his normal average, pulled toward zero when they've met only a few times
//   Losses he decided  up to 25   losses by less than he scored above his normal: with an ordinary game, you win
//   Playoffs           up to 25   knocked you out, beat you in a final, or beat his normal in a playoff game against you
//   Consistency        up to 10   how often he beats his normal against you
//   How often          up to 10   meetings, and how many you lost
// Fewer than five meetings count for less (one meeting: just under half), so one huge day doesn't make a nemesis.
import type { Game } from './model';
import { gameHref } from './games';
import { allStarts, type Start } from './nemeses';
import type { NflFile } from './nfl';
import type { SMatchup } from './sleeper';

export interface Meet { /** the game's page */ to: string; season: string; week: number; type: Game['type']; label: string; by: string; pts: number; /** his normal that season */ norm: number | null; /** the manager's result, and by how much */ won: boolean | null; margin: number; decided: boolean; out: boolean; final: boolean }
export interface Nemesis {
  pid: string; n: number; pts: number; avg: number; norm: number | null; /** points above his normal per meeting */ over: number; best: number; worst: number; w: number; l: number;
  decided: number; close: number; po: number; poPts: number; outs: number; finals: number; owners: string[]; /** losses with him in the other lineup, by owner */ beat: string[]; former: boolean; /** after he left this manager */ since: { n: number; l: number; pts: number } | null;
  score: number; parts: [number, number, number, number, number]; meets: Meet[];
}
export type Role = 'executioner' | 'boogeyman' | 'mercenary' | 'heartbreaker' | 'postseason' | 'betrayer' | 'sleeper';
export const ROLE: Record<Role, { name: string; what: string }> = {
  executioner: { name: 'The Executioner', what: 'Knocked you out of the playoffs the most' },
  postseason: { name: 'The Postseason Killer', what: 'Most playoff points against you above his normal' },
  heartbreaker: { name: 'The Heartbreaker', what: 'In the other lineup for the most losses by under 10' },
  boogeyman: { name: 'The Boogeyman', what: 'Beats his normal by the most, over at least four meetings' },
  mercenary: { name: 'The Mercenary', what: 'Beat you for the most different managers' },
  betrayer: { name: 'The Betrayer', what: 'Used to be yours, and has made you pay since' },
  sleeper: { name: 'The Sleeper Agent', what: 'An ordinary player who turns into a star against you' },
};
export interface NemesisTeam { m: string; list: Nemesis[]; roles: Partial<Record<Role, string>> }

const r1 = (x: number) => Math.round(x * 10) / 10;

/** how much a nemesis score counts with this many meetings */
export const sure = (n: number) => Math.min(1, 0.35 + 0.13 * n);

/** his average in the season's other games he played (null with fewer than three) */
export const normalOf = (nfl: Map<string, NflFile>, pid: string, season: string, week: number): number | null => { const x = nfl.get(season)?.p[pid]; if (!x) return null; let s = 0, n = 0; x.pts.forEach((p, i) => { if (i + 1 !== week && x.st[i] === 'p') { s += p ?? 0; n++; } }); return n >= 3 ? s / n : null; };

export function nemesisOf(m: string, starts: Start[], games: Map<string, Game>, nfl: Map<string, NflFile>, leftAt: (pid: string) => { season: string; week: number } | null): Nemesis[] {
  const by = new Map<string, Start[]>(), me = (p: string[]) => p.join('+') === m;
  for (const s of starts) if (me(s.vsPeople) && !me(s.byPeople)) by.set(s.pid, [...(by.get(s.pid) ?? []), s]);
  const out: Nemesis[] = [];
  for (const [pid, ss] of by) {
    const meets = ss.map((s): Meet => {
      const g = games.get(s.gameId)!, mine = me(g.a.people) ? g.a : g.b, opp = mine === g.a ? g.b : g.a, won = mine.points === opp.points ? null : mine.points > opp.points, margin = r1(Math.abs(mine.points - opp.points)), norm = normalOf(nfl, pid, s.season, s.week), extra = norm == null ? 0 : s.pts - norm;
      const lost = won === false, final = /championship/i.test(g.label ?? '') && !/semi/i.test(g.label ?? '');
      return { to: gameHref(g), season: s.season, week: s.week, type: s.type, label: s.type === 'regular' ? `Week ${s.week}` : `${g.label ?? 'Playoffs'}`, by: s.byPeople.join('+'), pts: r1(s.pts), norm: norm == null ? null : r1(norm), won, margin, decided: lost && extra > margin, out: lost && s.type === 'playoff', final: lost && s.type === 'playoff' && final };
    }).sort((a, b) => a.season.localeCompare(b.season) || a.week - b.week);
    const n = meets.length, known = meets.filter((x) => x.norm != null), over = known.length ? known.reduce((s, x) => s + x.pts - x.norm!, 0) / known.length : 0, l = meets.filter((x) => x.won === false).length, gone = leftAt(pid), after = gone ? meets.filter((x) => x.season > gone.season || (x.season === gone.season && x.week >= gone.week)) : [];
    const po = meets.filter((x) => x.type === 'playoff'), poOver = po.reduce((s, x) => s + Math.max(0, x.pts - (x.norm ?? x.pts)), 0), decided = meets.filter((x) => x.decided).length, outs = new Set(meets.filter((x) => x.out).map((x) => x.to)).size, finals = new Set(meets.filter((x) => x.final).map((x) => x.to)).size, up = known.filter((x) => x.pts > x.norm!).length;
    const parts: Nemesis['parts'] = [Math.max(0, Math.min(30, (over * known.length) / (known.length + 3) * 4)), Math.min(25, decided * 8), Math.min(25, outs * 9 + finals * 6 + poOver * 0.3), known.length ? 10 * (up / known.length) * (known.length / (known.length + 3)) : 0, Math.min(10, n * 0.6 + l * 0.6)].map((x) => Math.round(x)) as Nemesis['parts'];
    out.push({ pid, n, pts: r1(meets.reduce((s, x) => s + x.pts, 0)), avg: r1(meets.reduce((s, x) => s + x.pts, 0) / n), norm: known.length ? r1(known.reduce((s, x) => s + x.norm!, 0) / known.length) : null, over: r1(over), best: Math.max(...meets.map((x) => x.pts)), worst: Math.min(...meets.map((x) => x.pts)), w: meets.filter((x) => x.won).length, l, decided, close: meets.filter((x) => x.won === false && x.margin < 10).length, po: po.length, poPts: r1(po.reduce((s, x) => s + x.pts, 0)), outs, finals, owners: [...new Set(meets.map((x) => x.by))], beat: [...new Set(meets.filter((x) => x.won === false).map((x) => x.by))], former: !!gone, since: after.length ? { n: after.length, l: after.filter((x) => x.won === false).length, pts: r1(after.reduce((s, x) => s + x.pts, 0)) } : null, score: Math.round(parts.reduce((a, b) => a + b, 0) * sure(n)), parts, meets });
  }
  return out.sort((a, b) => b.score - a.score || b.pts - a.pts);
}

/** One player for each kind of nemesis, where someone really fits. */
export function rolesFor(list: Nemesis[]): Partial<Record<Role, string>> {
  const top = (f: (x: Nemesis) => number, min: number) => { const o = [...list].sort((a, b) => f(b) - f(a) || b.score - a.score)[0]; return o && f(o) >= min ? o.pid : undefined; }, over = (x: Nemesis) => x.meets.filter((y) => y.type === 'playoff').reduce((s, y) => s + (y.pts - (y.norm ?? y.pts)), 0);
  const o: Partial<Record<Role, string | undefined>> = {
    executioner: top((x) => x.outs + x.finals * 0.1, 1), postseason: top((x) => (x.outs ? over(x) : 0), 5), heartbreaker: top((x) => x.close + x.decided * 0.1, 2), boogeyman: top((x) => (x.n >= 4 ? x.over : 0), 3),
    mercenary: top((x) => (x.beat.length >= 2 ? x.beat.length * 10 + x.l : 0), 20), betrayer: top((x) => (x.since ? x.since.l * 10 + x.since.pts / 10 : 0), 11), sleeper: top((x) => (x.n >= 3 && x.norm != null && x.norm < 11 ? x.over : 0), 4),
  };
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v)) as Partial<Record<Role, string>>;
}

export function nemeses(games: Game[], raw: Record<string, { raw: Record<number, SMatchup[]> }>, nfl: Map<string, NflFile>, managers: string[], leftAt: (m: string, pid: string) => { season: string; week: number } | null): NemesisTeam[] {
  const starts = allStarts(games, raw), gm = new Map(games.map((g) => [g.id, g]));
  return managers.map((m) => { const list = nemesisOf(m, starts, gm, nfl, (p) => leftAt(m, p)); return { m, list, roles: rolesFor(list) }; });
}
/** Worth a warning before a game: real history against this manager, not one hot day. */
export const isNemesis = (x: Nemesis) => x.score >= 30 && (x.n >= 3 || x.outs > 0);

/** Small enough to ship: each manager's top nemeses with every meeting, everyone holding a title, and the ten who have simply scored the most. */
export interface NemesisFile { v: 1; built: string; week: { season: string; week: number }; teams: { m: string; roles: NemesisTeam['roles']; list: Nemesis[]; most: { pid: string; n: number; pts: number; avg: number; l: number }[] }[] }
export function trimNemeses(t: NemesisTeam[], keep = 20): NemesisFile['teams'] {
  return t.map((x) => { const held = new Set(Object.values(x.roles)), list = x.list.filter((y, i) => i < keep || held.has(y.pid) || (isNemesis(y) && i < 40)); return { m: x.m, roles: x.roles, list, most: [...x.list].sort((a, b) => b.pts - a.pts).slice(0, 10).map((y) => ({ pid: y.pid, n: y.n, pts: y.pts, avg: y.avg, l: y.l })) }; });
}
