// The Alternate Schedule Universe (Dec 2026): what each season would have looked like under every other schedule it could
// have had. Teams keep the real points they scored each week; only who they played changes. Each season is replayed under
// its own rules:
//  2022–2025: eight teams, 13 weeks, the round robin Sleeper builds (all seven opponents in Weeks 1–7, then Weeks 1–6 again
//   in the same order), Record > Points For > Points Against, four playoff teams, two-week rounds.
//  2026 on:   ten teams in two divisions, 14 weeks, Week 1 the season's rivalry games, then a random order of division
//   opponents twice and everyone else once, at least three weeks between rematches, and the divisional bracket (F1–F3).
// The same number always gives the same schedule, so any alternate season can be reopened, shared and replayed. Used by the
// data job (thousands at once, saved) and by the site (one at a time). No site imports here beyond plain math.
import { mulberry32, orderWeeks, shuffle, type Pair, type Rng } from './schedule';
import { rankC4 } from './standings';

export type Weekly = Record<string, number>;
export interface UniInput {
  season: string; teams: { id: string; div: 1 | 2 | null }[];
  /** real points in each finished regular-season week, by team */ reg: Weekly[]; regWeeks: number;
  /** real points in each finished playoff week, by team */ post: Weekly[];
  /** the schedule as it was played, week by week */ real: Pair[][];
  divisional: boolean; headToHead: boolean; /** who takes the punishment */ punish: 'last' | 'toilet';
}
export interface Meeting { a: string; b: string; as: number; bs: number }
export interface PostGame extends Meeting { name: string; weeks: number[]; w: string; l: string }
export interface Line { id: string; w: number; l: number; t: number; pf: number; pa: number; rank: number; /** place in the division, or overall when there are none */ seed: number }
export interface SeasonPlay {
  weeks: Meeting[][]; table: Line[]; playoffs: string[]; byes: string[]; divs: string[]; games: PostGame[];
  /** null until the season's playoff weeks have all been played */ champion: string | null; runnerUp: string | null; toilet: string[]; punished: string | null;
}

const r2 = (x: number) => Math.round(x * 100) / 100;
export const POST_WEEKS = (U: Pick<UniInput, 'divisional'>) => (U.divisional ? 3 : 4);
const circle = (ids: string[]): Pair[][] => {
  const arr = [...ids], out: Pair[][] = [];
  for (let r = 0; r < ids.length - 1; r++) { out.push(Array.from({ length: ids.length / 2 }, (_, i) => [arr[i], arr[ids.length - 1 - i]] as Pair)); arr.splice(1, 0, arr.pop()!); }
  return out;
};
/** One five-team round robin with the team at p[r] free in round r. */
const rr5 = (p: string[]) => [0, 1, 2, 3, 4].map((r) => ({ free: p[r], games: [[p[(r + 1) % 5], p[(r + 4) % 5]], [p[(r + 2) % 5], p[(r + 3) % 5]]] as Pair[] }));

/** A valid schedule for the season, from a number. null in the rare case the spacing rule can't be met from that start. */
export function altSchedule(U: UniInput, seed: number): Pair[][] | null {
  const rng = mulberry32(seed), ids = U.teams.map((t) => t.id);
  if (!U.divisional) { const once = shuffle(circle(shuffle(ids, rng)), rng), out: Pair[][] = []; while (out.length < U.regWeeks) out.push(once[out.length % once.length]); return out; }
  for (let k = 0; k < 40; k++) { const s = divisional(U, rng); if (s) return s; }
  return null;
}
function divisional(U: UniInput, rng: Rng): Pair[][] | null {
  const d1 = shuffle(U.teams.filter((t) => t.div === 1).map((t) => t.id), rng), d2 = shuffle(U.teams.filter((t) => t.div === 2).map((t) => t.id), rng);
  // the 25 cross-division games as five full sets; two sets fill in the weeks when each division has a team free
  const sets = shuffle([0, 1, 2, 3, 4], rng).map((k) => d1.map((t, i) => [t, d2[(i + k) % 5]] as Pair)), partner = (m: Pair[], t: string) => m.find((p) => p[0] === t)![1];
  const half = (m: Pair[]) => { const p = shuffle(d1, rng), a = rr5(p), b = rr5(p.map((t) => partner(m, t))); return a.map((r, i) => [...r.games, ...b[i].games, [r.free, b[i].free] as Pair]); };
  return orderWeeks([U.real[0]], [...half(sets[0]), ...half(sets[1]), ...sets.slice(2)], rng, { minGap: 3 }, 4000);
}

/** Everything that follows from a schedule: results, standings, bracket and champion. */
export function playSeason(U: UniInput, sched: Pair[][]): SeasonPlay {
  const n = U.reg.length, line = new Map(U.teams.map((t) => [t.id, { key: t.id, wins: 0, losses: 0, ties: 0, pf: 0, pa: 0 }]));
  const weeks = sched.slice(0, n).map((wk, w) => wk.map(([a, b]): Meeting => ({ a, b, as: U.reg[w][a] ?? 0, bs: U.reg[w][b] ?? 0 })));
  for (const wk of weeks) for (const g of wk) {
    const x = line.get(g.a)!, y = line.get(g.b)!; x.pf += g.as; x.pa += g.bs; y.pf += g.bs; y.pa += g.as;
    if (g.as > g.bs) { x.wins++; y.losses++; } else if (g.bs > g.as) { y.wins++; x.losses++; } else { x.ties++; y.ties++; }
  }
  const all = [...line.values()]; for (const t of all) { t.pf = r2(t.pf); t.pa = r2(t.pa); }
  const h2h = U.headToHead ? weeks.flat().map((g) => ({ a: g.a, b: g.b, aPts: g.as, bPts: g.bs })) : [], opt = { headToHead: U.headToHead };
  const overall = rankC4(all, h2h, [], opt).map((r) => r.team.key), rank = new Map(overall.map((k, i) => [k, i + 1]));
  const div = [1, 2].map((d) => (U.divisional ? rankC4(U.teams.filter((t) => t.div === d).map((t) => line.get(t.id)!), h2h, [], opt).map((r) => r.team.key) : []));
  const seed = new Map(U.divisional ? div.flatMap((d) => d.map((k, i) => [k, i + 1] as const)) : overall.map((k, i) => [k, i + 1] as const));
  const table = overall.map((id): Line => { const t = line.get(id)!; return { id, w: t.wins, l: t.losses, t: t.ties, pf: t.pf, pa: t.pa, rank: rank.get(id)!, seed: seed.get(id)! }; });
  const out: SeasonPlay = { weeks, table, playoffs: U.divisional ? [...div[0].slice(0, 3), ...div[1].slice(0, 3)] : overall.slice(0, 4), byes: U.divisional ? [div[0][0], div[1][0]] : [], divs: U.divisional ? [div[0][0], div[1][0]] : [], games: [], champion: null, runnerUp: null, toilet: [], punished: null };
  if (n < U.regWeeks) return out;
  if (U.punish === 'last') out.punished = overall[overall.length - 1];
  // a game over some playoff weeks (0 = the first); ties go to the better regular season
  const game = (name: string, a: string, b: string, ws: number[]): PostGame | null => {
    if (ws.some((w) => !U.post[w])) return null;
    const pts = (k: string) => r2(ws.reduce((s, w) => s + (U.post[w][k] ?? 0), 0)), as = pts(a), bs = pts(b), better = seed.get(a)! !== seed.get(b)! ? seed.get(a)! < seed.get(b)! : rank.get(a)! < rank.get(b)!, win = as > bs || (as === bs && better);
    const g = { name, a, b, as, bs, weeks: ws.map((w) => U.regWeeks + 1 + w), w: win ? a : b, l: win ? b : a }; out.games.push(g); return g;
  };
  if (U.divisional) {
    const wc = div.map((d, i) => game(`Division ${i + 1} wild card`, d[1], d[2], [0])), lo = div.map((d, i) => game(`Division ${i + 1} Toilet Bowl opener`, d[3], d[4], [0]));
    if (!wc[0] || !wc[1] || !lo[0] || !lo[1]) return out;
    const sf = div.map((d, i) => game(`Division ${i + 1} final`, d[0], wc[i]!.w, [1])), tb = game('Toilet Bowl', lo[0].l, lo[1].l, [1]);
    out.toilet = [lo[0].l, lo[1].l]; if (tb) out.punished = tb.l;
    if (!sf[0] || !sf[1]) return out;
    const f = game('Championship', sf[0].w, sf[1].w, [2]); if (f) { out.champion = f.w; out.runnerUp = f.l; }
  } else {
    const s1 = game('Semifinal', overall[0], overall[3], [0, 1]), s2 = game('Semifinal', overall[1], overall[2], [0, 1]), l1 = game('Toilet Bowl opener', overall[4], overall[7], [0, 1]), l2 = game('Toilet Bowl opener', overall[5], overall[6], [0, 1]);
    if (!s1 || !s2 || !l1 || !l2) return out;
    const f = game('Championship', s1.w, s2.w, [2, 3]), tb = game('Toilet Bowl', l1.l, l2.l, [2, 3]);
    out.toilet = [l1.l, l2.l]; if (tb && U.punish === 'toilet') out.punished = tb.l;
    if (f) { out.champion = f.w; out.runnerUp = f.l; }
  }
  return out;
}

export interface UniTeam {
  id: string; /** the real season */ w: number; l: number; rank: number; made: boolean;
  /** how many simulations ended with 0, 1, 2 … wins */ hist: number[]; avg: number; mode: number;
  /** simulations in which it finished first, last, won its division, had a bye, made the playoffs, reached the final, won it all, reached the Toilet Bowl final, took the punishment */
  first: number; last: number; div: number; bye: number; po: number; fin: number; ti: number; toil: number; pun: number;
  /** share of simulations in which it won more games than it really did (ties count half): how hard the real schedule was */ harder: number;
  /** the most and fewest wins any schedule could give it, and whether a simulation got there */ best: number; worst: number; bestSeen: number; worstSeen: number;
  /** simulations to open: its best and worst seasons, and one it won */ seeds: { best: number; worst: number; title: number | null };
  /** weeks that moved its record most: +0.8 is a win it would lose to 80% of the league */ swings: { week: number; d: number }[];
}
export interface Universe {
  v: number; season: string; sims: number; seed0: number; weeks: number; full: boolean; post: boolean; teams: UniTeam[]; champion: string | null;
  /** the most common playoff field and final, with how many simulations had them and one to open */ field: { ids: string[]; n: number; seed: number } | null; final: { ids: string[]; n: number; seed: number } | null;
}
export const UNIVERSE_V = 1, SEED0 = 1_000_000;

export function simulateUniverse(U: UniInput, sims = 10_000, seed0 = SEED0): Universe {
  const W = U.reg.length, real = playSeason(U, U.real), at = new Map(U.teams.map((t, i) => [t.id, i]));
  const T = U.teams.map((t): UniTeam & { sum: number; more: number; same: number } => {
    const r = real.table.find((x) => x.id === t.id)!, [worst, best] = winRange(U, t.id);
    return { id: t.id, w: r.w, l: r.l, rank: r.rank, made: real.playoffs.includes(t.id), hist: Array(W + 1).fill(0), avg: 0, mode: 0, first: 0, last: 0, div: 0, bye: 0, po: 0, fin: 0, ti: 0, toil: 0, pun: 0, harder: 0, best, worst, bestSeen: -1, worstSeen: 99, seeds: { best: 0, worst: 0, title: null }, swings: swings(U, t.id), sum: 0, more: 0, same: 0 };
  });
  const fields = new Map<string, { n: number; seed: number }>(), finals = new Map<string, { n: number; seed: number }>(); let done = 0, post = false;
  const note = (m: typeof fields, k: string, seed: number) => { const e = m.get(k); if (e) e.n++; else m.set(k, { n: 1, seed }); };
  for (let i = 0; done < sims && i < sims * 2; i++) {
    const seed = seed0 + i, s = altSchedule(U, seed); if (!s) continue; done++;
    const p = playSeason(U, s);
    p.table.forEach((x, k) => {
      const t = T[at.get(x.id)!]; t.hist[x.w]++; t.sum += x.w; if (x.w > t.w) t.more++; else if (x.w === t.w) t.same++;
      if (k === 0) t.first++; if (k === p.table.length - 1) t.last++;
      const won = p.champion === x.id; if (x.w > t.bestSeen) { t.bestSeen = x.w; t.seeds.best = seed; } if (x.w < t.worstSeen) { t.worstSeen = x.w; t.seeds.worst = seed; }
      if (won) { t.ti++; t.seeds.title ??= seed; }
    });
    for (const k of p.divs) T[at.get(k)!].div++; for (const k of p.byes) T[at.get(k)!].bye++; for (const k of p.playoffs) T[at.get(k)!].po++; for (const k of p.toilet) T[at.get(k)!].toil++;
    if (p.punished) T[at.get(p.punished)!].pun++;
    if (p.champion && p.runnerUp) { post = true; T[at.get(p.champion)!].fin++; T[at.get(p.runnerUp)!].fin++; note(finals, [p.champion, p.runnerUp].sort().join('|'), seed); }
    if (W === U.regWeeks) note(fields, [...p.playoffs].sort().join('|'), seed);
  }
  const top = (m: typeof fields) => { const e = [...m].sort((a, b) => b[1].n - a[1].n)[0]; return e ? { ids: e[0].split('|'), n: e[1].n, seed: e[1].seed } : null; };
  return { v: UNIVERSE_V, season: U.season, sims: done, seed0, weeks: W, full: W === U.regWeeks, post, champion: real.champion, field: top(fields), final: top(finals),
    teams: T.map(({ sum, more, same, ...t }) => ({ ...t, avg: r2(sum / done), mode: t.hist.indexOf(Math.max(...t.hist)), harder: Math.round(((more + same / 2) / done) * 1000) / 1000 })) };
}

/** Which weeks moved its record: the result it got, less the share of the league its score would have beaten that week. */
export function swings(U: UniInput, id: string): { week: number; d: number }[] {
  return U.reg.map((wk, w) => {
    const me = wk[id] ?? 0, others = U.teams.filter((t) => t.id !== id).map((t) => wk[t.id] ?? 0), g = U.real[w]?.find((p) => p.includes(id)); if (!g) return { week: w + 1, d: 0 };
    const op = wk[g[0] === id ? g[1] : g[0]] ?? 0, share = others.reduce((s, x) => s + (me > x ? 1 : me === x ? 0.5 : 0), 0) / others.length;
    return { week: w + 1, d: r2((me > op ? 1 : me === op ? 0.5 : 0) - share) };
  }).filter((x) => x.d !== 0).sort((a, b) => Math.abs(b.d) - Math.abs(a.d) || a.week - b.week);
}

/** The fewest and most wins any schedule could give a team. Eight-team seasons: exact (all 5,040 orders of its seven
 *  opponents can happen). Divisional seasons: the limit over every order of its opponents, before the spacing rule, so no
 *  valid schedule can go past it. */
export function winRange(U: UniInput, id: string): [number, number] {
  const W = U.reg.length, won = (w: number, o: string) => (w < W && (U.reg[w][id] ?? 0) > (U.reg[w][o] ?? 0) ? 1 : 0), opp = U.teams.filter((t) => t.id !== id).map((t) => t.id);
  if (!U.divisional) {
    const n = opp.length, val = opp.map((_, slot) => opp.map((o) => { let s = 0; for (let w = slot; w < U.regWeeks; w += n) s += won(w, o); return s; }));
    // best and worst way to hand the opponents out over the slots
    const go = (pickBest: boolean) => { let m = new Map<number, number>([[0, 0]]); for (let s = 0; s < n; s++) { const nx = new Map<number, number>(); for (const [mask, v] of m) for (let k = 0; k < n; k++) if (!(mask & (1 << k))) { const q = mask | (1 << k), z = v + val[s][k], old = nx.get(q); if (old == null || (pickBest ? z > old : z < old)) nx.set(q, z); } m = nx; } return [...m.values()][0]; };
    return [go(false), go(true)];
  }
  const me = U.teams.find((t) => t.id === id)!, first = U.real[0].find((p) => p.includes(id))!, base = won(0, first[0] === id ? first[1] : first[0]);
  const need: number[] = opp.map((o) => (U.teams.find((t) => t.id === o)!.div === me.div ? 2 : 1)), mul = need.map((_, i) => need.slice(0, i).reduce((s: number, x) => s * (x + 1), 1));
  const go = (pickBest: boolean) => { let m = new Map<number, number>([[0, base]]); for (let w = 1; w < W; w++) { const nx = new Map<number, number>(); for (const [st, v] of m) for (let k = 0; k < opp.length; k++) { if (Math.floor(st / mul[k]) % (need[k] + 1) >= need[k]) continue; const q = st + mul[k], z = v + won(w, opp[k]), old = nx.get(q); if (old == null || (pickBest ? z > old : z < old)) nx.set(q, z); } m = nx; } return pickBest ? Math.max(...m.values()) : Math.min(...m.values()); };
  return [go(false), go(true)];
}
