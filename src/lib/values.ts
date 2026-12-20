// GLDL value model. An estimate, never an official number.
//  Player value = points above replacement per game (GLDL scoring, this season blended with last)
//                 × 17 games × an age curve by position.
//  Replacement level comes from how many players GLDL actually starts at each position.
//  Players with little NFL production are placed by Sleeper's search rank against established players.
//  Pick value = what GLDL's own past picks at that spot have turned into (today's value), discounted by year.
import type { SPlayer, SStatLine } from './sleeper';
import { fantasyPoints } from './scoring';
import type { MoveEvent } from './moves';
import { parsePick } from './moves';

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

export interface PVal { pid: string; pos: VPos; value: number; ppg: number; games: number; par: number; age?: number; ageF: number; basis: 'production' | 'rank' | 'none'; team?: string | null; now: number; rookie: boolean }

/**
 * Dynasty horizon: this season and the next two, each weighted 1, 0.8, 0.64 and adjusted for the age the player
 * will be, then scaled back to one season. A 23-year-old keeps (or gains) value; a 30-year-old running back fades.
 */
export const HORIZON = [1, 0.8, 0.64];
export function horizonFactor(pos: string, age?: number) {
  if (age == null) return ageFactor(pos, age);
  const tot = HORIZON.reduce((a, b) => a + b, 0);
  return HORIZON.reduce((s, w, y) => s + w * ageFactor(pos, age + y), 0) / tot;
}

export function playerValues(players: Record<string, SPlayer>, cur: SStatLine[] | undefined, prev: SStatLine[] | undefined, scoring: Record<string, number>, slots: string[], teams: number, opts: { ageOffset?: number } = {}): Map<string, PVal> {
  const ageOf = (p: SPlayer) => (p.age == null ? undefined : p.age - (opts.ageOffset ?? 0));
  const pg = (lines?: SStatLine[]) => {
    const m = new Map<string, { pts: number; gp: number }>();
    for (const l of lines ?? []) { const gp = l.stats?.gp ?? 0; if (gp > 0) m.set(l.player_id, { pts: fantasyPoints(l.stats, scoring), gp }); }
    return m;
  };
  const C = pg(cur), P = pg(prev);
  const dem = demand(slots, teams);
  const rows: { pid: string; pos: VPos; ppg: number; games: number }[] = [];
  for (const [pid, p] of Object.entries(players)) {
    const pos = (p.fantasy_positions?.find((x) => (VPOS as readonly string[]).includes(x)) ?? p.position) as VPos;
    if (!(VPOS as readonly string[]).includes(pos)) continue;
    const c = C.get(pid), q = P.get(pid);
    const games = (c?.gp ?? 0) + (q?.gp ?? 0);
    if (!games) { rows.push({ pid, pos, ppg: 0, games: 0 }); continue; }
    // weight this season by games played (full weight from 8 games); last season fills in the rest
    const wc = c ? Math.min(1, c.gp / 8) * 0.65 + (q ? 0 : 0.35) : 0, wp = q ? 1 - wc : 0;
    const ppg = ((c ? (c.pts / c.gp) * wc : 0) + (q ? (q.pts / q.gp) * wp : 0)) / (wc + wp);
    rows.push({ pid, pos, ppg, games });
  }
  const repl: Record<string, number> = {};
  for (const pos of VPOS) {
    const list = rows.filter((r) => r.pos === pos && r.games >= 4).map((r) => r.ppg).sort((a, b) => b - a);
    repl[pos] = list[dem[pos]] ?? list[list.length - 1] ?? 0;
  }
  const out = new Map<string, PVal>();
  for (const r of rows) {
    const p = players[r.pid];
    const ageF = horizonFactor(r.pos, ageOf(p));
    const rookie = p.years_exp === 0;
    if (r.games >= 4) {
      const par = r.ppg - repl[r.pos];
      const now = Math.max(0, par * 17);
      const value = Math.max(0, par * 17 * ageF);
      out.set(r.pid, { pid: r.pid, pos: r.pos, value, ppg: r.ppg, games: r.games, par, age: ageOf(p), ageF, basis: 'production', team: p.team, now, rookie });
    }
  }
  // rank-based placement for rookies and players without enough games: the established value at the same rank order
  const estByRank = rows.filter((r) => out.has(r.pid) && (players[r.pid].search_rank ?? 9999) < 9999).map((r) => ({ rank: players[r.pid].search_rank!, v: out.get(r.pid)!.value })).sort((a, b) => a.rank - b.rank);
  const sortedVals = estByRank.map((x) => x.v).sort((a, b) => b - a);
  for (const r of rows) {
    if (out.has(r.pid)) continue;
    const p = players[r.pid];
    const rank = p.search_rank ?? 9999;
    if (rank >= 9999 || !p.team) { out.set(r.pid, { pid: r.pid, pos: r.pos, value: 0, ppg: r.ppg, games: r.games, par: 0, age: ageOf(p), ageF: 1, basis: 'none', team: p.team, now: 0, rookie: p.years_exp === 0 }); continue; }
    const ahead = estByRank.filter((x) => x.rank < rank).length;
    const v = (sortedVals[ahead] ?? 0) * 0.85; // unproven discount
    out.set(r.pid, { pid: r.pid, pos: r.pos, value: v, ppg: r.ppg, games: r.games, par: 0, age: ageOf(p), ageF: horizonFactor(r.pos, ageOf(p)), basis: 'rank', team: p.team, now: 0, rookie: p.years_exp === 0 });
  }
  return out;
}

/** Value by overall pick number, learned from GLDL's own drafts: what players taken near that pick are worth now. */
export function pickCurve(events: MoveEvent[], vals: Map<string, PVal>, picksPerRound = 10, rounds = 7) {
  const drafts = events.filter((e) => e.kind === 'draft' && e.draft);
  const byPick = new Map<number, number[]>();
  for (const e of drafts) { const v = vals.get(e.legs[0].asset.slice(7))?.value ?? 0; const n = e.draft!.pickNo; byPick.set(n, [...(byPick.get(n) ?? []), v]); }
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

export function pickValue(curve: number[], season: string, round: number, slot: number | null, currentSeason: string, picksPerRound = 10) {
  const mid = Math.ceil(picksPerRound / 2);
  const n = (round - 1) * picksPerRound + (slot ?? mid);
  const base = curve[n - 1] ?? 0;
  const years = Math.max(0, Number(season) - Number(currentSeason) - 1);
  return base * Math.pow(0.9, years);
}

export const pickLabel = (asset: string) => { const p = parsePick(asset); return `${p.season} round ${p.round}`; };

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
