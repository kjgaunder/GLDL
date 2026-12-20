// What If scenarios beyond schedule shuffles. Every scenario returns records from game-level results so the
// same standings code (C4 / F7 tiebreakers) seeds them. Official results are never touched.
import { rankC4, type H2HGame, type StandTeam } from './standings';

export interface WGame { week: number; a: string; b: string; aPts: number; bPts: number; force?: 'a' | 'b' }
export type Format = 'actual' | 'top6' | 'top4';

/** Standings and seeds from a list of games, plus optional extra wins/losses (league median). */
export function standFrom(keys: string[], games: WGame[], div: Map<string, number | null>, format: Format, divisional: boolean, headToHead = true, extra?: Map<string, { w: number; l: number }>) {
  const st = new Map<string, StandTeam>(keys.map((k) => [k, { key: k, wins: 0, losses: 0, ties: 0, pf: 0, pa: 0 }]));
  const h2h: H2HGame[] = [];
  for (const g of games) {
    const A = st.get(g.a), B = st.get(g.b); if (!A || !B) continue;
    A.pf += g.aPts; A.pa += g.bPts; B.pf += g.bPts; B.pa += g.aPts;
    const d = g.force === 'a' ? 1 : g.force === 'b' ? -1 : Math.round(g.aPts * 100) - Math.round(g.bPts * 100);
    if (d > 0) { A.wins++; B.losses++; } else if (d < 0) { B.wins++; A.losses++; } else { A.ties++; B.ties++; }
    // head-to-head tiebreaks read the result, so a forced result is passed as a token 1–0 margin
    h2h.push(g.force ? { a: g.a, b: g.b, aPts: g.force === 'a' ? 1 : 0, bPts: g.force === 'b' ? 1 : 0 } : { a: g.a, b: g.b, aPts: g.aPts, bPts: g.bPts });
  }
  if (extra) for (const [k, e] of extra) { const t = st.get(k); if (t) { t.wins += e.w; t.losses += e.l; } }
  const overall = rankC4([...st.values()], h2h, [], { headToHead });
  const overallRank = new Map(overall.map((r) => [r.team.key, r.rank]));
  const qualified = new Set<string>();
  const seed = new Map<string, number>();
  if (format === 'actual' && divisional) {
    for (const d of [...new Set(keys.map((k) => div.get(k)))]) {
      rankC4(keys.filter((k) => div.get(k) === d).map((k) => st.get(k)!), h2h, [], { headToHead }).forEach((r) => { seed.set(r.team.key, r.rank); if (r.rank <= 3) qualified.add(r.team.key); });
    }
  } else {
    const cut = format === 'top4' ? 4 : format === 'top6' ? 6 : 4;
    overall.forEach((r) => { seed.set(r.team.key, r.rank); if (r.rank <= cut) qualified.add(r.team.key); });
  }
  return { st, seed, overallRank, qualified };
}

/** Team A's record if it had played team B's schedule: in each week, A meets B's opponent (or B, when that opponent was A). */
export function scheduleSwap(games: WGame[], keys: string[]): Map<string, Map<string, { w: number; l: number; t: number }>> {
  const score = new Map<string, number>(); const opp = new Map<string, string>();
  for (const g of games) { score.set(`${g.week}|${g.a}`, g.aPts); score.set(`${g.week}|${g.b}`, g.bPts); opp.set(`${g.week}|${g.a}`, g.b); opp.set(`${g.week}|${g.b}`, g.a); }
  const weeks = [...new Set(games.map((g) => g.week))];
  const out = new Map<string, Map<string, { w: number; l: number; t: number }>>();
  for (const a of keys) {
    const row = new Map<string, { w: number; l: number; t: number }>();
    for (const b of keys) {
      const r = { w: 0, l: 0, t: 0 };
      for (const w of weeks) {
        const o0 = opp.get(`${w}|${b}`); const mine = score.get(`${w}|${a}`); if (o0 == null || mine == null) continue;
        const o = o0 === a ? b : o0; const theirs = score.get(`${w}|${o}`); if (theirs == null) continue;
        const d = Math.round(mine * 100) - Math.round(theirs * 100);
        if (d > 0) r.w++; else if (d < 0) r.l++; else r.t++;
      }
      row.set(b, r);
    }
    out.set(a, row);
  }
  return out;
}

/** One extra win or loss per week for finishing above or below the league median that week. */
export function medianResults(games: WGame[]): Map<string, { w: number; l: number }> {
  const out = new Map<string, { w: number; l: number }>();
  for (const w of [...new Set(games.map((g) => g.week))]) {
    const s = games.filter((g) => g.week === w).flatMap((g) => [[g.a, g.aPts], [g.b, g.bPts]] as [string, number][]);
    const sorted = s.map((x) => x[1]).sort((x, y) => x - y);
    const med = (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.ceil((sorted.length - 1) / 2)]) / 2;
    for (const [k, p] of s) { const e = out.get(k) ?? { w: 0, l: 0 }; if (p > med) e.w++; else if (p < med) e.l++; out.set(k, e); }
  }
  return out;
}

/** All-play: each week, a team's record against every other score. */
export function allPlay(games: WGame[]): Map<string, { w: number; l: number; t: number }> {
  const out = new Map<string, { w: number; l: number; t: number }>();
  for (const w of [...new Set(games.map((g) => g.week))]) {
    const s = games.filter((g) => g.week === w).flatMap((g) => [[g.a, g.aPts], [g.b, g.bPts]] as [string, number][]);
    for (const [k, p] of s) { const e = out.get(k) ?? { w: 0, l: 0, t: 0 }; for (const [k2, p2] of s) if (k2 !== k) { if (p > p2) e.w++; else if (p < p2) e.l++; else e.t++; } out.set(k, e); }
  }
  return out;
}

/** Replace scores with best-possible lineups. `which`: 'all' (everyone optimal) or a single team key. Missing optimal scores keep the actual score. */
export function withOptimal(games: WGame[], optimal: Map<string, number>, which: 'all' | string): WGame[] {
  const pick = (w: number, k: string, actual: number) => (which === 'all' || which === k ? optimal.get(`${w}|${k}`) ?? actual : actual);
  return games.map((g) => ({ ...g, aPts: pick(g.week, g.a, g.aPts), bPts: pick(g.week, g.b, g.bPts) }));
}

/** Flip one game's result. Points for and against stay as scored; only the win and loss change hands. */
export function flipGame(games: WGame[], week: number, a: string): WGame[] {
  return games.map((g) => {
    if (g.week !== week || (g.a !== a && g.b !== a)) return g;
    const d = Math.round(g.aPts * 100) - Math.round(g.bPts * 100);
    return d === 0 ? { ...g, force: g.a === a ? 'a' : 'b' } : { ...g, force: d > 0 ? 'b' : 'a' };
  });
}
