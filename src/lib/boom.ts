// Boom or bust: how often a player's real score lands well above, near, or well below his projection.
// The model is transparent: take every past week where he had a projection, turn each result into a ratio
// (actual ÷ projected), weight recent weeks more, blend with a position-wide spread when the history is short,
// and apply those ratios to this week's projection. Probabilities always add up to 100%.

export interface Thresholds { boom: number; bust: number }
export const DEFAULT_T: Thresholds = { boom: 1.25, bust: 0.75 };
/** A boom or bust also has to be at least this many points away from the projection (so a 2-point projection can't "boom" on 3). */
export const MIN_GAP: Record<string, number> = { QB: 6, RB: 5, WR: 5, TE: 4, K: 3, DEF: 3 };
/** Position-wide spread of log(actual ÷ projected), used as the prior. */
export const PRIOR_SD: Record<string, number> = { QB: 0.38, RB: 0.5, WR: 0.55, TE: 0.6, K: 0.45, DEF: 0.65 };
const K_PRIOR = 6; // the prior counts as six weeks of history
export type Outcome = 'boom' | 'mid' | 'bust';

export function classify(actual: number, proj: number, pos: string, t: Thresholds = DEFAULT_T): Outcome {
  const gap = MIN_GAP[pos] ?? 4;
  if (actual >= proj * t.boom && actual - proj >= gap) return 'boom';
  if (actual < proj * t.bust && proj - actual >= gap) return 'bust';
  return 'mid';
}

export interface Hist { season: string; week: number; actual: number; proj: number; opp?: string; home?: boolean | null }
interface W { r: number; w: number }
/** Weighted ratios: the player's own history (recent weeks count more) plus the prior's quantiles. */
export function ratios(h: Hist[], pos: string): { pts: W[]; n: number } {
  const own = h.filter((x) => x.proj >= 1).sort((a, b) => a.season.localeCompare(b.season) || a.week - b.week);
  const n = own.length;
  const pts: W[] = own.map((x, i) => ({ r: Math.max(0, x.actual) / x.proj, w: Math.pow(0.97, n - 1 - i) }));
  const ownW = pts.reduce((t, x) => t + x.w, 0);
  const sd = PRIOR_SD[pos] ?? 0.55; const Q = 25;
  // lognormal quantiles centred on 1 (median result = projection), with the extra weight of K_PRIOR weeks
  for (let i = 0; i < Q; i++) { const z = invNorm((i + 0.5) / Q); pts.push({ r: Math.exp(z * sd - (sd * sd) / 2), w: K_PRIOR / Q * (n ? ownW / n : 1) }); }
  return { pts, n };
}
export interface Forecast { proj: number; boom: number; mid: number; bust: number; floor: number; median: number; ceiling: number; n: number; confidence: 'High' | 'Medium' | 'Low'; dist: W[] }
export function forecast(h: Hist[], proj: number, pos: string, t: Thresholds = DEFAULT_T): Forecast {
  const { pts, n } = ratios(h, pos);
  const tot = pts.reduce((s, x) => s + x.w, 0);
  let boom = 0, bust = 0;
  for (const x of pts) { const o = classify(x.r * proj, proj, pos, t); if (o === 'boom') boom += x.w; else if (o === 'bust') bust += x.w; }
  boom /= tot; bust /= tot;
  const q = (p: number) => quantile(pts, p) * proj;
  return { proj, boom, bust, mid: Math.max(0, 1 - boom - bust), floor: q(0.1), median: q(0.5), ceiling: q(0.9), n, confidence: n >= 20 ? 'High' : n >= 8 ? 'Medium' : 'Low', dist: pts.map((x) => ({ r: x.r * proj, w: x.w / tot })) };
}
/** Chance of scoring at least `target` points. */
export const chanceOf = (f: Forecast, target: number) => f.dist.reduce((s, x) => s + (x.r >= target ? x.w : 0), 0);

export function quantile(pts: W[], p: number) {
  const s = [...pts].sort((a, b) => a.r - b.r); const tot = s.reduce((t, x) => t + x.w, 0); let acc = 0;
  for (const x of s) { acc += x.w; if (acc / tot >= p) return x.r; }
  return s[s.length - 1]?.r ?? 0;
}
/** Leave-one-out check of the model on the player's own past weeks. */
export function validate(h: Hist[], pos: string, t: Thresholds = DEFAULT_T) {
  const own = h.filter((x) => x.proj >= 1);
  if (own.length < 6) return null;
  let pb = 0, ab = 0, pu = 0, au = 0, brier = 0;
  own.forEach((x, i) => {
    const f = forecast(own.filter((_, j) => j !== i), x.proj, pos, t); const o = classify(x.actual, x.proj, pos, t);
    pb += f.boom; pu += f.bust; ab += o === 'boom' ? 1 : 0; au += o === 'bust' ? 1 : 0;
    brier += (f.boom - (o === 'boom' ? 1 : 0)) ** 2 + (f.bust - (o === 'bust' ? 1 : 0)) ** 2 + (f.mid - (o === 'mid' ? 1 : 0)) ** 2;
  });
  const n = own.length;
  return { n, predBoom: pb / n, actBoom: ab / n, predBust: pu / n, actBust: au / n, brier: brier / n };
}
export function history(h: Hist[], pos: string, t: Thresholds = DEFAULT_T) {
  const own = h.filter((x) => x.proj >= 1).sort((a, b) => a.season.localeCompare(b.season) || a.week - b.week);
  const out = own.map((x) => ({ ...x, o: classify(x.actual, x.proj, pos, t) }));
  const streak = (k: Outcome) => { let best = 0, cur = 0; for (const x of out) { cur = x.o === k ? cur + 1 : 0; best = Math.max(best, cur); } return best; };
  const pts = h.map((x) => x.actual);
  const mean = pts.reduce((a, b) => a + b, 0) / Math.max(1, pts.length);
  const sd = Math.sqrt(pts.reduce((s, x) => s + (x - mean) ** 2, 0) / Math.max(1, pts.length - 1));
  return { weeks: out, boomRate: out.length ? out.filter((x) => x.o === 'boom').length / out.length : null, bustRate: out.length ? out.filter((x) => x.o === 'bust').length / out.length : null, boomStreak: streak('boom'), bustStreak: streak('bust'), sd, consistency: out.length ? out.filter((x) => x.o === 'mid').length / out.length : null };
}

// Acklam's inverse normal approximation (enough for quantiles)
function invNorm(p: number) {
  const a = [-39.6968302866538, 220.946098424521, -275.928510446969, 138.357751867269, -30.6647980661472, 2.50662827745924];
  const b = [-54.4760987982241, 161.585836858041, -155.698979859887, 66.8013118877197, -13.2806815528857];
  const c = [-0.00778489400243029, -0.322396458041136, -2.40075827716184, -2.54973253934373, 4.37466414146497, 2.93816398269878];
  const d = [0.00778469570904146, 0.32246712907004, 2.445134137143, 3.75440866190742];
  const pl = 0.02425;
  if (p < pl) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - pl) { const q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  const q = p - 0.5, r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
