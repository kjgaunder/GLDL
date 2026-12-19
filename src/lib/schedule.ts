// C2 schedule generation and validation. Pure functions; also used by What If and (stage 3) officials.
export type Rng = () => number;
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function shuffle<T>(arr: T[], rng: Rng): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export type Pair = [string, string];
export type Schedule = Pair[][]; // weeks[0] = Week 1
export interface ScheduleOpts { minGap: number } // full weeks required between two meetings of the same pair
export const DEFAULT_OPTS: ScheduleOpts = { minGap: 3 };
const pk = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** 5-team single round robin with bye order given by perm (perm[r] sits out round r). */
function rr5(perm: string[]): { games: Pair[]; bye: string }[] {
  return [0, 1, 2, 3, 4].map((r) => ({ bye: perm[r], games: [[perm[(r + 1) % 5], perm[(r + 4) % 5]], [perm[(r + 2) % 5], perm[(r + 3) % 5]]] as Pair[] }));
}

/**
 * C2 divisional schedule. d1/d2: division members in prior Week-14 seed order (index i are rivals).
 * Week 1 pairs matching seeds across divisions. Each team: 8 division games (each opponent twice),
 * its rival twice, the other four cross-division teams once.
 */
export function generateDivisional(d1: string[], d2: string[], rng: Rng, opts: ScheduleOpts = DEFAULT_OPTS, maxTries = 4000): Schedule | null {
  if (d1.length !== 5 || d2.length !== 5) throw new Error('C2 needs two five-team divisions');
  const matching = (k: number): Pair[] => d1.map((t, i) => [t, d2[(i + k) % 5]] as Pair);
  const partner = (m: Pair[], t: string) => m.find((p) => p[0] === t)![1];
  for (let attempt = 0; attempt < maxTries; attempt += 200) {
    // pick two cross matchings to place in bye rounds; the rest become full cross weeks
    const pool = shuffle([0, 1, 2, 3, 4], rng); // M0 is the rival matching (second rivalry meeting)
    const [A, B, ...full] = pool.map(matching);
    const p1 = shuffle(d1, rng), p1b = shuffle(d1, rng);
    const div1a = rr5(p1), div1b = rr5(p1b);
    const div2a = rr5(p1.map((t) => partner(A, t))), div2b = rr5(p1b.map((t) => partner(B, t)));
    const divWeeks: Pair[][] = [...div1a.map((r, i) => [...r.games, ...div2a[i].games, [r.bye, div2a[i].bye] as Pair]), ...div1b.map((r, i) => [...r.games, ...div2b[i].games, [r.bye, div2b[i].bye] as Pair])];
    const rest = [...divWeeks, ...full];
    const ordered = orderWeeks([matching(0)], rest, rng, opts, 20000);
    if (ordered) return ordered.map((w) => shuffle(w, rng));
  }
  return null;
}

/** Backtracking: arrange week blocks after the fixed prefix so every rematch has minGap weeks between. */
export function orderWeeks(prefix: Pair[][], blocks: Pair[][], rng: Rng, opts: ScheduleOpts, budget: number): Schedule | null {
  const last = new Map<string, number>();
  prefix.forEach((w, i) => w.forEach(([a, b]) => last.set(pk(a, b), i)));
  const used = new Array(blocks.length).fill(false);
  const out: Pair[][] = [...prefix];
  let steps = 0;
  const place = (): boolean => {
    if (out.length === prefix.length + blocks.length) return true;
    const i = out.length;
    for (const j of shuffle(blocks.map((_, k) => k), rng)) {
      if (used[j] || ++steps > budget) continue;
      const ok = blocks[j].every(([a, b]) => { const p = last.get(pk(a, b)); return p === undefined || i - p - 1 >= opts.minGap; });
      if (!ok) continue;
      const prev = blocks[j].map(([a, b]) => last.get(pk(a, b)));
      used[j] = true; out.push(blocks[j]); blocks[j].forEach(([a, b]) => last.set(pk(a, b), i));
      if (place()) return true;
      used[j] = false; out.pop(); blocks[j].forEach(([a, b], k) => { if (prev[k] === undefined) last.delete(pk(a, b)); else last.set(pk(a, b), prev[k]!); });
    }
    return false;
  };
  return place() ? out : null;
}

/** Generic schedule (seasons before divisions): round robins, every pair meets once or twice. */
export function generateRoundRobin(teams: string[], weeks: number, rng: Rng, opts: ScheduleOpts = DEFAULT_OPTS, maxTries = 2000): Schedule | null {
  const n = teams.length;
  if (n % 2) throw new Error('Even team count required');
  const circle = (labels: string[]): Pair[][] => {
    const arr = [...labels];
    const out: Pair[][] = [];
    for (let r = 0; r < n - 1; r++) {
      out.push(Array.from({ length: n / 2 }, (_, i) => [arr[i], arr[n - 1 - i]] as Pair));
      arr.splice(1, 0, arr.pop()!);
    }
    return out;
  };
  for (let t = 0; t < maxTries; t++) {
    let all: Pair[][] = [];
    while (all.length < weeks) all = all.concat(shuffle(circle(shuffle(teams, rng)), rng));
    const s = all.slice(0, weeks);
    const counts = new Map<string, number>();
    s.flat().forEach(([a, b]) => counts.set(pk(a, b), (counts.get(pk(a, b)) ?? 0) + 1));
    if ([...counts.values()].some((c) => c > 2)) continue;
    const o = orderWeeks([], s, rng, opts, 5000);
    if (o) return o;
  }
  return null;
}

export function spacingErrors(s: Schedule, opts: ScheduleOpts): string[] {
  const last = new Map<string, number>();
  const errs: string[] = [];
  s.forEach((week, w) => week.forEach(([a, b]) => {
    const k = pk(a, b);
    const prev = last.get(k);
    if (prev !== undefined && w - prev - 1 < opts.minGap) errs.push(`${a} vs ${b}: Weeks ${prev + 1} and ${w + 1} have only ${w - prev - 1} week(s) between`);
    last.set(k, w);
  }));
  return errs;
}

/** Full C2 validation. Returns human-readable problems (empty = valid). */
export function validateDivisional(s: Schedule, d1: string[], d2: string[], opts: ScheduleOpts = DEFAULT_OPTS, checkWeek1 = true): string[] {
  const errs: string[] = [];
  const teams = [...d1, ...d2];
  const div = (t: string) => (d1.includes(t) ? 1 : 2);
  const rival = (t: string) => (d1.includes(t) ? d2[d1.indexOf(t)] : d1[d2.indexOf(t)]);
  if (s.length !== 14) errs.push(`Expected 14 weeks, found ${s.length}`);
  const total = s.reduce((n, w) => n + w.length, 0);
  if (total !== 70) errs.push(`Expected 70 games, found ${total}`);
  s.forEach((w, i) => {
    if (w.length !== 5) errs.push(`Week ${i + 1} has ${w.length} games`);
    const seen = w.flat();
    const dup = teams.filter((t) => seen.filter((x) => x === t).length !== 1);
    if (dup.length) errs.push(`Week ${i + 1}: ${dup.join(', ')} not playing exactly once`);
  });
  const meet = new Map<string, number>();
  s.flat().forEach(([a, b]) => meet.set(pk(a, b), (meet.get(pk(a, b)) ?? 0) + 1));
  for (const t of teams) for (const o of teams) {
    if (t >= o) continue;
    const c = meet.get(pk(t, o)) ?? 0;
    const want = div(t) === div(o) ? 2 : rival(t) === o ? 2 : 1;
    if (c !== want) errs.push(`${t} vs ${o}: ${c} meeting(s), expected ${want}`);
  }
  if (checkWeek1 && s[0]) for (const [a, b] of s[0]) if (rival(a) !== b) errs.push(`Week 1: ${a} vs ${b} is not a matching-seed rivalry`);
  errs.push(...spacingErrors(s, opts));
  return errs;
}

/** Per-team breakdown for display: division / rivalry / other counts. */
export function teamBreakdown(s: Schedule, d1: string[], d2: string[]) {
  const rival = (t: string) => (d1.includes(t) ? d2[d1.indexOf(t)] : d1[d2.indexOf(t)]);
  const same = (a: string, b: string) => d1.includes(a) === d1.includes(b);
  return [...d1, ...d2].map((t) => {
    const opp = s.flat().filter((p) => p.includes(t)).map((p) => (p[0] === t ? p[1] : p[0]));
    return { team: t, division: opp.filter((o) => same(t, o)).length, rivalry: opp.filter((o) => o === rival(t)).length, other: opp.filter((o) => !same(t, o) && o !== rival(t)).length };
  });
}
