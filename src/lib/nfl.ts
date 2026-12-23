// What every fantasy-relevant NFL player did each week, from the league's data job (scripts/data/nfl.ts): league points,
// snaps, his team at the time, and whether he played, was hurt, on bye or suspended. Used wherever a page looks back.
import { useAsync } from './hooks';
import { dataFile } from './nflData';

export interface NflPlayer { pos: string; t: string; pts: (number | null)[]; st: string; sn: (number | null)[]; inj?: [number, number, string][] }
export interface NflFile { v: 1; season: string; week: number; byes: Record<string, number>; p: Record<string, NflPlayer> }
export interface ProjFile { v: 1; season: string; week: number; p: Record<string, (number | null)[]> }

export const loadNfl = (season: string) => dataFile<NflFile>(`nfl/${season}.json`);
export const loadProj = (season: string) => dataFile<ProjFile>(`proj/${season}.json`);
export const useNfl = (season: string | null | undefined) => useAsync(() => (season ? loadNfl(season) : Promise.resolve(null)), [season]).data ?? null;

/** His NFL team in a given week ("MIN,NYJ@9" in Week 10 is NYJ). */
export function teamOn(f: NflFile | null | undefined, pid: string, week: number): string | undefined {
  if (/^[A-Z]{2,3}$/.test(pid)) return pid;
  const t = f?.p[pid]?.t; if (!t) return undefined;
  let cur: string | undefined;
  for (const s of t.split(',')) { const [team, from] = s.split('@'); if (!from || Number(from) <= week) cur = team; }
  return cur;
}
export const statusOn = (f: NflFile | null | undefined, pid: string, week: number) => f?.p[pid]?.st[week - 1];
export const ptsOn = (f: NflFile | null | undefined, pid: string, week: number) => f?.p[pid]?.pts[week - 1] ?? null;
/** The injury he was dealing with that week, when the reports named one. */
export const injuryOn = (f: NflFile | null | undefined, pid: string, week: number) => f?.p[pid]?.inj?.find(([a, b]) => week >= a && week <= b)?.[2] || undefined;
export const wasHurt = (st: string | undefined) => st === 'o' || st === 'r';
/** Why a player didn't play, in a word or two (null when he did, or it isn't known). */
export function awayText(f: NflFile | null | undefined, pid: string, week: number): string | null {
  switch (statusOn(f, pid, week)) {
    case 'b': return 'Bye'; case 'o': { const w = injuryOn(f, pid, week); return w ? `Out (${w.toLowerCase()})` : 'Out hurt'; } case 'r': return 'On injured reserve'; case 's': return 'Suspended';
    case 'h': return 'Didn’t play'; case 'd': return 'Practice squad'; case 'n': return 'Not on an NFL team'; case 'x': return 'Away from his team'; default: return null;
  }
}
