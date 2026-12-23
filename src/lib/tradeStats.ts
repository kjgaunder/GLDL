// One definition of "what a side got out of a trade", used by the trades list, leaderboards and trade pages.
// Each asset node is counted once, for the team that held it, for the time it held it. A pick counts through
// the player drafted with it, never both. Follow-up trades by the same team stay with that team; assets that
// leave the team stop counting for it.
import { startedByWeek } from './tradeLenses';
import { flatten, isPick, nodeProduction, type MoveEvent, type TreeNode, type WeekRoster } from './moves';

export interface SideReturn { roster: number; started: number; total: number; held: number; pending: number; assets: string[]; gave: string[]; nodes: TreeNode[] }

export function sideReturns(tt: { sides: { roster: number; received: TreeNode[]; gave: string[] }[] }, wr: WeekRoster[]): SideReturn[] {
  return tt.sides.map((s) => {
    const nodes = s.received.flatMap((n) => flatten(n)).filter((n) => n.holder === s.roster);
    const seen = new Set<string>();
    let total = 0;
    const started = [...startedByWeek(wr, s.roster, nodes).values()].reduce((a, x) => a + x, 0); // the same count as the trade page's
    for (const n of nodes) {
      const k = `${n.asset}|${n.since.ts}`; if (seen.has(k)) continue; seen.add(k);
      const p = nodeProduction(wr, n); if (p) total += p.total;
    }
    const held = nodes.filter((n) => n.outcome.kind === 'held');
    const pending = held.filter((n) => isPick(n.asset)).length;
    return { roster: s.roster, started, total, held: held.length - pending, pending, assets: s.received.map((n) => n.asset), gave: s.gave, nodes };
  });
}

/** Points gap between the best and second-best side, for sorting. Describes; never names a winner. */
export const returnGap = (r: SideReturn[]) => { const s = [...r].sort((a, b) => b.started - a.started); return s.length > 1 ? s[0].started - s[1].started : 0; };

export interface PairCount { a: number; b: number; season: string; n: number }
/** How often each pair of rosters traded, per season (rosters are season-scoped). */
export function tradePartners(events: MoveEvent[]) {
  const m = new Map<string, PairCount>();
  for (const e of events) {
    if (e.kind !== 'trade') continue;
    const rs = [...new Set(e.legs.flatMap((l) => [l.from, l.to]).filter((x): x is number => x != null))].sort((x, y) => x - y);
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const k = `${e.season}|${rs[i]}|${rs[j]}`;
      const c = m.get(k) ?? { a: rs[i], b: rs[j], season: e.season, n: 0 }; c.n++; m.set(k, c);
    }
  }
  return [...m.values()];
}

/** One received item, explained plainly: what it scored for this team (directly, or as the player a pick became),
 *  what happened to it, and what the team still holds because of it. */
export interface ItemLine {
  asset: string; became: string | null; // the player a pick turned into
  points: number; started: number; weeks: number; starts: number; // with this team, directly (pick: through the drafted player)
  fate: 'held' | 'traded' | 'dropped' | 'pick' | 'unknown';
  fateEvent?: MoveEvent; flippedFor: string[]; // what came back when this team traded it on
  flipStarted: number; // lineup points this team later got from those flips
  stillHeld: string[]; // assets this team holds today because of this item
}
export function itemLines(side: { roster: number; received: TreeNode[] }, wr: WeekRoster[]): ItemLine[] {
  return side.received.map((n) => {
    let main = n, became: string | null = null;
    if (n.outcome.kind === 'drafted' && n.outcome.player.holder === side.roster) { main = n.outcome.player; became = main.asset; }
    const p = nodeProduction(wr, main);
    const o = main.outcome;
    const fate: ItemLine['fate'] = o.kind === 'held' ? (isPick(main.asset) ? 'pick' : 'held') : o.kind === 'traded' ? 'traded' : o.kind === 'dropped' ? 'dropped' : 'unknown';
    const later = o.kind === 'traded' ? o.received.flatMap((c) => flatten(c)).filter((x) => x.holder === side.roster) : [];
    const seen = new Set<string>(); let flipStarted = 0;
    for (const x of later) { const k = `${x.asset}|${x.since.ts}`; if (seen.has(k)) continue; seen.add(k); const q = nodeProduction(wr, x); if (q) flipStarted += q.started; }
    const stillHeld = flatten(main).filter((x) => x.holder === side.roster && x.outcome.kind === 'held').map((x) => x.asset);
    return { asset: n.asset, became, points: p?.total ?? 0, started: p?.started ?? 0, weeks: p?.weeks ?? 0, starts: p?.startedWeeks ?? 0, fate, fateEvent: o.kind === 'traded' || o.kind === 'dropped' ? o.event : undefined,
      flippedFor: o.kind === 'traded' ? o.received.map((c) => c.asset) : [], flipStarted, stillHeld: [...new Set(stillHeld)] };
  });
}
