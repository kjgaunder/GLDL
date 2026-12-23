// GLDL value model. An estimate, never an official number.
//  Player value = points above replacement per game (GLDL scoring, this season blended with last)
//                 × 17 games × an age curve by position.
//  Replacement level comes from how many players GLDL actually starts at each position.
//  Players with little NFL production are placed by Sleeper's search rank against established players.
//  Pick value = what GLDL's own past picks at that spot have turned into (today's value), discounted by year.
import type { SPlayer, SStatLine } from './sleeper';
import type { MoveEvent } from './moves';
import { parsePick } from './moves';
import { runValuation, type Confidence, type Valuation } from './valuation';

export const VPOS = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'] as const;
export type VPos = typeof VPOS[number];

/** Starters per position league-wide, from roster slots. Flex spots are split by how flex spots usually get filled. */
export function demand(slots: string[], teams: number): Record<VPos, number> {
  const d: Record<VPos, number> = { QB: 0, RB: 0, WR: 0, TE: 0, K: 0, DEF: 0 };
  for (const s of slots) {
    if (s in d) d[s as VPos] += 1;
    else if (s === 'FLEX') { d.RB += 0.4; d.WR += 0.45; d.TE += 0.15; }
    else if (s === 'SUPER_FLEX') { d.QB += 0.9; d.RB += 0.04; d.WR += 0.05; d.TE += 0.01; }
    else if (s === 'REC_FLEX') { d.WR += 0.75; d.TE += 0.25; }
    else if (s === 'WRRB_FLEX') { d.WR += 0.5; d.RB += 0.5; }
  }
  for (const k of VPOS) d[k] = Math.max(1, Math.round(d[k] * teams));
  return d;
}

/** Share of today's value a player keeps for a dynasty team, by position and age. */
export function ageFactor(pos: string, age?: number) {
  if (age == null || pos === 'K' || pos === 'DEF') return 1;
  const t: Record<string, [number, number][]> = {
    RB: [[23, 1.15], [24, 1.12], [25, 1.03], [26, 0.95], [27, 0.86], [28, 0.74], [29, 0.62], [30, 0.5], [99, 0.4]],
    WR: [[23, 1.15], [24, 1.12], [25, 1.07], [26, 1.03], [27, 1.0], [28, 0.93], [29, 0.84], [30, 0.74], [31, 0.62], [99, 0.5]],
    TE: [[24, 1.12], [25, 1.1], [26, 1.06], [27, 1.02], [28, 0.98], [29, 0.9], [30, 0.8], [31, 0.68], [99, 0.55]],
    QB: [[25, 1.1], [26, 1.08], [27, 1.05], [31, 1.0], [32, 0.94], [33, 0.87], [34, 0.78], [35, 0.68], [36, 0.58], [99, 0.48]],
  };
  const row = t[pos]; if (!row) return 1;
  return row.find(([a]) => age <= a)![1];
}

export interface PVal {
  pid: string; pos: VPos; value: number; ppg: number; games: number; par: number; age?: number; ageF: number; basis: 'production' | 'rank' | 'none'; team?: string | null; now: number; rookie: boolean;
  win: number; dyn: number; trade: number; tier: string; conf: Confidence; confWhy: string; drivers: Valuation['drivers']; diag: Valuation['diag'];
}

/**
 * Every player's ratings from the shared engine (src/lib/valuation.ts, model v2). `value` is the Trade rating and
 * `now` the Win-Now rating, both on the 0–10,000 scale, so every screen that reads values uses the same numbers.
 */
export function playerValues(players: Record<string, SPlayer>, cur: SStatLine[] | undefined, prev: SStatLine[] | undefined, scoring: Record<string, number>, _slots: string[], teams: number,
  opts: { ageOffset?: number; prev2?: SStatLine[]; rostered?: Set<string>; weekly?: Map<string, number[]>; seasons?: string[]; market?: { values: Map<string, number>; label: string } } = {}): Map<string, PVal> {
  const res = runValuation({ players, stats: [cur, prev, opts.prev2], seasons: opts.seasons ?? ['cur', 'prev', 'prev2'], scoring, rostered: opts.rostered ?? new Set(), weekly: opts.weekly, ageOffset: opts.ageOffset, teams, market: opts.market });
  const out = new Map<string, PVal>();
  for (const [pid, v] of res) {
    const established = v.games >= 4 && v.diag.blend != null;
    out.set(pid, { pid, pos: v.pos as VPos, value: v.trade, now: v.win, ppg: v.ppg, games: v.games, par: v.diag.surplus, age: v.age, ageF: v.diag.ageMults[0] ?? 1,
      basis: established && v.diag.prospectShare < 0.5 ? 'production' : v.diag.prospectSurplus != null ? 'rank' : 'none', team: v.team, rookie: v.rookie,
      win: v.win, dyn: v.dyn, trade: v.trade, tier: v.tier, conf: v.conf, confWhy: v.confWhy, drivers: v.drivers, diag: v.diag });
  }
  return out;
}

/** Value by overall pick number, learned from GLDL's own drafts: what players taken near that pick are worth now. */
export function pickCurve(events: MoveEvent[], vals: Map<string, PVal>, picksPerRound = 10, rounds = 7) {
  const drafts = events.filter((e) => e.kind === 'draft' && e.draft && e.draft.round > 0); // supplemental picks aren't graded
  const byPick = new Map<number, number[]>();
  for (const e of drafts) { const v = vals.get(e.legs[0].asset.slice(7))?.value ?? 0; const n = e.draft!.n; byPick.set(n, [...(byPick.get(n) ?? []), v]); }
  const total = picksPerRound * rounds;
  const curve: number[] = [];
  for (let n = 1; n <= total; n++) {
    const near: number[] = [];
    for (let k = Math.max(1, n - 3); k <= n + 3; k++) near.push(...(byPick.get(k) ?? []));
    curve.push(near.length ? near.reduce((a, b) => a + b, 0) / near.length : 0);
  }
  // keep it monotone: a later pick is never worth more than an earlier one
  for (let i = 1; i < curve.length; i++) curve[i] = Math.min(curve[i], curve[i - 1]);
  return { curve, samples: drafts.length };
}

/** A pick's value: a known slot uses that spot on the curve; an unknown slot (or a list of slot probabilities)
 *  is the probability-weighted average over the round, which is worth more than the middle slot because early
 *  picks are worth disproportionately more. */
export function pickValue(curve: number[], season: string, round: number, slot: number | number[] | null, currentSeason: string, picksPerRound = 10) {
  const at = (k: number) => curve[(round - 1) * picksPerRound + k - 1] ?? 0;
  const probs = Array.isArray(slot) ? slot : slot == null ? Array(picksPerRound).fill(1 / picksPerRound) : null;
  const base = probs ? probs.reduce((a, p, i) => a + p * at(i + 1), 0) / (probs.reduce((a, b) => a + b, 0) || 1) : at(slot as number);
  const years = Math.max(0, Number(season) - Number(currentSeason) - 1);
  return base * Math.pow(0.9, years);
}

export const pickLabel = (asset: string) => { const p = parsePick(asset); return `${p.season} round ${p.round} pick`; };

/**
 * Today's value of any asset id: a player, or a pick (a used pick is worth the player it became, so a pick and
 * the player drafted with it are never counted twice). Returns null when nothing is known, never a made-up zero.
 */
export function assetValueNow(asset: string, ctx: { vals: Map<string, PVal>; curve?: number[]; drafted: Map<string, string>; currentSeason: string; teams: number }): number | null {
  if (asset.startsWith('player:')) return ctx.vals.get(asset.slice(7))?.value ?? null;
  const used = ctx.drafted.get(asset); if (used) return ctx.vals.get(used)?.value ?? null;
  if (!ctx.curve) return null;
  const p = parsePick(asset);
  return pickValue(ctx.curve, p.season, p.round, null, ctx.currentSeason, ctx.teams);
}
export const draftedMap = (events: MoveEvent[]) => new Map(events.filter((e) => e.kind === 'draft' && e.draft).map((e) => [e.draft!.pick, e.legs[0].asset.slice(7)]));
