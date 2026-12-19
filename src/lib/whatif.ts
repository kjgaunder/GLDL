// What If: replay a season's completed weeks under a different valid schedule. Each manager keeps
// their actual weekly score; only opponents change. Official data is never modified.
import { rankC4, type H2HGame, type StandTeam } from './standings';
import { generateDivisional, generateRoundRobin, mulberry32, shuffle, type Schedule } from './schedule';

export interface WTeam { key: string; div: number | null; seedOrder?: number } // seedOrder: prior-season seed (for Rivalry Week)

export function replay(teams: WTeam[], scores: Map<string, Map<number, number>>, schedule: Schedule, weeks: number, headToHead = true) {
  const st = new Map<string, StandTeam>(teams.map((t) => [t.key, { key: t.key, wins: 0, losses: 0, ties: 0, pf: 0, pa: 0 }]));
  const h2h: H2HGame[] = [];
  schedule.slice(0, weeks).forEach((wk, i) => {
    for (const [a, b] of wk) {
      const pa = scores.get(a)?.get(i + 1), pb = scores.get(b)?.get(i + 1);
      if (pa == null || pb == null) continue;
      const A = st.get(a)!, B = st.get(b)!;
      A.pf += pa; A.pa += pb; B.pf += pb; B.pa += pa;
      if (pa > pb) { A.wins++; B.losses++; } else if (pb > pa) { B.wins++; A.losses++; } else { A.ties++; B.ties++; }
      h2h.push({ a, b, aPts: pa, bPts: pb });
    }
  });
  const divs = [...new Set(teams.map((t) => t.div))];
  const seed = new Map<string, number>();
  if (divs.length > 1 && divs.every((d) => d != null)) for (const d of divs) rankC4(teams.filter((t) => t.div === d).map((t) => st.get(t.key)!), h2h, [], { headToHead }).forEach((r) => seed.set(r.team.key, r.rank));
  else rankC4([...st.values()], h2h, [], { headToHead }).forEach((r) => seed.set(r.team.key, r.rank));
  return { st, seed };
}

export type WhatIfMode = 'reshuffle' | 'new';

/** Same opponents, different weeks: permutes the season's actual weekly matchups. */
export function reshuffleWeeks(actual: Schedule, seed: number): Schedule {
  return shuffle(actual, mulberry32(seed));
}

export function makeSchedule(teams: WTeam[], weeks: number, seed: number, minGap = 3, mode: WhatIfMode = 'new', actual?: Schedule): Schedule | null {
  if (mode === 'reshuffle' && actual) return reshuffleWeeks(actual, seed);
  const rng = mulberry32(seed);
  const divs = [...new Set(teams.map((t) => t.div))];
  if (divs.length === 2 && teams.length === 10 && weeks === 14) {
    const order = (d: number | null) => teams.filter((t) => t.div === d).sort((a, b) => (a.seedOrder ?? 9) - (b.seedOrder ?? 9)).map((t) => t.key);
    return generateDivisional(order(divs[0]), order(divs[1]), rng, { minGap });
  }
  return generateRoundRobin(teams.map((t) => t.key), weeks, rng, { minGap: Math.min(minGap, 2) });
}

/** Distribution over many alternate schedules. playoffCut: seeds that qualify (per division if divisional). */
export function distribution(teams: WTeam[], scores: Map<string, Map<number, number>>, weeks: number, runs: number, playoffCut: number, schedWeeks: number, mode: WhatIfMode = 'new', actual?: Schedule, headToHead = true) {
  const acc = new Map(teams.map((t) => [t.key, { wins: [] as number[], playoffs: 0 }]));
  let done = 0;
  for (let i = 0; i < runs; i++) {
    const s = makeSchedule(teams, schedWeeks, 1000 + i, 3, mode, actual);
    if (!s) continue;
    const r = replay(teams, scores, s, weeks, headToHead);
    done++;
    for (const t of teams) { const a = acc.get(t.key)!; a.wins.push(r.st.get(t.key)!.wins); if (r.seed.get(t.key)! <= playoffCut) a.playoffs++; }
  }
  return { runs: done, rows: teams.map((t) => { const a = acc.get(t.key)!; const w = [...a.wins].sort((x, y) => x - y); return { key: t.key, mean: w.reduce((s, x) => s + x, 0) / Math.max(1, w.length), min: w[0] ?? 0, max: w[w.length - 1] ?? 0, playoffPct: done ? a.playoffs / done : 0, hist: w }; }) };
}
