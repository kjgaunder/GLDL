// Kickoff planner: keep flexible lineup spots for the latest games (late swap), and pick auto-sub backups.
// Sleeper locks each player when his game starts, so a player in a FLEX spot can only be swapped for
// someone whose game hasn't started. Putting early players in fixed spots keeps the flex spots open longer.
import { SLOT_ELIGIBLE } from './analytics';

export interface Spot { slot: string; pid: string }
const breadth = (slot: string) => (SLOT_ELIGIBLE[slot] ?? [slot]).length;

/** Swap pairs of starters so that, between any two spots they could trade, the later game sits in the wider
 *  spot. Starters stay the same; only spots change. */
export function lateSwap(spots: Spot[], posOf: (pid: string) => string[], kick: (pid: string) => number | null): Spot[] {
  const s = spots.map((x) => ({ ...x }));
  const fits = (pid: string, slot: string) => posOf(pid).some((p) => (SLOT_ELIGIBLE[slot] ?? [slot]).includes(p));
  for (let pass = 0; pass < 20; pass++) {
    let changed = false;
    for (let i = 0; i < s.length; i++) for (let j = 0; j < s.length; j++) {
      if (breadth(s[j].slot) <= breadth(s[i].slot)) continue; // j is the wider spot
      const ki = kick(s[i].pid), kj = kick(s[j].pid);
      if (ki == null || kj == null || ki <= kj) continue; // wider spot already holds the later (or same) game
      if (fits(s[i].pid, s[j].slot) && fits(s[j].pid, s[i].slot)) { const t = s[i].pid; s[i].pid = s[j].pid; s[j].pid = t; changed = true; }
    }
    if (!changed) break;
  }
  return s;
}

/** Bench players who could fill `slot`, kicking off after `after` (ms), latest first. */
export function backups(bench: string[], slot: string, posOf: (pid: string) => string[], kick: (pid: string) => number | null, after: number | null): string[] {
  const elig = SLOT_ELIGIBLE[slot] ?? [slot];
  return bench.filter((p) => posOf(p).some((x) => elig.includes(x)) && (after == null || (kick(p) ?? 0) >= after)).sort((a, b) => (kick(b) ?? 0) - (kick(a) ?? 0));
}

/** Auto-subs a season's rules allow per week (2026–27 book F3: one; current book D4: two). */
export const autoSubsFor = (book: string) => (book === '2026' ? 1 : 2);
