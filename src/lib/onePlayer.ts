// One player away: replay a team's season with one player added (a free agent, a player kept instead of
// released or traded, a different draft pick) and the lineup decisions that player allows, then see which games,
// what record, and which playoff and title results would change. Hypothetical only.
import { optimalLineup, SLOT_ELIGIBLE } from './analytics';
import type { Game } from './model';
import type { SMatchup } from './sleeper';

export type Mode = 'reasonable' | 'hindsight';
export interface Ctx {
  season: string; rid: number; games: Game[]; raw: Record<number, SMatchup[]>; slots: string[]; posOf: (p: string) => string[];
  pts: (pid: string, week: number) => number | null; statPids?: (week: number) => string[]; proj: ((pid: string, week: number) => number | null) | null;
  /** every week to look at, when that is more than the single-week games (Could I have won counts the two-week playoff rounds too) */ weeks?: number[];
}
/** The weeks a replay covers: the ones the caller names, or every finished single-week game. */
export const ctxWeeks = (c: Ctx) => c.weeks ?? [...new Set(c.games.filter((g) => g.final && g.weeks.length === 1).map((g) => g.weeks[0]))].sort((a, b) => a - b);
export interface WeekDelta { week: number; gain: number; swapped: string | null; slot: string | null }

const startSlots = (s: string[]) => s.filter((x) => !['BN', 'IR', 'TAXI'].includes(x));

/** Points gained in `week` by having `alt` available: he takes the starting spot where he helps most.
 *  Hindsight: only when his real score beats the starter's. Reasonable: whenever his projection was at least the starter's. */
export function weekGain(c: Ctx, alt: string, week: number, mode: Mode): WeekDelta {
  const m = c.raw[week]?.find((x) => x.roster_id === c.rid);
  const a = c.pts(alt, week);
  if (!m?.starters || a == null) return { week, gain: 0, swapped: null, slot: null };
  if (m.starters.includes(alt)) return { week, gain: 0, swapped: null, slot: null };
  const slots = startSlots(c.slots); const ap = c.posOf(alt);
  let best: WeekDelta = { week, gain: 0, swapped: null, slot: null }; let bestScore = -Infinity;
  m.starters.forEach((p, i) => {
    const slot = slots[i]; if (!slot || !p || p === '0') return;
    if (!ap.some((x) => (SLOT_ELIGIBLE[slot] ?? [slot]).includes(x))) return;
    const cur = m.players_points?.[p] ?? 0;
    let score: number | null;
    if (mode === 'hindsight') score = a > cur ? a - cur : null;
    else { const pa = c.proj?.(alt, week), pc = c.proj?.(p, week); score = pa != null && pc != null && pa >= pc ? pa - pc : null; }
    if (score != null && score > bestScore) { bestScore = score; best = { week, gain: a - cur, swapped: p, slot }; }
  });
  return best;
}

export interface Replay { deltas: WeekDelta[]; gained: number; flips: { game: Game; before: number; after: number; opp: number }[]; record: [number, number, number]; newRecord: [number, number, number] }
/** Apply weekly point changes to the team's finished single-week games. */
export function replay(c: Ctx, deltas: WeekDelta[]): Replay {
  const by = new Map(deltas.map((d) => [d.week, d]));
  const rec: [number, number, number] = [0, 0, 0], nrec: [number, number, number] = [0, 0, 0];
  const flips: Replay['flips'] = [];
  for (const g of c.games) {
    if (!g.final || g.weeks.length !== 1 || (g.a.rosterId !== c.rid && g.b.rosterId !== c.rid)) continue;
    const me = g.a.rosterId === c.rid ? g.a : g.b, op = g.a.rosterId === c.rid ? g.b : g.a;
    const after = me.points + (by.get(g.weeks[0])?.gain ?? 0);
    const r0 = me.points > op.points ? 0 : me.points < op.points ? 1 : 2, r1 = after > op.points ? 0 : after < op.points ? 1 : 2;
    if (g.type === 'regular') { rec[r0]++; nrec[r1]++; }
    if (r0 !== r1) flips.push({ game: g, before: me.points, after, opp: op.points });
  }
  return { deltas: deltas.filter((d) => d.gain !== 0), gained: deltas.reduce((t, d) => t + d.gain, 0), flips, record: rec, newRecord: nrec };
}

/** A player available from `from` to `to` (inclusive weeks). */
export const addPlayer = (c: Ctx, alt: string, from: number, to: number, mode: Mode) => {
  const weeks = ctxWeeks(c).filter((w) => w >= from && w <= to);
  return replay(c, weeks.map((w) => weekGain(c, alt, w, mode)));
};

/** Points lost when `pid` is gone in `weeks` and his starting spot goes to the best legal bench player. */
export function lossWithout(c: Ctx, pid: string, weeks: number[]): WeekDelta[] {
  const out: WeekDelta[] = [];
  const slots = startSlots(c.slots);
  for (const w of weeks) {
    const m = c.raw[w]?.find((x) => x.roster_id === c.rid); if (!m?.starters) continue;
    const i = m.starters.indexOf(pid); if (i < 0) continue;
    const slot = slots[i] ?? ''; const el = SLOT_ELIGIBLE[slot] ?? [slot];
    let bestB = 0; for (const b of m.players ?? []) if (!m.starters.includes(b) && c.posOf(b).some((x) => el.includes(x))) bestB = Math.max(bestB, m.players_points?.[b] ?? 0);
    out.push({ week: w, gain: bestB - (m.players_points?.[pid] ?? 0), swapped: pid, slot });
  }
  return out;
}
/** Merge two sets of weekly changes. */
export const merge = (a: WeekDelta[], b: WeekDelta[]) => { const m = new Map<number, WeekDelta>(); for (const d of [...a, ...b]) { const x = m.get(d.week); m.set(d.week, x ? { ...x, gain: x.gain + d.gain } : d); } return [...m.values()]; };

/** Points left on the bench each week: his best legal lineup, less the one he started (never below zero). */
export function lineupDeltas(c: Ctx): WeekDelta[] {
  const out: WeekDelta[] = [];
  for (const w of ctxWeeks(c)) {
    const m = c.raw[w]?.find((x) => x.roster_id === c.rid); if (!m?.starters || !m.players_points) continue;
    const got = m.starters.reduce((s, p) => s + (m.players_points![p] ?? 0), 0);
    const best = optimalLineup((m.players ?? []).map((id) => ({ id, positions: c.posOf(id), points: m.players_points![id] ?? 0 })), c.slots).total;
    if (best - got > 0.005) out.push({ week: w, gain: best - got, swapped: null, slot: null });
  }
  return out;
}
