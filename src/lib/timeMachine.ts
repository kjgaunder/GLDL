// GLDL Time Machine: what the league looked like at a point in time, using only what was known then.
// Every piece is labeled: verified (as Sleeper recorded it), reconstructed (worked out from recorded moves and
// games), estimated, or unavailable.
import type { Game, SeasonData } from './model';
import type { MoveEvent, WeekRoster } from './moves';
import type { SGame } from './sleeper';

export type Src = 'verified' | 'reconstructed' | 'estimated' | 'unavailable';
export interface Point { season: string; week: number; edge: 'start' | 'end' } // week 0 = before Week 1

/** Games known at a point: before the week (start) or through it (end). */
export const knownGames = (games: Game[], p: Point) => games.filter((g) => g.season === p.season && g.final && (p.edge === 'end' ? g.weeks[g.weeks.length - 1] <= p.week : g.weeks[g.weeks.length - 1] < p.week));
/** Moves known at a point (offseason moves before Week 1 count for week 0). */
export const knownMoves = (events: MoveEvent[], p: Point) => events.filter((e) => e.season < p.season || (e.season === p.season && (p.edge === 'end' ? e.leg <= p.week : e.leg < p.week || (p.week === 0 && e.leg === 0))));
export const isFuture = (e: MoveEvent, p: Point) => !knownMoves([e], p).length;

/** The NFL week a calendar date falls in for a season (0 before the first game). */
export function weekForDate(sched: SGame[], date: string): number {
  const firsts = new Map<number, string>(); for (const g of sched) { const d = (g.date ?? '').slice(0, 10); if (d && (!firsts.has(g.week) || d < firsts.get(g.week)!)) firsts.set(g.week, d); }
  let wk = 0; for (const [w, d] of firsts) if (d <= date && w > wk) wk = w;
  return wk;
}

/** A roster at a point: the recorded lineup that week (verified), or the last recorded week plus later moves (reconstructed). */
export function rosterAt(wr: WeekRoster[], events: MoveEvent[], roster: number, p: Point): { players: string[]; starters: string[]; src: Src; base: string } | null {
  const exact = wr.find((w) => w.season === p.season && w.week === p.week && w.roster === roster);
  if (exact && p.week > 0) return { players: exact.players, starters: exact.starters, src: 'verified', base: `${p.season} Week ${p.week}` };
  const before = wr.filter((w) => w.roster === roster && (w.season < p.season || (w.season === p.season && w.week < Math.max(1, p.week)))).sort((a, b) => b.season.localeCompare(a.season) || b.week - a.week)[0];
  if (!before) return null;
  const set = new Set(before.players);
  for (const e of knownMoves(events, p)) {
    if (e.season < before.season || (e.season === before.season && e.leg <= before.week)) continue;
    for (const l of e.legs) if (l.asset.startsWith('player:')) { const pid = l.asset.slice(7); if (l.from === roster) set.delete(pid); if (l.to === roster) set.add(pid); }
  }
  return { players: [...set], starters: [], src: 'reconstructed', base: `${before.season} Week ${before.week} plus later moves` };
}

/** Who owned each future draft pick at a point (default owner, then every trade known by then). */
export function picksAt(events: MoveEvent[], p: Point, teams: number[], rounds: number, drafted: Set<string>): Map<string, number> {
  const own = new Map<string, number>();
  const first = Number(p.season) + (p.week > 0 ? 1 : 0);
  for (let y = first; y < first + 3; y++) for (let r = 1; r <= rounds; r++) for (const t of teams) { const a = `pick:${y}:${r}:${t}`; if (!drafted.has(a)) own.set(a, t); }
  for (const e of knownMoves(events, p)) if (e.kind === 'trade') for (const l of e.legs) if (own.has(l.asset) && l.to != null) own.set(l.asset, l.to);
  return own;
}

export interface Leader { pid: string; pts: number; roster: number }
/** GLDL scoring leaders through a point (points on any roster, from weekly lineups). */
export function leadersAt(wr: WeekRoster[], p: Point): Leader[] {
  const m = new Map<string, Leader>();
  for (const w of wr) if (w.season === p.season && (p.edge === 'end' ? w.week <= p.week : w.week < p.week)) for (const pid of w.players) { const x = m.get(pid) ?? { pid, pts: 0, roster: w.roster }; x.pts += w.pp[pid] ?? 0; x.roster = w.roster; m.set(pid, x); }
  return [...m.values()].sort((a, b) => b.pts - a.pts);
}

/** League records set by a point in time (all seasons up to then). */
export function recordsAt(games: Game[], p: Point) {
  const known = games.filter((g) => g.final && g.weeks.length === 1 && (g.season < p.season || (g.season === p.season && (p.edge === 'end' ? g.weeks[0] <= p.week : g.weeks[0] < p.week))));
  const sides = known.flatMap((g) => [{ g, s: g.a, o: g.b }, { g, s: g.b, o: g.a }]);
  const top = [...sides].sort((a, b) => b.s.points - a.s.points)[0];
  const low = [...sides].filter((x) => x.s.points > 0).sort((a, b) => a.s.points - b.s.points)[0];
  const blow = [...sides].sort((a, b) => b.s.points - b.o.points - (a.s.points - a.o.points))[0];
  const close = [...sides].filter((x) => x.s.points > x.o.points).sort((a, b) => a.s.points - a.o.points - (b.s.points - b.o.points))[0];
  return { top, low, blow, close };
}

/** All-play record and points through a point (a simple power ranking that uses no future games). */
export function powerAt(sd: SeasonData, games: Game[]) {
  const reg = games.filter((g) => g.type === 'regular');
  const weeks = [...new Set(reg.map((g) => g.weeks[0]))];
  return sd.teams.map((t) => {
    let w = 0, l = 0, pf = 0, n = 0;
    for (const wk of weeks) { const sc = reg.filter((g) => g.weeks[0] === wk).flatMap((g) => [g.a, g.b]); const me = sc.find((s) => s.key === t.key); if (!me) continue; pf += me.points; n++; for (const o of sc) if (o.key !== t.key) { if (me.points > o.points) w++; else if (me.points < o.points) l++; } }
    return { t, ap: w + l ? w / (w + l) : 0, pf, ppg: n ? pf / n : 0 };
  }).sort((a, b) => b.ap - a.ap || b.pf - a.pf);
}
