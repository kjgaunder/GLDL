// Risers and fallers (4.3): the biggest changes in trade value over a month, a year or three years, read from the
// monthly value history the site already carries (data/values.json). A player with no value at the start of the
// window is left out: a rise from nothing isn't a rise, it is a player arriving.
import type { ValueFile } from './gmData';

export interface Move { pid: string; then: number; now: number; d: number }
/** The month `back` months before the newest one, or the nearest saved month before that. Null when the file doesn't reach. */
export function monthBack(months: string[], back: number): number | null {
  if (!months.length) return null;
  const [y, m] = months[months.length - 1].split('-').map(Number), t = y * 12 + (m - 1) - back, want = `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
  let i = -1; for (let k = 0; k < months.length; k++) if (months[k] <= want) i = k;
  return i >= 0 && i < months.length - 1 ? i : null;
}
export function monthlyMoves(f: ValueFile, back: number): { from: string; to: string; moves: Move[] } | null {
  const i = monthBack(f.months, back); if (i == null) return null;
  const last = f.months.length - 1, moves: Move[] = [];
  for (const [pid, v] of Object.entries(f.p)) { const then = (v[i] ?? 0) * 10, now = (v[last] ?? 0) * 10; if (then > 0 && now !== then) moves.push({ pid, then, now, d: now - then }); }
  return { from: f.months[i], to: f.months[last], moves };
}
export const risers = (m: Move[], n = 10) => [...m].filter((x) => x.d > 0).sort((a, b) => b.d - a.d).slice(0, n);
export const fallers = (m: Move[], n = 10) => [...m].filter((x) => x.d < 0).sort((a, b) => a.d - b.d).slice(0, n);
