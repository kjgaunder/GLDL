// When do productive older players fall off for good? The rules and the forecast behind Time bombs (lib/bombs). The data
// job (scripts/data/bombs.ts) runs them over every NFL season since 1999; no page needs this file.
//  What he'd been giving you: his average points a game over the last two seasons, counting ones with 8 or more games,
//  when he was a starter in at least one of them. He "went off" in the first season after which he never got back over 65%
//  of that, that season or the next. One bad or hurt year he recovers from doesn't count.
export type BPos = 'QB' | 'RB' | 'WR' | 'TE';
export const BPOS: BPos[] = ['RB', 'WR', 'TE', 'QB'];
/** How deep the starters go at each position, by points a game. */
export const STARTERS: Record<BPos, number> = { QB: 24, RB: 36, WR: 48, TE: 16 };
/** The age from which a fall is about age, not a young player who didn't work out. */
export const OLD: Record<BPos, number> = { QB: 34, RB: 27, WR: 29, TE: 30 };
export const FALL = 0.65, BACK = 0.8, FULL = 8, SOME = 6, AHEAD = 4;

export interface Line { g: number; ppg: number; /** rank at his position by points a game, among players with 8 or more games */ rk: number }
export type At = (id: string, season: number) => Line | undefined;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

/** What he'd been giving you going into season `c`, or null when he wasn't a starter. */
export function usual(at: At, id: string, pos: BPos, c: number): { ppg: number; rk: number } | null {
  const l = [at(id, c - 1), at(id, c - 2)].filter((x): x is Line => !!x && x.g >= FULL);
  return l.some((x) => x.rk <= STARTERS[pos]) ? { ppg: mean(l.map((x) => x.ppg)), rk: Math.min(...l.map((x) => x.rk)) } : null;
}
/** His best points a game over these seasons, counting ones with 6 or more games (0 when there are none). */
export const best = (at: At, id: string, from: number, to: number) => { let b = 0; for (let y = from; y <= to; y++) { const x = at(id, y); if (x && x.g >= SOME && x.ppg > b) b = x.ppg; } return b; };
/** The first season after `t` that he was gone for good, against what he'd been giving you then. */
export function goneAt(at: At, id: string, u: number, t: number, to: number): number | null { for (let c = t + 1; c <= to; c++) if (best(at, id, c, c + 1) <= FALL * u) return c; return null; }

/** The four things that predict it, at the end of season `t`: his age, how good he's been (his best rank), this season
 *  against his usual, and games missed. `scale` stretches a season still being played to 16 games. Career workload was
 *  tested too, and adds nothing once his age is known. */
export function signs(at: At, id: string, pos: BPos, age: number, t: number, scale = 1): { u: number; x: number[]; fell: boolean } | null {
  const u = usual(at, id, pos, t + 1); if (!u) return null;
  const prior = usual(at, id, pos, t), cur = at(id, t), c = cur && cur.g >= 4 ? cur.ppg : u.ppg;
  return { u: u.ppg, fell: !!prior && !!cur && cur.g >= SOME && cur.ppg <= FALL * prior.ppg, x: [age, Math.log(u.rk), Math.min(1.4, c / (prior ?? u).ppg), 16 - Math.min(16, (cur?.g ?? 0) * scale)] };
}

export interface Fit { mu: number[]; sd: number[]; w: number[]; b: number }
/** A small logistic regression (Newton's method, lightly held toward zero). */
export function fit(X: number[][], y: number[], hold = 2): Fit {
  const k = X[0].length, mu = Array.from({ length: k }, (_, j) => mean(X.map((r) => r[j]))), sd = mu.map((m, j) => Math.sqrt(mean(X.map((r) => (r[j] - m) ** 2))) || 1), Z = X.map((r) => [1, ...r.map((v, j) => (v - mu[j]) / sd[j])]);
  const w = new Array<number>(k + 1).fill(0);
  for (let it = 0; it < 25; it++) {
    const g = w.map((v, j) => (j ? hold * v : 0)), H = w.map((_, a) => w.map((__, b) => (a === b && a ? hold : 0)));
    Z.forEach((z, i) => { const p = 1 / (1 + Math.exp(-z.reduce((s, v, j) => s + v * w[j], 0))), d = p - y[i], q = Math.max(1e-6, p * (1 - p)); for (let a = 0; a <= k; a++) { g[a] += d * z[a]; for (let b = 0; b <= k; b++) H[a][b] += q * z[a] * z[b]; } });
    // solve H·step = g
    const M = H.map((r, i) => [...r, g[i]]);
    for (let c = 0; c <= k; c++) { let p = c; for (let r = c + 1; r <= k; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; [M[c], M[p]] = [M[p], M[c]]; for (let r = 0; r <= k; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let q = c; q <= k + 1; q++) M[r][q] -= f * M[c][q]; } }
    let big = 0; for (let a = 0; a <= k; a++) { const s = M[a][k + 1] / M[a][a]; w[a] -= s; big = Math.max(big, Math.abs(s)); }
    if (big < 1e-8) break;
  }
  return { mu, sd, w: w.slice(1), b: w[0] };
}
export const chanceOf = (f: Fit, x: number[]) => 1 / (1 + Math.exp(-(f.b + x.reduce((s, v, j) => s + ((v - f.mu[j]) / f.sd[j]) * f.w[j], 0))));

export interface Row { id: string; pos: BPos; t: number; age: number; u: number; x: number[]; /** the season he went off, or null when he hadn't by `seen` */ gone: number | null; /** the last season his story is known through */ seen: number }
/** Did he go off within `h` seasons? null when it's too early to know. */
export const within = (r: Row, h: number): 0 | 1 | null => (r.t + h > r.seen ? null : r.gone != null && r.gone <= r.t + h ? 1 : 0);

export interface Forecast { fits: Record<BPos, Fit[]>; /** how it did on seasons it hadn't seen: [from, to, players, said, happened], older starters only, one season ahead */ test: [number, number, number, number, number][] }
export function forecast(rows: Row[]): Forecast {
  const of = (pos: BPos, h: number, skip?: number) => { const l = rows.filter((r) => r.pos === pos && r.t !== skip && within(r, h) != null); return fit(l.map((r) => r.x), l.map((r) => within(r, h)!)); };
  const fits = Object.fromEntries(BPOS.map((p) => [p, Array.from({ length: AHEAD }, (_, i) => of(p, i + 1))])) as Record<BPos, Fit[]>;
  // each season forecast by the other seasons
  const said: [number, number][] = [];
  for (const p of BPOS) for (const t of new Set(rows.map((r) => r.t))) { const mine = rows.filter((r) => r.pos === p && r.t === t && Math.floor(r.age) >= OLD[p] && within(r, 1) != null); if (!mine.length) continue; const f = of(p, 1, t); for (const r of mine) said.push([chanceOf(f, r.x), within(r, 1)!]); }
  const cut = [0, 0.25, 0.5, 0.75, 1.01], test = cut.slice(0, -1).map((a, i): [number, number, number, number, number] => { const l = said.filter(([q]) => q >= a && q < cut[i + 1]); return [a, Math.min(1, cut[i + 1]), l.length, mean(l.map((q) => q[0])), mean(l.map((q) => q[1]))]; });
  return { fits, test };
}
/** His chance of being gone within one, two, three and four seasons: never lower for a longer wait. */
export const ahead = (F: Forecast, pos: BPos, x: number[]) => { let m = 0; return F.fits[pos].map((f) => (m = Math.max(m, chanceOf(f, x)))); };

/** Older starters since 1999 most like him at the time: position, age, points, this season against his usual, games missed. One season each, never himself. */
export function alike(rows: Row[], me: { id: string; pos: BPos; age: number; u: number; x: number[] }, n = 4): Row[] {
  const far = (r: Row) => ((r.age - me.age) / 1.1) ** 2 + ((r.u - me.u) / 2.5) ** 2 + ((r.x[2] - me.x[2]) / 0.22) ** 2 + ((r.x[3] - me.x[3]) / 4.5) ** 2, by = new Map<string, [number, Row]>();
  for (const r of rows) { if (r.pos !== me.pos || r.id === me.id || within(r, 2) == null) continue; const d = far(r), o = by.get(r.id); if (!o || d < o[0]) by.set(r.id, [d, r]); }
  return [...by.values()].sort((a, b) => a[0] - b[0]).slice(0, n).map((x) => x[1]);
}
/** Of the starters at each age, how many were gone the next season: [age, share, players], smoothed over the ages next to it. */
export function byAge(rows: Row[], pos: BPos, from: number, to: number): [number, number, number][] {
  const n = (a: number) => rows.filter((r) => r.pos === pos && Math.floor(r.age) === a && within(r, 1) != null), out: [number, number, number][] = [];
  for (let a = from; a <= to; a++) { const l = [-1, 0, 1].flatMap((d) => n(a + d).map((r) => [d ? 0.5 : 1, within(r, 1)!])), w = l.reduce((s, x) => s + x[0], 0); if (n(a).length >= 6 && w >= 12) out.push([a, l.reduce((s, x) => s + x[0] * x[1], 0) / w, n(a).length]); }
  return out;
}
