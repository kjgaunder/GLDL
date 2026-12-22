// Playoff picture: exact scenarios for the rest of the regular season. Every win/loss combination of the
// remaining games is checked (or, with more than 16 games left, 20,000 random combinations). Seeds use
// division records and head-to-head; a tie that would fall to Points For can't be known ahead of time, so it
// counts as "tiebreaker" (half in) and never as clinched or eliminated.
import type { OTeam, Played, Remaining } from './odds';

export type Fate = 'bye' | 'in' | 'tb' | 'out';
interface Range { best: number; worst: number }

/** Seed range for every team in one complete set of results (pessimistic/optimistic on unresolvable ties). */
export function seedRanges(teams: OTeam[], all: Played[], headToHead: boolean): Map<string, Range> {
  const rec = new Map(teams.map((t) => [t.key, { w: 0, l: 0, t: 0 }]));
  for (const g of all) { const a = rec.get(g.a), b = rec.get(g.b); if (!a || !b) continue; if (g.aPts > g.bPts) { a.w++; b.l++; } else if (g.bPts > g.aPts) { b.w++; a.l++; } else { a.t++; b.t++; } }
  const pct = (k: string) => { const r = rec.get(k)!; const n = r.w + r.l + r.t; return n ? (r.w + r.t / 2) / n : 0; };
  const h2h = (x: string, y: string) => { if (!headToHead) return 0; let wx = 0, wy = 0; for (const g of all) { if (g.a === x && g.b === y) { if (g.aPts > g.bPts) wx++; else if (g.bPts > g.aPts) wy++; } else if (g.a === y && g.b === x) { if (g.aPts > g.bPts) wy++; else if (g.bPts > g.aPts) wx++; } } return wx > wy ? 1 : wy > wx ? -1 : 0; };
  const out = new Map<string, Range>();
  for (const d of new Set(teams.map((t) => t.div))) {
    const div = teams.filter((t) => t.div === d);
    for (const t of div) {
      const p = pct(t.key);
      const above = div.filter((o) => o.key !== t.key && pct(o.key) > p + 1e-9).length;
      const tied = div.filter((o) => o.key !== t.key && Math.abs(pct(o.key) - p) < 1e-9);
      if (tied.length === 0) { out.set(t.key, { best: above + 1, worst: above + 1 }); continue; }
      if (tied.length === 1) { const h = h2h(t.key, tied[0].key); out.set(t.key, { best: above + 1 + (h < 0 ? 1 : 0), worst: above + 1 + (h > 0 ? 0 : 1) }); continue; }
      out.set(t.key, { best: above + 1, worst: above + 1 + tied.length }); // 3+ way ties: anything can happen on points
    }
  }
  return out;
}
export const fateOf = (r: Range, cut: number, byeCut: number): Fate => (byeCut && r.worst <= byeCut ? 'bye' : r.worst <= cut ? 'in' : r.best > cut ? 'out' : 'tb');
const inScore = (f: Fate) => (f === 'bye' || f === 'in' ? 1 : f === 'tb' ? 0.5 : 0);

function rng(seed: number) { let x = seed >>> 0 || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }; }

export interface Picture {
  exact: boolean; runs: number; games: Remaining[];
  share: Map<string, number>; // share of outcomes in the playoffs (tiebreaker counts half)
  byeShare: Map<string, number>;
  /** for team k and game i: in-share when side a wins / when side b wins */
  cond: Map<string, [number, number][]>;
  /** next week's games and, for each team, the status for every combination of next week's results */
  next: { week: number; idx: number[]; status: Map<string, ('clinched' | 'eliminated' | 'alive' | 'tb')[]>; byeStatus: Map<string, ('clinched' | 'no' | 'alive')[]>; last: boolean } | null;
}

/** Runs every remaining combination once and collects everything the page needs. */
export function analyze(teams: OTeam[], played: Played[], remaining: Remaining[], cut: number, byeCut: number, headToHead: boolean, limit = 16, samples = 20000): Picture {
  const n = remaining.length, exact = n <= limit;
  const runs = exact ? 1 << n : samples;
  const share = new Map(teams.map((t) => [t.key, 0])), byeShare = new Map(teams.map((t) => [t.key, 0]));
  const cs = new Map(teams.map((t) => [t.key, remaining.map(() => [0, 0, 0, 0])])); // sumA, cntA, sumB, cntB
  const nextWeek = n ? Math.min(...remaining.map((g) => g.week)) : 0;
  const idx = remaining.map((g, i) => (g.week === nextWeek ? i : -1)).filter((i) => i >= 0);
  const last = remaining.every((g) => g.week === nextWeek);
  const combos = 1 << idx.length;
  const flags = new Map(teams.map((t) => [t.key, Array.from({ length: combos }, () => ({ allIn: true, allOut: true, anyTb: false, allBye: true, noBye: true }))]));
  const rand = rng(20261221);
  const base = played.slice();
  const res: Played[] = remaining.map((g) => ({ a: g.a, b: g.b, aPts: 0, bPts: 0 }));
  for (let run = 0; run < runs; run++) {
    let combo = 0;
    for (let i = 0; i < n; i++) {
      const aWins = exact ? ((run >> i) & 1) === 1 : rand() < 0.5;
      res[i].aPts = aWins ? 1 : 0; res[i].bPts = aWins ? 0 : 1;
    }
    idx.forEach((gi, j) => { if (res[gi].aPts > 0) combo |= 1 << j; });
    const ranges = seedRanges(teams, base.concat(res), headToHead);
    for (const t of teams) {
      const f = fateOf(ranges.get(t.key)!, cut, byeCut), s = inScore(f);
      share.set(t.key, share.get(t.key)! + s);
      const r = ranges.get(t.key)!;
      if (byeCut && r.worst <= byeCut) byeShare.set(t.key, byeShare.get(t.key)! + 1); else if (byeCut && r.best <= byeCut) byeShare.set(t.key, byeShare.get(t.key)! + 0.5);
      const c = cs.get(t.key)!;
      for (let i = 0; i < n; i++) { const k = res[i].aPts > 0 ? 0 : 2; c[i][k] += s; c[i][k + 1]++; }
      if (exact) {
        const fl = flags.get(t.key)![combo];
        if (f === 'out' || f === 'tb') fl.allIn = false;
        if (f !== 'out') fl.allOut = false;
        if (f === 'tb') fl.anyTb = true;
        if (!(byeCut && r.worst <= byeCut)) fl.allBye = false;
        if (byeCut && r.best <= byeCut) fl.noBye = false;
      }
    }
  }
  const cond = new Map(teams.map((t) => [t.key, cs.get(t.key)!.map(([sa, na, sb, nb]) => [na ? sa / na : 0, nb ? sb / nb : 0] as [number, number])]));
  for (const t of teams) { share.set(t.key, share.get(t.key)! / runs); byeShare.set(t.key, byeShare.get(t.key)! / runs); }
  let next: Picture['next'] = null;
  if (exact && n) {
    const status = new Map(teams.map((t) => [t.key, flags.get(t.key)!.map((f) => (f.allIn ? 'clinched' : f.allOut ? 'eliminated' : last && f.anyTb ? 'tb' : 'alive') as 'clinched' | 'eliminated' | 'alive' | 'tb')]));
    const byeStatus = new Map(teams.map((t) => [t.key, flags.get(t.key)!.map((f) => (f.allBye ? 'clinched' : f.noBye ? 'no' : 'alive') as 'clinched' | 'no' | 'alive')]));
    next = { week: nextWeek, idx, status, byeStatus, last };
  }
  return { exact, runs, games: remaining, share, byeShare, cond, next };
}

// ---- plain-English conditions ----
export interface Lit { game: number; aWins: boolean } // game = position in next.idx
const covers = (combo: number, lits: Lit[]) => lits.every((l) => (((combo >> l.game) & 1) === 1) === l.aWins);

/** Smallest description of the combinations where `hit` is true: single results OR'd together, then pairs
 *  (two results that both have to happen). null when it takes more than that to say. */
export function describe(size: number, hit: (combo: number) => boolean): { any: Lit[][]; all: boolean; none: boolean } | null {
  const combos = 1 << size;
  const target = Array.from({ length: combos }, (_, c) => hit(c));
  if (target.every(Boolean)) return { any: [], all: true, none: false };
  if (!target.some(Boolean)) return { any: [], all: false, none: true };
  const lits: Lit[] = []; for (let g = 0; g < size; g++) lits.push({ game: g, aWins: true }, { game: g, aWins: false });
  const sufficient = (ls: Lit[]) => { let any = false; for (let c = 0; c < combos; c++) if (covers(c, ls)) { any = true; if (!target[c]) return false; } return any; };
  const singles = lits.filter((l) => sufficient([l])).map((l) => [l]);
  const pairs: Lit[][] = [];
  for (let i = 0; i < lits.length; i++) for (let j = i + 1; j < lits.length; j++) {
    if (lits[i].game === lits[j].game) continue;
    if (singles.some((s) => s[0] === lits[i] || s[0] === lits[j])) continue;
    if (sufficient([lits[i], lits[j]])) pairs.push([lits[i], lits[j]]);
  }
  const terms = [...singles, ...pairs];
  const covered = Array.from({ length: combos }, (_, c) => terms.some((t) => covers(c, t)));
  if (target.every((t, c) => t === covered[c])) return { any: terms, all: false, none: false };
  return null;
}

// ---- one team's lines for next week (used by the Playoff picture, team pages and Home) ----
export interface RaceLines { already: 'clinched' | 'eliminated' | null; clinch: string | null; elim: string | null; bye: string | null; week: number }
export function raceLines(pic: Picture, focus: string, nm: (k: string) => string, short: string, byeCut: number): RaceLines | null {
  const n = pic.next; if (!n) return null;
  const st = n.status.get(focus)!, by = n.byeStatus.get(focus)!;
  const lit = (l: Lit) => { const g = pic.games[n.idx[l.game]]; const w = l.aWins ? g.a : g.b, lo = l.aWins ? g.b : g.a; return w === focus ? 'a win' : lo === focus ? 'a loss' : `a ${nm(lo)} loss`; };
  const say = (d: ReturnType<typeof describe>, verb: string) => (!d ? `${short} ${verb} in some combinations of Week ${n.week} results.` : d.all ? `${short} ${verb} no matter what happens in Week ${n.week}.` : d.none ? null : `${short} ${verb} with ${d.any.map((t) => t.map(lit).join(' AND ')).join(' OR ')}.`);
  const already = st.every((s) => s === 'clinched') ? 'clinched' : st.every((s) => s === 'eliminated') ? 'eliminated' : null;
  return {
    already, week: n.week,
    clinch: already ? null : say(describe(n.idx.length, (c) => st[c] === 'clinched'), n.last ? 'makes the playoffs' : 'clinches a playoff spot'),
    elim: already ? null : say(describe(n.idx.length, (c) => st[c] === 'eliminated'), 'is eliminated'),
    bye: byeCut && !by.every((s) => s === 'clinched') && by.some((s) => s === 'clinched') ? say(describe(n.idx.length, (c) => by[c] === 'clinched'), 'clinches the bye') : null,
  };
}
