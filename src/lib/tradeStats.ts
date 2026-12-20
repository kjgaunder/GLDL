// One definition of "what a side got out of a trade", used by the trades list, leaderboards and trade pages.
// Each asset node is counted once, for the team that held it, for the time it held it. A pick counts through
// the player drafted with it, never both. Follow-up trades by the same team stay with that team; assets that
// leave the team stop counting for it.
import { flatten, isPick, nodeProduction, type MoveEvent, type TreeNode, type WeekRoster } from './moves';

export interface SideReturn { roster: number; started: number; total: number; held: number; pending: number; assets: string[]; gave: string[]; nodes: TreeNode[] }

export function sideReturns(tt: { sides: { roster: number; received: TreeNode[]; gave: string[] }[] }, wr: WeekRoster[]): SideReturn[] {
  return tt.sides.map((s) => {
    const nodes = s.received.flatMap((n) => flatten(n)).filter((n) => n.holder === s.roster);
    const seen = new Set<string>();
    let started = 0, total = 0;
    for (const n of nodes) {
      const k = `${n.asset}|${n.since.ts}`; if (seen.has(k)) continue; seen.add(k);
      const p = nodeProduction(wr, n); if (p) { started += p.started; total += p.total; }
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
