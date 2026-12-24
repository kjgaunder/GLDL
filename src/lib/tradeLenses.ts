// Six ways to read one trade (audit, Dec 2026). Points so far and value today tell different stories, so each lens
// stands on its own and none of them is an overall verdict; the site never names a trade winner. A trade is
// Unresolved while unused draft picks are a quarter or more of either side's current value (league decision).
import { flatten, isPick, type MoveEvent, type TreeNode, type WeekRoster } from './moves';
import type { Game } from './model';
import { packageValue } from './dealValue';

export type LensKey = 'immediate' | 'realized' | 'value' | 'future' | 'competitive' | 'longterm';
export interface Lens { key: LensKey; label: string; purpose: string; unit: 'pts' | 'value' | 'wins'; by: { roster: number; v: number | null }[]; leader: number | null }
export interface TradeSide { roster: number; received: TreeNode[] }
export interface TradeEval { lenses: Lens[]; unresolved: boolean; picksOut: { roster: number; assets: string[]; value: number; share: number | null }[] }

/** A quarter of a side's current value in unused picks makes the trade Unresolved (league decision, Dec 2026). */
export const UNRESOLVED_SHARE = 0.25;
export const IMMEDIATE_WEEKS = 4;

const held = (s: TradeSide) => s.received.flatMap((n) => flatten(n)).filter((n) => n.holder === s.roster);
const uniq = (ns: TreeNode[]) => { const seen = new Set<string>(); return ns.filter((n) => { const k = `${n.asset}|${n.since.season}|${n.since.ts}`; if (seen.has(k)) return false; seen.add(k); return true; }); };
const endOf = (n: TreeNode) => (n.outcome.kind === 'traded' || n.outcome.kind === 'dropped' ? n.outcome.event : null);
const inWindow = (n: TreeNode, season: string, week: number) => {
  const after = season > n.since.season || (season === n.since.season && week >= n.since.leg);
  const end = endOf(n);
  const before = !end || season < end.season || (season === end.season && week <= end.leg); // the week he left counts if he was still in that lineup, as in moves.production
  return after && before;
};

/** Starter points per (season, week) a side got from a set of its nodes (each node for its own holding window). */
export function startedByWeek(wr: WeekRoster[], roster: number, nodes: TreeNode[]) {
  const out = new Map<string, number>(), done = new Set<string>();
  // a “loop” is a piece the tree has already followed somewhere else, with nothing to say when it left; it counts there
  const players = nodes.filter((n) => !isPick(n.asset) && n.outcome.kind !== 'loop');
  for (const w of wr) {
    if (w.roster !== roster) continue;
    for (const n of players) {
      const pid = n.asset.slice(7), k = `${w.season}|${w.week}`;
      if (!w.starters.includes(pid) || done.has(`${k}|${pid}`) || !inWindow(n, w.season, w.week)) continue;
      done.add(`${k}|${pid}`); // gone and back in one week is still one start
      out.set(k, (out.get(k) ?? 0) + (w.pp[pid] ?? 0));
    }
  }
  return out;
}

export function tradeLenses(inp: { e: MoveEvent; sides: TradeSide[]; wr: WeekRoster[]; games: Game[]; valueNow: (asset: string) => number | null; developing: (pid: string) => boolean }): TradeEval {
  const { e, sides, wr, games } = inp;
  const startWeek = Math.max(1, e.leg || 1);
  const leader = (by: { roster: number; v: number | null }[], min: number) => {
    const xs = by.filter((x) => x.v != null).sort((a, b) => b.v! - a.v!);
    return xs.length > 1 && xs[0].v! - xs[1].v! >= min ? xs[0].roster : null;
  };
  const per = sides.map((s) => {
    const all = uniq(held(s));
    const direct = uniq(s.received.map((n) => (n.outcome.kind === 'drafted' && n.outcome.player.holder === s.roster ? n.outcome.player : n)));
    const tree = startedByWeek(wr, s.roster, all), first = startedByWeek(wr, s.roster, direct);
    const sum = (m: Map<string, number>, keep: (season: string, week: number) => boolean = () => true) => [...m].reduce((t, [k, v]) => { const [se, w] = k.split('|'); return keep(se, Number(w)) ? t + v : t; }, 0);
    const immediate = sum(first, (se, w) => se === e.season && w >= startWeek && w < startWeek + IMMEDIATE_WEEKS);
    const stillHeld = all.filter((n) => n.outcome.kind === 'held');
    const vals = stillHeld.map((n) => ({ n, v: inp.valueNow(n.asset) }));
    const known = vals.some((x) => x.v != null);
    const none = stillHeld.length ? null : 0; // nothing left from the deal is a real zero, not a missing number
    const plain = vals.reduce((t, x) => t + (x.v ?? 0), 0), value = known ? plain : none; // made a package total below, once the best asset in the whole deal is known
    const picks = vals.filter((x) => isPick(x.n.asset));
    const pickValue = picks.reduce((t, x) => t + (x.v ?? 0), 0);
    const future = known ? vals.filter((x) => isPick(x.n.asset) || inp.developing(x.n.asset.slice(7))).reduce((t, x) => t + (x.v ?? 0), 0) : none;
    // games decided: wins where the players from this deal outscored the winning margin
    let decided = 0;
    for (const [k, pts] of tree) {
      const [se, w] = k.split('|'); const week = Number(w);
      for (const g of games) {
        if (!g.final || g.season !== se || g.weeks.length !== 1 || g.weeks[0] !== week) continue;
        const me = g.a.rosterId === s.roster ? g.a : g.b.rosterId === s.roster ? g.b : null; if (!me) continue;
        const op = me === g.a ? g.b : g.a;
        if (me.points > op.points && pts > me.points - op.points) decided++;
      }
    }
    return { roster: s.roster, immediate, realized: sum(first), longterm: sum(tree), value, future, decided, picks: picks.map((x) => x.n.asset), pickValue, plain, each: vals.map((x) => x.v ?? 0) };
  });
  // 4.4: what a side still holds is counted as a package (lib/dealValue), not a straight sum, so a pile of small
  // pieces no longer outweighs a star. The young-player part keeps its share of the total.
  const best = Math.max(0, ...per.flatMap((x) => x.each));
  for (const x of per) if (x.value != null && x.plain > 0) { const pk = Math.round(packageValue(x.each, best)); x.future = x.future == null ? null : Math.round(pk * (x.future / x.plain)); x.pickValue = pk * (x.pickValue / x.plain); x.value = pk; }
  const lens = (key: LensKey, label: string, purpose: string, unit: Lens['unit'], f: (x: typeof per[number]) => number | null, min: number): Lens => {
    const by = per.map((x) => ({ roster: x.roster, v: f(x) }));
    return { key, label, purpose, unit, by, leader: leader(by, min) };
  };
  const lenses: Lens[] = [
    lens('immediate', 'Immediate impact', `Lineup points in the first ${IMMEDIATE_WEEKS} weeks after the trade`, 'pts', (x) => x.immediate, 1),
    lens('realized', 'Realized production', 'Lineup points from the players received (a pick counts through the player taken)', 'pts', (x) => x.realized, 1),
    lens('value', 'Current asset value', 'What everything still held because of the deal counts for in a trade today (estimate; a package total, not a straight sum)', 'value', (x) => x.value, 100),
    lens('future', 'Future potential', 'Value of unused draft picks and first- or second-year players still held (estimate)', 'value', (x) => x.future, 100),
    lens('competitive', 'Competitive impact', 'Wins where the players from this deal outscored the winning margin', 'wins', (x) => x.decided, 1),
    lens('longterm', 'Long-term outcome', 'Lineup points from the whole trade tree, follow-up trades included', 'pts', (x) => x.longterm, 1),
  ];
  // share = unused picks' value over everything that side still holds from the deal; null when it can't be measured
  const picksOut = per.filter((x) => x.picks.length).map((x) => ({ roster: x.roster, assets: x.picks, value: x.pickValue, share: x.value && x.pickValue > 0 ? x.pickValue / x.value : null }));
  // a share that can't be measured keeps the trade open rather than guessing it's settled
  const unresolved = picksOut.some((p) => p.share == null || p.share >= UNRESOLVED_SHARE);
  return { lenses, unresolved, picksOut };
}
