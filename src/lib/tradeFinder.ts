// Team needs and trade-package search. Pure functions so they can be tested; pages pass in values.
// Values are the site's estimates; packages are conversation starters, not verdicts.

import { optimalLineup, SLOT_ELIGIBLE } from './analytics';

export interface FAsset { id: string; label: string; value: number; kind: 'player' | 'pick'; pos?: string; win?: number; ppg?: number }

/**
 * How deep each position group is measured when ranking team strength and needs. A rule of thumb, not the
 * lineup: GLDL starts 9 on offense (QB, RB, WR, TE, 4 Flex, Superflex), so the lineup itself uses bestLineup.
 */
export const NEED_SLOTS: Record<string, number> = { QB: 2, RB: 3, WR: 4, TE: 2 };

/** GLDL's starting lineup since 2025: QB, RB, WR, TE, four Flex, Superflex, K, DEF. Pages pass the league's own slots when loaded. */
export const GLDL_SLOTS = ['QB', 'RB', 'WR', 'TE', 'FLEX', 'FLEX', 'FLEX', 'FLEX', 'SUPER_FLEX', 'K', 'DEF'];
const SLOT_WORD: Record<string, string> = { FLEX: 'Flex', SUPER_FLEX: 'Superflex', WRRB_FLEX: 'RB/WR flex', REC_FLEX: 'WR/TE flex' };
export const slotName = (s: string) => SLOT_WORD[s] ?? s;
/** "QB, RB, WR, TE, 4 Flex, Superflex, K and DEF" */
export function slotList(slots: string[]) {
  const order: string[] = []; const n = new Map<string, number>();
  for (const s of slots) { if (!n.has(s)) order.push(s); n.set(s, (n.get(s) ?? 0) + 1); }
  const parts = order.map((s) => `${n.get(s)! > 1 ? `${n.get(s)} ` : ''}${slotName(s)}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts.join('');
}
export type PpgInfo = (id: string) => { pos?: string; ppg: number } | undefined;
export interface BestLineup { total: number; spots: { slot: string; id: string; ppg: number }[]; ids: Set<string> }

/**
 * The best legal lineup these players make, by points per game, in the league's real starting slots
 * (flex spots go to whoever scores more, whatever the position). Players without a position are left out.
 */
export function bestLineup(ids: string[], info: PpgInfo, slots: string[] = GLDL_SLOTS): BestLineup {
  const players = [...new Set(ids)].flatMap((id) => { const v = info(id); return v?.pos ? [{ id, positions: [v.pos], points: v.ppg }] : []; });
  const r = optimalLineup(players, slots.length ? slots : GLDL_SLOTS);
  const spots = r.lineup.filter((l) => l.id).map((l) => ({ slot: l.slot, id: l.id!, ppg: l.points }));
  return { total: r.total, spots, ids: new Set(spots.map((s) => s.id)) };
}

/** The players from this list who'd be in the best lineup. */
export function startersOf(list: FAsset[], slots: string[] = GLDL_SLOTS): Set<string> {
  const by = new Map(list.filter((a) => a.kind === 'player').map((a) => [a.id, a]));
  return bestLineup([...by.keys()], (id) => { const a = by.get(id)!; return { pos: a.pos, ppg: a.ppg ?? 0 }; }, slots).ids;
}

/** Points per game of the best lineup these players make. */
export const lineupPpg = (ids: string[], info: PpgInfo, slots: string[] = GLDL_SLOTS) => bestLineup(ids, info, slots).total;

/**
 * What a trade does to one team's lineup: for each incoming player, the spot he'd take and who he'd push out,
 * or that he'd sit; and the change in lineup points per game. Plain sentences so suggestions can be checked.
 */
export function lineupFit(beforeIds: string[], outIds: string[], inIds: string[], info: PpgInfo, name: (id: string) => string, slots: string[] = GLDL_SLOTS) {
  const before = bestLineup(beforeIds, info, slots);
  const after = bestLineup([...beforeIds.filter((x) => !outIds.includes(x)), ...inIds], info, slots);
  const pushed = before.spots.filter((s) => !after.ids.has(s.id) && !outIds.includes(s.id));
  const pg = (x: number) => x.toFixed(1);
  const lines = inIds.filter((id) => info(id)?.pos).map((id) => {
    const spot = after.spots.find((s) => s.id === id);
    const { pos, ppg } = info(id)!;
    if (!spot) {
      // the lowest-scoring starter in any spot he's allowed in: he'd have to beat this player to start
      const low = after.spots.filter((s) => (SLOT_ELIGIBLE[s.slot] ?? [s.slot]).includes(pos!)).sort((a, b) => a.ppg - b.ppg)[0];
      return { id, starts: false, text: low ? `${name(id)} would sit: the lowest starter he could replace, ${name(low.id)}, scores ${pg(low.ppg)} a game to his ${pg(ppg)}.` : `${name(id)} would sit.` };
    }
    return { id, starts: true, slot: spot.slot, text: `${name(id)} would start at ${slotName(spot.slot)} (${pg(ppg)} a game).` };
  });
  return { before: before.total, after: after.total, change: after.total - before.total, lines, pushed: pushed.map((s) => s.id) };
}

export interface PosStrength { pos: string; score: number; rank: number; leagueAvg: number }

/** Starter strength at each position for every team (sum of the best N win-now ratings), ranked 1 = best. */
export function teamStrengths(teams: Map<number, FAsset[]>): Map<number, PosStrength[]> {
  const raw = new Map<number, Record<string, number>>();
  for (const [rid, list] of teams) {
    const r: Record<string, number> = {};
    for (const [pos, n] of Object.entries(NEED_SLOTS)) r[pos] = list.filter((a) => a.kind === 'player' && a.pos === pos).map((a) => a.win ?? 0).sort((x, y) => y - x).slice(0, n).reduce((s, v) => s + v, 0);
    raw.set(rid, r);
  }
  const out = new Map<number, PosStrength[]>();
  for (const [rid, r] of raw) out.set(rid, Object.keys(NEED_SLOTS).map((pos) => {
    const all = [...raw.values()].map((x) => x[pos]);
    return { pos, score: r[pos], rank: all.filter((v) => v > r[pos]).length + 1, leagueAvg: all.reduce((s, v) => s + v, 0) / all.length };
  }));
  return out;
}

/** Positions where a team ranks in the bottom half, weakest first. */
export const needsOf = (s: PosStrength[] | undefined, teams: number) => (s ?? []).filter((x) => x.rank > teams / 2).sort((a, b) => b.rank - a.rank).map((x) => x.pos);

export interface Package { assets: FAsset[]; value: number; diff: number }

/**
 * Packages of 1–3 of my assets worth about `target` (within -5% to +12%), using `combine` for how packages add
 * up (several smaller pieces are worth less than their sum). Fewer pieces and pieces the other team needs rank first.
 */
export function findPackages(target: number, mine: FAsset[], combine: (vals: number[]) => number, opts: { needs?: string[]; max?: number; exclude?: Set<string> } = {}): Package[] {
  const pool = mine.filter((a) => a.value > target * 0.08 && a.value < target * 1.12 && !opts.exclude?.has(a.id)).sort((a, b) => b.value - a.value).slice(0, 40);
  const lo = target * 0.95, hi = target * 1.12;
  const found: (Package & { score: number })[] = [];
  const consider = (xs: FAsset[]) => {
    const v = combine(xs.map((x) => x.value));
    if (v < lo || v > hi) return;
    const needHit = xs.filter((x) => x.pos && opts.needs?.includes(x.pos)).length;
    found.push({ assets: xs, value: v, diff: v - target, score: Math.abs(v - target) / target + (xs.length - 1) * 0.04 - needHit * 0.03 });
  };
  for (let i = 0; i < pool.length; i++) {
    consider([pool[i]]);
    for (let j = i + 1; j < pool.length; j++) {
      consider([pool[i], pool[j]]);
      for (let k = j + 1; k < pool.length; k++) consider([pool[i], pool[j], pool[k]]);
    }
  }
  found.sort((a, b) => a.score - b.score);
  // keep packages that don't all lean on the same headline piece
  const out: Package[] = []; const lead = new Map<string, number>();
  for (const f of found) {
    const top = f.assets[0].id;
    if ((lead.get(top) ?? 0) >= 2) continue;
    lead.set(top, (lead.get(top) ?? 0) + 1);
    out.push({ assets: f.assets, value: f.value, diff: f.diff });
    if (out.length >= (opts.max ?? 3)) break;
  }
  return out;
}
