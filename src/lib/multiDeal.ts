// Trades with any number of teams, pieces going in any direction (4.3). The finder used to stop at three teams in a
// loop; the calculator never had that limit, so now neither does the search. It works backwards from what I want:
// the owner has to be paid by someone, that team has to be paid by someone, and the last one is paid by me. Then any
// team that comes up short can be topped up by any other team in the deal, which is what makes a deal "not a circle".
// Every team has to come out at "worth asking" or better, and a bigger deal is only kept when a smaller one can't do it.
import { findTrios, free, helps, judgeDeal, packs, readLeague, wants, worth, type Ask, type Eval, type Lg, type TA, type TeamInfo, type Trio } from './tradeBrain';

export interface Move { a: TA; from: number; to: number }
export interface Ring {
  /** me first, then the team I pay, the team it pays, and so on round to the team that sends me what I'm after */ teams: number[]; moves: Move[];
  /** what the search was for: the player wanted, or the one being moved */ key: string; label: string; mode: 'get' | 'sell';
  mine: Eval; sides: Map<number, Eval>; level: 2 | 3; /** every team sends to one team and gets from one */ loop: boolean; score: number;
}
const isP = (a: TA) => a.kind === 'player', movable = (a: TA) => a.value > 0 && a.pos !== 'K' && a.pos !== 'DEF';
export const sends = (moves: Move[], from: number, to?: number) => moves.filter((m) => m.from === from && (to == null || m.to === to)).map((m) => m.a);
export const gets = (moves: Move[], to: number) => moves.filter((m) => m.to === to).map((m) => m.a);
export const isLoop = (teams: number[], moves: Move[]) => teams.every((t) => new Set(moves.filter((m) => m.from === t).map((m) => m.to)).size === 1 && new Set(moves.filter((m) => m.to === t).map((m) => m.from)).size === 1);
/** The pairs of teams that pass something, in the order the deal reads: [from, to, pieces]. */
export function legs(r: Pick<Ring, 'teams' | 'moves'>): [number, number, TA[]][] {
  const out: [number, number, TA[]][] = [], i = (t: number) => r.teams.indexOf(t);
  for (const m of r.moves) { const l = out.find((x) => x[0] === m.from && x[1] === m.to); if (l) l[2].push(m.a); else out.push([m.from, m.to, [m.a]]); }
  return out.sort((a, b) => i(a[0]) - i(b[0]) || i(a[1]) - i(b[1]));
}
/** The league after a many-team deal, with everything ranked again. */
export function playRing(L: Lg, r: Pick<Ring, 'moves'>): Lg {
  const t = new Map([...L.teams].map(([rid, x]) => [rid, x.list]));
  for (const m of r.moves) { t.set(m.from, t.get(m.from)!.filter((a) => a.id !== m.a.id)); t.set(m.to, [...t.get(m.to)!, m.a]); }
  return readLeague(t, L);
}
/** A three-team trade from the older search, in the general shape. */
export function trioRing(r: Trio, me: number): Ring {
  const moves: Move[] = [...r.x.map((a) => ({ a, from: me, to: r.b })), ...r.z.map((a) => ({ a, from: me, to: r.a })), ...r.y.map((a) => ({ a, from: r.b, to: r.a })), { a: r.t, from: r.a, to: me }];
  return { teams: [me, r.b, r.a], moves, key: r.t.id, label: r.t.label, mode: 'get', mine: r.mine, sides: new Map([[r.a, r.aSide], [r.b, r.bSide]]), level: Math.min(r.aSide.feas.level, r.bSide.feas.level) as 2 | 3, loop: !r.z.length, score: r.score };
}

export interface RingOpts { /** searches already answered by a smaller deal */ skip?: Set<string>; /** the most deals judged before giving up */ budget?: number; limit?: number;
  /** 4.4: the manager asked for this many teams, so a deal is shown even when a smaller one could get the same thing, the search is wider, and two teams that come up short can each be topped up */ exact?: boolean }
/** Deals of exactly `size` teams (3 or more). `looked` counts the deals judged. */
export function findRings(L: Lg, me: number, ask: Ask, names: (rid: number) => string, size: number, o: RingOpts = {}): { rings: Ring[]; looked: number; cut: boolean } {
  const M = L.teams.get(me)!, n = L.teams.size, out: Ring[] = [], skip = o.skip ?? new Set<string>(); let left = o.budget ?? 1400, looked = 0, floor = 0; // `floor`: where this target's share of the budget runs out, so one target can't use it all
  if (size < 3 || size > n) return { rings: [], looked, cut: false };
  const keep = new Set<string>([...(ask.keep ?? []), ...(L.locked ?? [])]), build = ask.aim === 'build', POS = ['QB', 'RB', 'WR', 'TE'];
  const selling = M.list.filter((a) => ask.sell?.includes(a.id)), mode: Ring['mode'] = ask.sell?.length ? 'sell' : 'get';
  const mineOk = M.list.filter((a) => movable(a) && !keep.has(a.id) && !selling.includes(a) && (ask.starters || !M.best.ids.has(a.id)));
  const spare = (T: TeamInfo) => (T.rid === me ? mineOk : free(L, T.list).filter(movable)), val = (l: TA[]) => L.combine(l.map((a) => a.value));
  const exact = !!o.exact, beam = exact || size <= 4 ? 3 : 2, maxShort = exact ? 2 : 1, memo = new Map<string, Eval>(), want = new Map<number, (a: TA) => boolean>(), wantOf = (T: TeamInfo) => { let f = want.get(T.rid); if (!f) want.set(T.rid, (f = wants(T))); return f; };
  const judge = (from: number, to: number, give: TA[], get: TA[], aim: Ask['aim'] = 'between') => {
    const k = `${from}>${to}|${aim}|${give.map((a) => a.id).sort()}|${get.map((a) => a.id).sort()}`; let e = memo.get(k);
    if (!e) { left--; looked++; memo.set(k, (e = judgeDeal(L, { me: from, them: to, give, get }, aim, names))); } return e;
  };
  /** One team's side: everything it gets against everything it sends, with whoever sends it the most as the partner. */
  const side = (moves: Move[], x: number) => { const by = new Map<number, number>(); for (const m of moves) if (m.to === x) by.set(m.from, (by.get(m.from) ?? 0) + m.a.value); const main = [...by].sort((a, b) => b[1] - a[1])[0]?.[0] ?? me; return judge(main, x, gets(moves, x), sends(moves, x)); };
  const mySide = (moves: Move[], last: number) => judge(me, last, sends(moves, me), gets(moves, me), ask.aim);
  const good = (e: Eval) => (mode === 'sell' ? e.edge > -0.12 && (build ? e.nextYear >= 0 || e.long >= 0 : e.myPpg >= -0.5) : helps(e, ask.aim));

  /** A finished chain: judge every side, and let any team top up the one that comes up short. */
  const finish = (teams: number[], moves0: Move[], key: string, label: string) => {
    let moves = moves0; const others = teams.filter((t) => t !== me), last = teams[teams.length - 1];
    let sides = new Map(others.map((t) => [t, side(moves, t)] as const)), mine = mySide(moves, last);
    let short = others.filter((t) => sides.get(t)!.feas.level < 2);
    if (short.length > maxShort || (short.length === 0 && !good(mine))) return;
    // any direction: a team that comes up short gets the smallest piece it would want from any other team in the deal
    for (let round = 0; short.length && round < maxShort; round++) {
      const X = L.teams.get(short[0])!, w = wantOf(X), used = new Set(moves.map((m) => m.a.id)); let fixed: { moves: Move[]; sides: Map<number, Eval>; mine: Eval } | null = null;
      const tries = teams.filter((g) => g !== X.rid).flatMap((g) => spare(L.teams.get(g)!).filter((a) => !used.has(a.id) && w(a)).sort((a, b) => a.value - b.value).slice(0, 3).map((a) => ({ a, g }))).sort((p, q) => p.a.value - q.a.value).slice(0, 8);
      for (const { a, g } of tries) {
        if (left <= floor) break; const m2 = [...moves, { a, from: g, to: X.rid }], s2 = new Map(others.map((t) => [t, side(m2, t)] as const)), my2 = mySide(m2, last);
        // the top-up has to fix this team without breaking a side that was fine
        if (s2.get(X.rid)!.feas.level >= 2 && others.filter((t) => s2.get(t)!.feas.level < 2).length < short.length) { fixed = { moves: m2, sides: s2, mine: my2 }; break; }
      }
      if (!fixed) return; moves = fixed.moves; sides = fixed.sides; mine = fixed.mine; short = others.filter((t) => sides.get(t)!.feas.level < 2);
    }
    if (short.length) return;
    if (!good(mine)) return;
    const lv = [...sides.values()].map((e) => e.feas.level), loop = isLoop(teams, moves);
    const base = build ? mine.nextYear / 450 + mine.long / 500 : mine.myPpg + mine.myShort * 0.45 + mine.nextYear / 2200 + mine.long / 1400;
    out.push({ teams, moves, key, label, mode, mine, sides, level: Math.min(...lv) as 2 | 3, loop, score: base + (lv.reduce((x, y) => x + y, 0) / lv.length) * 0.8 - (moves.length - teams.length) * 0.3 - (loop ? 0 : 0.5) });
  };
  /** `recv` has sent `owed` on and has to be paid. With `depth` teams still to add, find who pays, and who pays them. */
  const chain = (recv: TeamInfo, owed: TA[], depth: number, path: number[], moves: Move[], fails: number, key: string, label: string) => {
    if (left <= floor) return; const V = val(owed), inDeal = new Set(moves.map((m) => m.a.id)), w = wantOf(recv);
    if (depth === 0) {
      const teams = [me, ...path];
      if (mode === 'sell') { if (V >= val(selling) * 0.8 && V <= val(selling) * 1.25 && selling.some((a) => w(a))) finish(teams, [...selling.map((a) => ({ a, from: me, to: recv.rid })), ...moves], key, label); return; }
      for (const x of packs(L, V, mineOk.filter((a) => !inDeal.has(a.id) && w(a)), 2)) finish(teams, [...x.map((a) => ({ a, from: me, to: recv.rid })), ...moves], key, label);
      return;
    }
    const cands = [...L.teams.values()].filter((C) => C.rid !== me && !path.includes(C.rid)).map((C) => ({ C, ys: packs(L, V, spare(C).filter((a) => !inDeal.has(a.id) && w(a)), 2, 2) })).filter((x) => x.ys.length)
      .sort((p, q) => Math.abs(val(p.ys[0]) / V - 1) - Math.abs(val(q.ys[0]) / V - 1) + (Number(q.C.dir.side !== recv.dir.side) - Number(p.C.dir.side !== recv.dir.side)) * 0.05).slice(0, beam);
    for (const { C, ys } of cands) for (const y of ys) {
      if (left <= floor) return; const f = fails + (judge(C.rid, recv.rid, y, owed).feas.level < 2 ? 1 : 0); if (f > maxShort) continue; // a short side can be topped up at the end, but only so many
      chain(C, y, depth - 1, [C.rid, ...path], [...y.map((a) => ({ a, from: C.rid, to: recv.rid })), ...moves], f, key, label);
    }
  };

  if (mode === 'sell') {
    const S = selling, target = val(S); if (!S.length) return { rings: [], looked, cut: false };
    const ok = (a: TA) => movable(a) && (a.kind === 'pick' ? ask.back !== 'youth' : ask.back === 'picks' ? false : ask.back === 'youth' || ask.back === 'both' ? (a.age ?? 99) <= 24 : true);
    // who has what I'd want back, best fit first
    const srcs = [...L.teams.values()].filter((Z) => Z.rid !== me).map((Z) => ({ Z, gs: packs(L, target, free(L, Z.list).filter(ok), 2, 2) })).filter((x) => x.gs.length).slice(0, exact ? 8 : size <= 4 ? 6 : 4);
    for (const { Z, gs } of srcs) for (const g of gs) { const key = `sell:${Z.rid}`; if (skip.has(key)) continue; if (exact) floor = Math.max(0, left - Math.ceil((o.budget ?? 1400) / Math.max(1, srcs.length))); chain(Z, g, size - 2, [Z.rid], g.map((a) => ({ a, from: Z.rid, to: me })), 0, key, S.map((a) => a.label).join(' + ')); }
  } else {
    const pos = ask.pos?.length ? ask.pos : M.needs.length ? M.needs.slice(0, 2) : POS, mineWant = wants(M);
    const targets = [...L.teams.values()].filter((T) => T.rid !== me).flatMap((T) => free(L, T.list).filter((a) => (ask.want ? a.id === ask.want : isP(a) && pos.includes(a.pos ?? '') && a.value >= 800 && (build ? (a.age ?? 99) <= 25 : mineWant(a) || (M.dir.side === 'build' && (a.ppg ?? 0) > 8)))).map((t) => ({ t, T })))
      .sort((x, y) => (build ? y.t.value - x.t.value : (y.t.ppg ?? 0) - (x.t.ppg ?? 0))).slice(0, exact ? 10 : size === 3 ? 9 : size === 4 ? 6 : 4);
    for (const { t, T: A } of targets) {
      if (skip.has(t.id) || left <= 0) continue;
      if (!exact && packs(L, t.value, mineOk, 4).some((give) => worth(judge(me, A.rid, give, [t], ask.aim), ask.aim))) { skip.add(t.id); continue; } // two teams are enough
      if (exact) floor = Math.max(0, left - Math.ceil((o.budget ?? 1400) / Math.max(1, targets.length)));
      chain(A, [t], size - 2, [A.rid], [{ a: t, from: A.rid, to: me }], 0, t.id, t.label);
    }
  }
  const seen = new Set<string>(), rings = out.sort((p, q) => q.score - p.score).filter((r) => !seen.has(r.key) && !!seen.add(r.key)).slice(0, o.limit ?? 3);
  return { rings, looked, cut: left <= floor };
}

/** Every deal from three teams up to `upTo`, smallest first: a bigger deal is only looked for when no smaller one gets the same thing. */
export function findMany(L: Lg, me: number, ask: Ask, names: (rid: number) => string, upTo: number, o: { budget?: number; limit?: number } = {}): { bySize: { size: number; rings: Ring[] }[]; looked: number; cut: boolean } {
  const skip = new Set<string>(), bySize: { size: number; rings: Ring[] }[] = [], max = Math.min(upTo, L.teams.size); let looked = 0, cut = false, left = o.budget ?? 4000;
  for (let size = 3; size <= max && left > 0; size++) {
    let rings: Ring[] = [];
    if (size === 3 && !ask.sell?.length) { const t = findTrios(L, me, ask, names, o.limit ?? 3); looked += t.looked; rings = t.trios.map((r) => trioRing(r, me)); for (const r of rings) skip.add(r.key); }
    if (rings.length < (o.limit ?? 3)) { const f = findRings(L, me, ask, names, size, { skip, budget: Math.min(left, size === 3 ? 900 : 1600), limit: (o.limit ?? 3) - rings.length }); looked += f.looked; left -= f.looked; cut = cut || f.cut; rings = [...rings, ...f.rings]; }
    for (const r of rings) skip.add(r.key);
    if (rings.length) bySize.push({ size, rings });
  }
  return { bySize, looked, cut };
}

/** Deals with exactly `size` teams (4.4: the finder's "Teams in the deal" choice). Three-team deals also use the older
 *  three-team search. Unlike findMany, a deal is shown even when fewer teams could get the same thing: it was asked for. */
export function findExact(L: Lg, me: number, ask: Ask, names: (rid: number) => string, size: number, o: { budget?: number; limit?: number } = {}): { rings: Ring[]; looked: number; cut: boolean } {
  const limit = o.limit ?? 4; let rings: Ring[] = [], looked = 0;
  if (size < 3 || size > L.teams.size) return { rings, looked, cut: false };
  if (size === 3 && !ask.sell?.length) { const t = findTrios(L, me, ask, names, limit); looked += t.looked; rings = t.trios.map((r) => trioRing(r, me)); }
  const f = findRings(L, me, ask, names, size, { exact: true, budget: o.budget ?? (size >= 6 ? 7000 : size === 5 ? 4500 : 3000), limit, skip: new Set(rings.map((r) => r.key)) });
  return { rings: [...rings, ...f.rings].slice(0, limit), looked: looked + f.looked, cut: f.cut };
}
