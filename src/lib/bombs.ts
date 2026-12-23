// Time bombs: older players who are still producing, how long their fuse is, and the ones who already went off, with who was
// holding them. Worked out by the data job (scripts/data/bombs.ts, rules in lib/bombMath) and saved.
import { useAsync } from './hooks';
import { dataFile } from './nflData';
import type { BPos } from './bombMath';

export interface Like { n: string; /** the season and his age when he looked like this */ s: number; age: number; /** what he'd been giving, and points a game the next season (null: didn't play) */ u: number; next: number | null; /** the season he went off, or null when he hadn't by the last one known */ off: number | null }
export interface Ticking {
  p: string; pos: BPos; age: number; rid: number; /** what he's been giving, a game */ usual: number; /** this season */ ppg: number | null; g: number; rk: number | null; missed: number; last: number | null;
  /** chance he's gone for good within one, two, three and four seasons */ gone: number[]; like: Like[];
  /** share of his team's snaps in games he played: last season, this season */ snaps: [number | null, number | null]; /** market value a year ago and now */ worth: [number, number];
}
export interface Out { m: string; ts: number; /** the trade, or null when he was let go for nothing */ id: string | null; to: string; got: string[]; /** his market value that day, and the value of everything he brought back */ v: number; gv: number }
export interface WentOff {
  p: string; pos: BPos; s: string; age: number; usual: number; rk: number; /** that season */ ppg: number | null; g: number; after: number | null; /** his best since, when there's been a season since */ since: number | null;
  /** the season isn't over, or the next one hasn't been played */ open: boolean; /** who had him at kickoff, and the managers who moved on in the year before */ held: string; rid: number | null; out: Out[];
  /** market value at that kickoff and a year later (or now) */ worth: [number, number]; hurt?: string; /** the season he got back to at least 80% of it */ back?: string;
}
export interface BombFile {
  v: 1; built: string; /** the season the fuses are read from, its finished weeks, and the first season of history */ season: string; week: number; from: number; seen: number;
  /** older starters since then: how many, the share gone within one to four seasons, and how many of the ones who fell hard in a season got back */ odds: Record<BPos, { n: number; by: number[]; fell: number; back: number }>;
  ages: Record<BPos, [number, number, number][]>; test: [number, number, number, number, number][]; now: Ticking[]; off: WentOff[]; alarms: WentOff[];
}
export const pc = (x: number) => (x >= 0.995 ? '>99%' : x < 0.005 ? '<1%' : `${Math.round(x * 100)}%`);
export const useBombs = () => useAsync(() => dataFile<BombFile>('bombs.json'), []);

/** Seasons left before it's more likely than not that he's gone, read off the four chances (5 means longer than they reach). */
export function fuse(gone: number[]): number { let a = 0; for (let i = 0; i < gone.length; i++) { const b = gone[i]; if (b >= 0.5) return i + (0.5 - a) / Math.max(0.01, b - a); a = b; } return 5; }
export const FUSE = [['burning', 'Almost out', 1], ['short', 'Short fuse', 2], ['lit', 'Lit', 3], ['long', 'Long fuse', 99]] as const;
export const fuseOf = (gone: number[]) => FUSE.find(([, , n]) => fuse(gone) < n)!;
/** Points a game a team would lose, counting only what's over a player anyone could start there. */
export const OVER: Record<BPos, number> = { QB: 13, RB: 8, WR: 8, TE: 6 };
/** How much is riding on him: the chance he's gone within two seasons, times what he gives over a fill-in. */
export const blast = (t: Ticking) => t.gone[1] * Math.max(0.5, t.usual - OVER[t.pos]);
/** Each manager's record with these: held when they went off, and moved on in the year before. */
export function handling(off: WentOff[]): { m: string; held: WentOff[]; out: { x: WentOff; o: Out }[] }[] {
  const by = new Map<string, { m: string; held: WentOff[]; out: { x: WentOff; o: Out }[] }>(), of = (m: string) => { const x = by.get(m) ?? { m, held: [], out: [] }; by.set(m, x); return x; };
  for (const x of off) { if (x.held) of(x.held).held.push(x); for (const o of x.out) if (o.id && o.m !== x.held) of(o.m).out.push({ x, o }); }
  return [...by.values()].sort((a, b) => b.held.length - a.held.length || a.out.length - b.out.length);
}
