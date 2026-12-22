// The Butterfly Effect: follow one move forward (every asset, every later trade, picks that became players,
// where it all is now), and estimate what removing it would have changed. Later moves that used those assets
// become "uncertain branches": nobody can know what those managers would have done instead.
import { flatten, follow, tradeTree, type MoveEvent, type TreeCtx, type TreeNode, type WeekRoster } from './moves';

export interface Effect { event: MoveEvent; roots: { roster: number; gave: string[]; nodes: TreeNode[] }[]; all: TreeNode[]; depth: number; franchises: Set<number>; branches: MoveEvent[]; held: TreeNode[]; chainLen: number }

const depthOf = (n: TreeNode): number => (n.outcome.kind === 'traded' ? 1 + Math.max(0, ...n.outcome.received.map(depthOf)) : n.outcome.kind === 'drafted' ? 1 + depthOf(n.outcome.player) : 0);

/** The tree for a trade, or the single asset path for a draft pick, pickup or release. */
export function effectOf(ctx: TreeCtx, e: MoveEvent): Effect | null {
  let roots: Effect['roots'];
  if (e.kind === 'trade') { const t = tradeTree(ctx, e.id); if (!t) return null; roots = t.sides.map((s) => ({ roster: s.roster, gave: s.gave, nodes: s.received })); }
  else {
    const l = e.legs.find((x) => x.asset.startsWith('player:')); if (!l) return null;
    if (l.to != null) roots = [{ roster: l.to, gave: [], nodes: [follow(ctx, l.asset, l.to, e, new Set())] }];
    else {
      // a release: where the player went next
      const next = ctx.events.find((x) => (x.season > e.season || (x.season === e.season && x.ts > e.ts)) && x.legs.some((y) => y.asset === l.asset && y.to != null));
      roots = [{ roster: l.from!, gave: [l.asset], nodes: next ? [follow(ctx, l.asset, next.legs.find((y) => y.asset === l.asset)!.to!, next, new Set())] : [] }];
    }
  }
  const all = roots.flatMap((r) => r.nodes.flatMap((n) => flatten(n)));
  const branches = [...new Map(all.flatMap((n) => (n.outcome.kind === 'traded' || n.outcome.kind === 'drafted' ? [n.outcome.event] : [])).filter((x) => x.id !== e.id).map((x) => [x.id, x])).values()];
  return { event: e, roots, all, depth: Math.max(0, ...roots.flatMap((r) => r.nodes.map(depthOf))), franchises: new Set([...roots.map((r) => r.roster), ...all.map((n) => n.holder), ...branches.flatMap((b) => b.legs.flatMap((l) => [l.from, l.to]).filter((x): x is number => x != null))]), branches, held: all.filter((n) => n.outcome.kind === 'held'), chainLen: all.length };
}

/** Points a player scored in a week on any GLDL roster (from weekly lineups), or null if he wasn't on one. */
export function anyRosterPts(wr: WeekRoster[]) {
  const m = new Map<string, number>();
  for (const w of wr) for (const p of w.players) m.set(`${w.season}|${w.week}|${p}`, w.pp[p] ?? 0);
  return (season: string, week: number, pid: string) => m.get(`${season}|${week}|${pid}`) ?? null;
}
/** Starter points each roster got from a set of assets while holding them (for production along a chain). */
export function chainProduction(wr: WeekRoster[], nodes: TreeNode[]) {
  let tot = 0;
  for (const n of nodes) {
    if (!n.asset.startsWith('player:')) continue;
    const pid = n.asset.slice(7);
    const end = n.outcome.kind === 'traded' || n.outcome.kind === 'dropped' || n.outcome.kind === 'drafted' ? n.outcome.event : null;
    for (const w of wr) {
      if (w.roster !== n.holder || !w.starters.includes(pid)) continue;
      const after = w.season > n.since.season || (w.season === n.since.season && w.week >= n.since.leg);
      const before = !end || w.season < end.season || (w.season === end.season && w.week < end.leg);
      if (after && before) tot += w.pp[pid] ?? 0;
    }
  }
  return tot;
}
