// Positional monopoly: who controls the best players at each position. Players are ranked league-wide (rostered
// or not) by the chosen measure; each franchise's share of the top N is then counted.
export type PosKey = 'QB' | 'RB' | 'WR' | 'TE' | 'K' | 'DEF' | 'FLEX' | 'SF';
export const POS_LABEL: Record<PosKey, string> = { QB: 'QB', RB: 'RB', WR: 'WR', TE: 'TE', K: 'K', DEF: 'DEF', FLEX: 'FLEX', SF: 'Superflex' };
export const fits = (k: PosKey, pos: string) => (k === 'FLEX' ? ['RB', 'WR', 'TE'].includes(pos) : k === 'SF' ? ['QB', 'RB', 'WR', 'TE'].includes(pos) : pos === k);
export interface Ranked { pid: string; pos: string; v: number; rank: number; owner: number | null; started: boolean }
/** Rank everyone with a number at `k`; `owner(pid)` gives the GLDL roster (null = free agent). */
export function rankAt(k: PosKey, score: Map<string, number>, posOf: (p: string) => string, owner: (p: string) => number | null, started: (p: string) => boolean): Ranked[] {
  return [...score].filter(([p, v]) => v > 0 && fits(k, posOf(p))).sort((a, b) => b[1] - a[1]).map(([pid, v], i) => ({ pid, pos: posOf(pid), v, rank: i + 1, owner: owner(pid), started: started(pid) }));
}
export interface Share { roster: number; elite: Ranked[]; startedElite: number; share: number; valueShare: number; avgRank: number | null; surplus: number }
export function shares(r: Ranked[], n: number, rosters: number[], slots: number): Share[] {
  const top = r.slice(0, n); const rostered = r.filter((x) => x.owner != null); const totV = rostered.reduce((t, x) => t + x.v, 0);
  return rosters.map((roster) => {
    const elite = top.filter((x) => x.owner === roster); const mine = rostered.filter((x) => x.owner === roster);
    return { roster, elite, startedElite: elite.filter((x) => x.started).length, share: n ? elite.length / n : 0, valueShare: totV ? mine.reduce((t, x) => t + x.v, 0) / totV : 0, avgRank: mine.length ? mine.slice(0, Math.max(1, slots)).reduce((t, x) => t + x.rank, 0) / Math.min(mine.length, Math.max(1, slots)) : null, surplus: elite.length - slots };
  }).sort((a, b) => b.elite.length - a.elite.length || b.valueShare - a.valueShare);
}
/** Concentration of the top N across franchises (Herfindahl, 0–1; 1/teams when spread evenly). */
export const concentration = (s: Share[]) => s.reduce((t, x) => t + x.share * x.share, 0);
/** Dedicated lineup slots for a position (FLEX/Superflex count their own slots). */
export function slotsFor(k: PosKey, positions: string[]) {
  const c = (n: string) => positions.filter((x) => x === n).length;
  return k === 'FLEX' ? c('FLEX') + c('WRRB_FLEX') + c('REC_FLEX') : k === 'SF' ? c('SUPER_FLEX') : c(k);
}
