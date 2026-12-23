// Overall Dynasty Rating (0–100) for every rated player, worked out together so ranks always agree with the numbers.
// Three equal parts: production (points per game against his own position), upside (long-term value) and trade value,
// 30% each. The last 10% is consistency, compared only with players at his position who really play.
import type { PVal } from './values';
import type { NflFile } from './nfl';

export const RATING_WEIGHTS = { production: 0.3, upside: 0.3, trade: 0.3, consistency: 0.1 } as const;
export interface Rating { pid: string; production: number | null; upside: number; consistency: number | null; trade: number; overall: number; rank: number; posRank: number; v: PVal }

/** Share of the others he beats, 0–100: the best is 100, the worst 0. */
const pctiles = (xs: { id: string; x: number }[]): Map<string, number> => {
  const s = [...xs].sort((a, b) => a.x - b.x), m = new Map<string, number>();
  for (const p of xs) { const below = lower(s, p.x); m.set(p.id, s.length > 1 ? (below / (s.length - 1)) * 100 : 50); }
  return m;
};
function lower(s: { x: number }[], v: number) { let lo = 0, hi = s.length; while (lo < hi) { const m = (lo + hi) >> 1; if (s[m].x < v) lo = m + 1; else hi = m; } return lo; }
/** How steady his scoring is: 1 minus the typical swing as a share of his average. */
export const steadiness = (w: number[]) => { const m = w.reduce((a, b) => a + b, 0) / w.length; return m > 0 ? 1 - Math.sqrt(w.reduce((t, x) => t + (x - m) ** 2, 0) / w.length) / m : 0; };

/** weekly: each player's points in the games he played this season. */
export function dynastyRatings(vals: Map<string, PVal>, weekly: (pid: string) => number[]): Map<string, Rating> {
  const pool = [...vals].filter(([, v]) => v.pos !== 'K' && v.pos !== 'DEF' && v.trade > 0);
  const upside = pctiles(pool.map(([id, v]) => ({ id, x: v.dyn }))), trade = pctiles(pool.map(([id, v]) => ({ id, x: v.trade })));
  const production = new Map<string, number>(), consistency = new Map<string, number>();
  for (const pos of new Set(pool.map(([, v]) => v.pos))) {
    const same = pool.filter(([, v]) => v.pos === pos && v.games >= 4);
    pctiles(same.map(([id, v]) => ({ id, x: v.ppg }))).forEach((n, id) => production.set(id, n));
    const steady = same.map(([id]) => ({ id, w: weekly(id) })).filter((p) => p.w.length >= 4 && p.w.reduce((a, b) => a + b, 0) / p.w.length >= 5);
    pctiles(steady.map((p) => ({ id: p.id, x: steadiness(p.w) }))).forEach((n, id) => consistency.set(id, n));
  }
  const W = RATING_WEIGHTS;
  const raw = pool.map(([pid, v]) => {
    const parts: [number, number | undefined][] = [[W.production, production.get(pid)], [W.upside, upside.get(pid)], [W.trade, trade.get(pid)], [W.consistency, consistency.get(pid)]];
    const have = parts.filter((p): p is [number, number] => p[1] != null), sum = have.reduce((t, [w]) => t + w, 0);
    return { pid, v, exact: have.reduce((t, [w, x]) => t + w * x, 0) / sum };
  }).sort((a, b) => b.exact - a.exact || b.v.trade - a.v.trade);
  const seen = new Map<string, number>(), r = Math.round, out = new Map<string, Rating>();
  raw.forEach((x, i) => { const n = (seen.get(x.v.pos) ?? 0) + 1; seen.set(x.v.pos, n); const p = production.get(x.pid), c = consistency.get(x.pid); out.set(x.pid, { pid: x.pid, production: p == null ? null : r(p), upside: r(upside.get(x.pid)!), consistency: c == null ? null : r(c), trade: r(trade.get(x.pid)!), overall: r(x.exact), rank: i + 1, posRank: n, v: x.v }); });
  return out;
}
/** This season's games from the league's data files. */
export const weeklyFrom = (f: NflFile | null | undefined) => (pid: string): number[] => { const p = f?.p[pid]; return p ? p.pts.filter((x, i): x is number => x != null && 'pe'.includes(p.st[i])) : []; };
