// Playoff odds (Monte Carlo), proven clinches by exhaustive enumeration, and user-picked scenarios.
// Divisional format: top three per division qualify, No. 1 seeds get byes (F1). Seeds use C4.
import { rankC4, type H2HGame, type StandTeam } from './standings';
import { mulberry32, type Rng } from './schedule';

export interface OTeam { key: string; div: number; ppg: number; sd: number }
export interface Played { a: string; b: string; aPts: number; bPts: number }
export interface Remaining { a: string; b: string; week: number }

function seeds(teams: OTeam[], games: Played[], coin: string[] = [], headToHead = true) {
  const st = new Map<string, StandTeam>(teams.map((t) => [t.key, { key: t.key, wins: 0, losses: 0, ties: 0, pf: 0, pa: 0 }]));
  for (const g of games) {
    const a = st.get(g.a)!, b = st.get(g.b)!;
    a.pf += g.aPts; a.pa += g.bPts; b.pf += g.bPts; b.pa += g.aPts;
    if (g.aPts > g.bPts) { a.wins++; b.losses++; } else if (g.bPts > g.aPts) { b.wins++; a.losses++; } else { a.ties++; b.ties++; }
  }
  const h2h: H2HGame[] = games;
  const divs = [...new Set(teams.map((t) => t.div))].sort();
  const seedOf = new Map<string, number>();
  for (const d of divs) rankC4(teams.filter((t) => t.div === d).map((t) => st.get(t.key)!), h2h, coin, { headToHead }).forEach((r) => seedOf.set(r.team.key, r.rank));
  return { seedOf, st };
}

function normal(rng: Rng) { let u = 0, v = 0; while (!u) u = rng(); while (!v) v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

export interface OddsRow { key: string; playoff: number; bye: number; seedDist: number[]; avgWins: number; /** for each game left: the chance if side a wins it, and if side b does (null when it never happened) */ given: [number | null, number | null][] }

/**
 * Simulated odds: remaining games are scored from each team's season mean and standard deviation
 * (sd floored at 15 points; mean shrunk 30% toward the league average to account for small samples).
 */
export function simulate(teams: OTeam[], played: Played[], remaining: Remaining[], runs = 5000, seed = 20261219, cut = 3, byeCut = 1, headToHead = true, /** games to also try the other way round in every run, so what one result is worth isn't lost in the noise */ flip: number[] = []): OddsRow[] {
  const rng = mulberry32(seed);
  const avg = teams.reduce((s, t) => s + t.ppg, 0) / teams.length;
  const model = new Map(teams.map((t) => [t.key, { m: 0.7 * t.ppg + 0.3 * avg, s: Math.max(15, t.sd) }]));
  const acc = new Map(teams.map((t) => [t.key, { p: 0, b: 0, w: 0, seeds: Array(6).fill(0) as number[], g: remaining.map(() => [0, 0, 0, 0]) }]));
  for (let r = 0; r < runs; r++) {
    const sim: Played[] = remaining.map((g) => {
      const ma = model.get(g.a)!, mb = model.get(g.b)!;
      return { a: g.a, b: g.b, aPts: Math.max(40, ma.m + ma.s * normal(rng)), bPts: Math.max(40, mb.m + mb.s * normal(rng)) };
    });
    const { seedOf, st } = seeds(teams, [...played, ...sim], [], headToHead);
    for (const t of teams) {
      const a = acc.get(t.key)!, s = seedOf.get(t.key)!;
      if (s <= cut) a.p++; if (s <= byeCut) a.b++; if (s <= 6) a.seeds[s - 1]++; a.w += st.get(t.key)!.wins;
      for (let i = 0; i < sim.length; i++) { const k = sim[i].aPts > sim[i].bPts ? 0 : 2, c = a.g[i]; c[k + 1]++; if (s <= cut) c[k]++; }
    }
    for (const i of flip) {
      const was = sim[i]; sim[i] = { ...was, aPts: was.bPts, bPts: was.aPts }; const alt = seeds(teams, [...played, ...sim], [], headToHead).seedOf, k = was.aPts > was.bPts ? 2 : 0; sim[i] = was;
      for (const t of teams) { const c = acc.get(t.key)!.g[i]; c[k + 1]++; if (alt.get(t.key)! <= cut) c[k]++; }
    }
  }
  return teams.map((t) => { const a = acc.get(t.key)!; return { key: t.key, playoff: a.p / runs, bye: a.b / runs, seedDist: a.seeds.map((x) => x / runs), avgWins: a.w / runs, given: a.g.map(([ia, na, ib, nb]) => [na ? ia / na : null, nb ? ib / nb : null] as [number | null, number | null]) }; });
}

export type Proof = 'clinched-bye' | 'clinched' | 'eliminated' | 'alive' | 'too-early';

/**
 * Mathematical status. Enumerates every win/loss outcome of the remaining games (≤ 16 games).
 * Any tie in the standings that would fall to Points For or later is treated as going against the
 * team being tested (pessimistic for clinching, optimistic for elimination), so nothing is shown as
 * clinched or eliminated unless it holds regardless of scores.
 */
export function proveStatus(teams: OTeam[], played: Played[], remaining: Remaining[], cut = 3, byeCut = 1, headToHead = true): Map<string, Proof> {
  const out = new Map<string, Proof>();
  if (remaining.length > 16) { teams.forEach((t) => out.set(t.key, 'too-early')); return out; }
  const best = new Map(teams.map((t) => [t.key, 99])), worst = new Map(teams.map((t) => [t.key, 0]));
  const n = remaining.length;
  for (let mask = 0; mask < 1 << n; mask++) {
    const outcome: Played[] = remaining.map((g, i) => ((mask >> i) & 1 ? { a: g.a, b: g.b, aPts: 1, bPts: 0 } : { a: g.a, b: g.b, aPts: 0, bPts: 1 }));
    // Records and head-to-head from the outcome; points-based tiebreaks unresolved.
    const rec = new Map(teams.map((t) => [t.key, { w: 0, l: 0, t: 0 }]));
    const all = [...played.map((g) => ({ ...g })), ...outcome];
    for (const g of all) { const a = rec.get(g.a)!, b = rec.get(g.b)!; if (g.aPts > g.bPts) { a.w++; b.l++; } else if (g.bPts > g.aPts) { b.w++; a.l++; } else { a.t++; b.t++; } }
    for (const d of [...new Set(teams.map((t) => t.div))]) {
      const div = teams.filter((t) => t.div === d);
      for (const t of div) {
        const pct = (k: string) => { const r = rec.get(k)!; const g = r.w + r.l + r.t; return g ? (r.w + r.t / 2) / g : 0; };
        const above = div.filter((o) => o.key !== t.key && pct(o.key) > pct(t.key) + 1e-9).length;
        const tied = div.filter((o) => o.key !== t.key && Math.abs(pct(o.key) - pct(t.key)) < 1e-9);
        // head-to-head within a tied group can only be trusted if it decides fully; otherwise assume the worst/best
        const h2hBeats = (x: string, y: string) => { if (!headToHead) return 0;
          let wx = 0, wy = 0; for (const g of all) { if (g.a === x && g.b === y) { if (g.aPts > g.bPts) wx++; else if (g.bPts > g.aPts) wy++; } if (g.a === y && g.b === x) { if (g.aPts > g.bPts) wy++; else if (g.bPts > g.aPts) wx++; } } return wx > wy ? 1 : wy > wx ? -1 : 0; };
        const tiedLosing = tied.filter((o) => h2hBeats(t.key, o.key) <= 0).length; // pessimistic
        const tiedWinning = tied.filter((o) => h2hBeats(t.key, o.key) < 0).length; // optimistic
        const worstSeed = 1 + above + (tied.length > 1 ? tied.length : tiedLosing);
        const bestSeed = 1 + above + (tied.length > 1 ? 0 : tiedWinning);
        worst.set(t.key, Math.max(worst.get(t.key)!, worstSeed));
        best.set(t.key, Math.min(best.get(t.key)!, bestSeed));
      }
    }
  }
  for (const t of teams) {
    const w = worst.get(t.key)!, b = best.get(t.key)!;
    out.set(t.key, byeCut && w <= byeCut ? 'clinched-bye' : w <= cut ? 'clinched' : b > cut ? 'eliminated' : 'alive');
  }
  return out;
}

/** Scenario: visitor picks winners; scores assumed at each team's average (so PF tiebreaks are estimates). */
export function scenario(teams: OTeam[], played: Played[], remaining: Remaining[], picks: Record<string, string>, headToHead = true) {
  const assumed: Played[] = [];
  let unresolved = 0;
  for (const g of remaining) {
    const id = `${g.week}:${g.a}:${g.b}`;
    const w = picks[id];
    const ta = teams.find((t) => t.key === g.a)!, tb = teams.find((t) => t.key === g.b)!;
    if (!w) { unresolved++; continue; }
    const hi = Math.max(ta.ppg, tb.ppg) + 1, lo = Math.min(ta.ppg, tb.ppg);
    assumed.push(w === g.a ? { a: g.a, b: g.b, aPts: hi, bPts: lo } : { a: g.a, b: g.b, aPts: lo, bPts: hi });
  }
  const { seedOf, st } = seeds(teams, [...played, ...assumed], [], headToHead);
  return { seedOf, st, unresolved };
}
