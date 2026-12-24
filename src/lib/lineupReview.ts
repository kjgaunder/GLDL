// Review my lineup (4.3): every starter and bench player looked at before the manager goes to Sleeper. For each
// starter it says what he is projected for, how he has scored lately, when he plays and whether anything is wrong, and
// whether someone on the bench is projected higher for the same spot. Suggestions only: lineups are set in Sleeper.
import { SLOT_ELIGIBLE } from './analytics';
import type { Spot } from './kickoff';

export type Flag = 'out' | 'bye' | 'doubt' | 'swap' | 'locked' | null;
export interface ReviewRow { pid: string; slot: string; proj: number | null; status: string | null; kick: number | null; form: number | null; games: number; locked: boolean; flag: Flag; swap?: { pid: string; gain: number } }
export interface BenchRow { pid: string; proj: number | null; status: string | null; kick: number | null; form: number | null; games: number; for?: string }
export interface Review { rows: ReviewRow[]; bench: BenchRow[]; changes: number; projected: number; after: number }
interface In { spots: Spot[]; bench: string[]; posOf: (pid: string) => string[]; projOf: (pid: string) => number | null; statusOf: (pid: string) => string | null; kick: (pid: string) => number | null; formOf: (pid: string) => { avg: number | null; games: number }; now: number }

const OUT = ['Out', 'IR', 'Doubtful', 'Sus', 'Suspended', 'PUP', 'NA', 'COV', 'DNR'];
/** A bench player has to be projected at least this much higher before a swap is suggested: under a point is noise. */
export const SWAP_MIN = 1;

export function reviewLineup({ spots, bench, posOf, projOf, statusOf, kick, formOf, now }: In): Review {
  const fits = (pid: string, slot: string) => posOf(pid).some((p) => (SLOT_ELIGIBLE[slot] ?? [slot]).includes(p));
  const canPlay = (pid: string) => { const k = kick(pid), st = statusOf(pid); return k != null && k > now && !(st && OUT.includes(st)); };
  const rows: ReviewRow[] = spots.map(({ pid, slot }) => {
    const k = kick(pid), status = statusOf(pid), f = formOf(pid), locked = k != null && k <= now;
    const flag: Flag = locked ? 'locked' : status && OUT.includes(status) ? 'out' : k == null ? 'bye' : status === 'Questionable' ? 'doubt' : null;
    return { pid, slot, proj: projOf(pid), status, kick: k, form: f.avg, games: f.games, locked, flag };
  });
  // the starters with the most to gain get first call on the bench; each bench player is suggested once
  const used = new Set<string>();
  const need = (r: ReviewRow) => (r.flag === 'out' || r.flag === 'bye' ? 1e6 : 0) - (r.proj ?? 0);
  for (const r of [...rows].filter((x) => !x.locked).sort((a, b) => need(b) - need(a))) {
    const mine = r.flag === 'out' || r.flag === 'bye' ? 0 : r.proj ?? 0;
    const best = bench.filter((b) => !used.has(b) && fits(b, r.slot) && canPlay(b)).map((b) => ({ pid: b, gain: (projOf(b) ?? 0) - mine })).sort((a, b) => b.gain - a.gain)[0];
    if (best && best.gain >= SWAP_MIN) { r.swap = best; used.add(best.pid); if (!r.flag || r.flag === 'doubt') r.flag = r.flag ?? 'swap'; }
  }
  const forSlot = new Map(rows.filter((r) => r.swap).map((r) => [r.swap!.pid, r.pid]));
  const benchRows: BenchRow[] = bench.map((pid) => { const f = formOf(pid); return { pid, proj: projOf(pid), status: statusOf(pid), kick: kick(pid), form: f.avg, games: f.games, for: forSlot.get(pid) }; }).sort((a, b) => Number(!!b.for) - Number(!!a.for) || (b.proj ?? 0) - (a.proj ?? 0));
  const counted = (r: ReviewRow) => (r.flag === 'out' || r.flag === 'bye' ? 0 : r.proj ?? 0);
  const projected = rows.reduce((s, r) => s + counted(r), 0);
  return { rows, bench: benchRows, changes: rows.filter((r) => r.swap).length, projected, after: projected + rows.reduce((s, r) => s + (r.swap?.gain ?? 0), 0) };
}

/** His scoring in the games he played before this week, newest first, from the league's own weekly records. */
export function recentForm(raw: Record<number, { players_points?: Record<string, number> | null; players?: string[] | null }[]> | undefined, week: number, n = 3) {
  return (pid: string) => {
    const pts: number[] = [];
    for (let w = week - 1; w >= 1 && pts.length < n; w--) for (const m of raw?.[w] ?? []) if (m.players?.includes(pid) && m.players_points && pid in m.players_points) { const p = m.players_points[pid]; if (p !== 0) pts.push(p); break; }
    return { avg: pts.length ? pts.reduce((a, b) => a + b, 0) / pts.length : null, games: pts.length };
  };
}
