// Team needs and trade-package search. Pure functions so they can be tested; pages pass in values.
// Values are the site's estimates; packages are conversation starters, not verdicts.

export interface FAsset { id: string; label: string; value: number; kind: 'player' | 'pick'; pos?: string; win?: number }

/** How many of each position a GLDL lineup really uses (QB, RB, WR, TE, 4 Flex, Superflex). */
export const NEED_SLOTS: Record<string, number> = { QB: 2, RB: 3, WR: 4, TE: 2 };

export interface PosStrength { pos: string; score: number; rank: number; leagueAvg: number }

/** Starter strength at each position for every team (sum of the best N win-now ratings), ranked 1 = best. */
export function teamStrengths(teams: Map<number, FAsset[]>): Map<number, PosStrength[]> {
  const raw = new Map<number, Record<string, number>>();
  for (const [rid, list] of teams) {
    const r: Record<string, number> = {};
    for (const [pos, n] of Object.entries(NEED_SLOTS)) r[pos] = list.filter((a) => a.kind === 'player' && a.pos === pos).map((a) => a.win ?? 0).sort((x, y) => y - x).slice(0, n).reduce((s, v) => s + v, 0);
    raw.set(rid, r);
  }
  const out = new Map<number, PosStrength[]>();
  for (const [rid, r] of raw) out.set(rid, Object.keys(NEED_SLOTS).map((pos) => {
    const all = [...raw.values()].map((x) => x[pos]);
    return { pos, score: r[pos], rank: all.filter((v) => v > r[pos]).length + 1, leagueAvg: all.reduce((s, v) => s + v, 0) / all.length };
  }));
  return out;
}

/** Positions where a team ranks in the bottom half, weakest first. */
export const needsOf = (s: PosStrength[] | undefined, teams: number) => (s ?? []).filter((x) => x.rank > teams / 2).sort((a, b) => b.rank - a.rank).map((x) => x.pos);

export interface Package { assets: FAsset[]; value: number; diff: number }

/**
 * Packages of 1–3 of my assets worth about `target` (within -5% to +12%), using `combine` for how packages add
 * up (several smaller pieces are worth less than their sum). Fewer pieces and pieces the other team needs rank first.
 */
export function findPackages(target: number, mine: FAsset[], combine: (vals: number[]) => number, opts: { needs?: string[]; max?: number; exclude?: Set<string> } = {}): Package[] {
  const pool = mine.filter((a) => a.value > target * 0.08 && a.value < target * 1.12 && !opts.exclude?.has(a.id)).sort((a, b) => b.value - a.value).slice(0, 40);
  const lo = target * 0.95, hi = target * 1.12;
  const found: (Package & { score: number })[] = [];
  const consider = (xs: FAsset[]) => {
    const v = combine(xs.map((x) => x.value));
    if (v < lo || v > hi) return;
    const needHit = xs.filter((x) => x.pos && opts.needs?.includes(x.pos)).length;
    found.push({ assets: xs, value: v, diff: v - target, score: Math.abs(v - target) / target + (xs.length - 1) * 0.04 - needHit * 0.03 });
  };
  for (let i = 0; i < pool.length; i++) {
    consider([pool[i]]);
    for (let j = i + 1; j < pool.length; j++) {
      consider([pool[i], pool[j]]);
      for (let k = j + 1; k < pool.length; k++) consider([pool[i], pool[j], pool[k]]);
    }
  }
  found.sort((a, b) => a.score - b.score);
  // keep packages that don't all lean on the same headline piece
  const out: Package[] = []; const lead = new Map<string, number>();
  for (const f of found) {
    const top = f.assets[0].id;
    if ((lead.get(top) ?? 0) >= 2) continue;
    lead.set(top, (lead.get(top) ?? 0) + 1);
    out.push({ assets: f.assets, value: f.value, diff: f.diff });
    if (out.length >= (opts.max ?? 3)) break;
  }
  return out;
}
