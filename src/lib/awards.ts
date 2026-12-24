// The eight B2 season awards, ranked (top 5 each, ties kept). Every award except Playoff MVP and Trade Maker
// counts the regular season only: playoff and consolation weeks never add to a player's or team's total.
import { isKDef } from './kdef';
import type { Game, SeasonData } from './model';
import { production, type MoveEvent, type WeekRoster } from './moves';
import { ranked } from './ties';

export interface Ranked<T> { x: T; v: number; rank: number }
export interface TeamReg { rosterId: number; wins: number; losses: number; ties: number; pf: number; pa: number; games: number }

/** Regular-season record and points for each roster, from final regular-season games. */
export function regularTotals(games: Game[], season: string): Map<number, TeamReg> {
  const m = new Map<number, TeamReg>();
  for (const g of games) {
    if (g.season !== season || g.type !== 'regular' || !g.final) continue;
    for (const [me, op] of [[g.a, g.b], [g.b, g.a]] as const) {
      const t = m.get(me.rosterId) ?? { rosterId: me.rosterId, wins: 0, losses: 0, ties: 0, pf: 0, pa: 0, games: 0 };
      t.pf += me.points; t.pa += op.points; t.games++;
      if (me.points > op.points) t.wins++; else if (me.points < op.points) t.losses++; else t.ties++;
      m.set(me.rosterId, t);
    }
  }
  return m;
}

export interface PlayerAward { pid: string; pts: number; team: number }
export interface AwardInput {
  season: string; sd: SeasonData; prev?: SeasonData; games: Game[]; regW: number;
  wr: WeekRoster[]; events: MoveEvent[]; hasPP: boolean; isRookie: (pid: string) => boolean; n?: number;
  /** A player's position, so kickers and defenses can be left out of Free Agent Acquisition. */
  posOf?: (pid: string) => string | undefined;
  /** Today's trade value of a player or pick: the Trade Maker tie-breaker. Leave it out and ties stay ties. */
  tradeValue?: (asset: string) => number | null;
}
/** Kickers and defenses don't count for Free Agent Acquisition (league member's call, Dec 2026): any one you pick up
 *  is all but guaranteed points. A Sleeper defense's id is its team code, so it is caught even with no position. */
export const faEligible = (pid: string, pos?: string) => !isKDef(pid, pos);
export function seasonAwards({ season, sd, prev, games, regW, wr, events, hasPP, isRookie, posOf, tradeValue, n = 5 }: AwardInput) {
  const sw = wr.filter((w) => w.season === season);
  const players = (keep: (w: WeekRoster) => boolean) => {
    const m = new Map<string, { pts: number; by: Map<number, number> }>();
    for (const w of sw) if (keep(w)) for (const pid of w.players) { const e = m.get(pid) ?? { pts: 0, by: new Map() }; const p = w.pp[pid] ?? 0; e.pts += p; e.by.set(w.roster, (e.by.get(w.roster) ?? 0) + p); m.set(pid, e); }
    return [...m].map(([pid, e]) => ({ pid, pts: e.pts, team: [...e.by].sort((a, b) => b[1] - a[1])[0][0] }));
  };
  const mvp = hasPP ? ranked(players((w) => w.week <= regW), (p) => p.pts, n) : [];
  // Playoff MVP: only weeks in which that roster played a championship-bracket game (not consolation games).
  const inPO = new Set(games.filter((g) => g.season === season && g.type === 'playoff').flatMap((g) => g.weeks.flatMap((wk) => [`${wk}:${g.a.rosterId}`, `${wk}:${g.b.rosterId}`])));
  const playoffMvp = hasPP ? ranked(players((w) => w.week > regW && inPO.has(`${w.week}:${w.roster}`)), (p) => p.pts, n) : [];

  const reg = regularTotals(games, season);
  const teamRows = sd.teams.map((t) => { const r = reg.get(t.rosterId); return { t, pf: r ? r.pf : t.pf, pa: r ? r.pa : t.pa, wins: r ? r.wins : t.wins }; });
  const moty = ranked(teamRows, (x) => x.pf, n);
  const unlucky = ranked(teamRows, (x) => x.pa, n);

  const prevReg = prev ? regularTotals(games, prev.season) : null;
  const imp = prev ? teamRows.map((x) => { const p = prev.teams.find((y) => y.people.join() === x.t.people.join()); if (!p) return null; const pr = prevReg?.get(p.rosterId); return { ...x, dw: x.wins - (pr ? pr.wins : p.wins), dpf: x.pf - (pr ? pr.pf : p.pf) }; }).filter((x): x is NonNullable<typeof x> => !!x) : [];
  // wins first, then points: a points gap can never outrank a whole win
  const improved = ranked(imp, (x) => x.dw * 1e6 + x.dpf, n);

  // Trade Maker: the number of trades decides it. Teams level on trades are split by the value that changed hands in
  // them (everything the team sent and got, at today's trade values): a whole trade always outranks any amount of value.
  const tc = new Map<number, number>(), tv = new Map<number, number>();
  events.filter((e) => e.season === season && e.kind === 'trade').forEach((e) => {
    new Set(e.legs.flatMap((l) => [l.from, l.to]).filter((x): x is number => x != null)).forEach((r) => tc.set(r, (tc.get(r) ?? 0) + 1));
    if (tradeValue) for (const l of e.legs) { const v = tradeValue(l.asset) ?? 0; for (const r of [l.from, l.to]) if (r != null) tv.set(r, (tv.get(r) ?? 0) + v); }
  });
  const tradeMaker = ranked([...tc].map(([rosterId, trades]) => ({ rosterId, trades, value: tradeValue ? Math.round(tv.get(rosterId) ?? 0) : null })), (x) => x.trades * 1e9 + (x.value ?? 0), n);

  const until = { season, leg: regW, ts: 0 };
  const adds = events.filter((e) => e.season === season && (e.kind === 'waiver' || e.kind === 'free_agent') && e.leg <= regW).flatMap((e) => e.legs.filter((l) => l.to != null && l.from == null && l.asset.startsWith('player:')).map((l) => ({ e, pid: l.asset.slice(7), team: l.to! }))).filter((x) => faEligible(x.pid, posOf?.(x.pid)));
  // league formula (Dec 2026): starting-lineup points through the regular season
  const freeAgent = hasPP ? ranked(adds.map((x) => ({ ...x, pts: production(wr, x.pid, x.team, x.e, until).started })), (x) => x.pts, n) : [];
  const rookiePicks = events.filter((e) => e.kind === 'draft' && e.season === season && e.legs[0]?.to != null && isRookie(e.legs[0].asset.slice(7)));
  const rookie = hasPP ? ranked(rookiePicks.map((e) => ({ e, pid: e.legs[0].asset.slice(7), team: e.legs[0].to!, pts: production(wr, e.legs[0].asset.slice(7), e.legs[0].to!, e, until).started })), (x) => x.pts, n) : [];

  return { mvp, playoffMvp, moty, unlucky, improved, tradeMaker, freeAgent, rookie, rookiePicks: rookiePicks.length, reg };
}
