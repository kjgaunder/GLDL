// Rookie mock draft (Dec 2026): practice the GLDL draft against the computer. The pool is what the real draft offers
// (G3): the incoming rookie class (a consensus of public rankings until Sleeper adds the real rookies after the NFL
// draft), every likely keeper cut (the Keeper tracker's own rule) and the best current free agents. Nothing is saved.
import type { PVal } from './values';
import type { SPlayer } from './sleeper';
import type { Prospect } from '../data/prospects2027';
import { isRookie } from './rookie';
import { suggestKeepers } from './keeperRules';
import { playerPositions } from './allData';

export interface PoolPlayer { id: string; name: string; pos: string; from: string; value: number; rookie: boolean; rank?: number; age?: number; pid?: string; lists?: number; cut?: boolean; /** the roster that would likely cut him */ cutRid?: number }
export interface MockSlot { overall: number; label: string; round: number; team: string }
export interface MockPick { overall: number; id: string; mine: boolean; /** better players the computer passed on, when it was four or more */ passed?: number }
export type PoolSource = 'prospects' | 'sleeper' | 'none';
export const FANTASY = new Set(['QB', 'RB', 'WR', 'TE']);
export const LIMIT: Record<string, number> = { QB: 5, K: 3, DEF: 3 }; // D1, active roster only

/** Which rookie list to use: once Sleeper lists the draft class on NFL teams (after the NFL draft in late April),
 *  Sleeper's own rookies; before that, the prospect list, but only for the class that list covers. */
export function poolSource(draftSeason: string, prospectYear: string, sleeperRookies: number): PoolSource {
  if (sleeperRookies >= 20) return 'sleeper';
  return draftSeason === prospectYear ? 'prospects' : 'none';
}

/** Value for the k-th prospect: the k-th most valuable player of last year's rookie class, as the site values them now
 *  (so a rookie is priced on the same scale as everyone else). Falls back to the GLDL pick curve, then a smooth curve. */
export function rookieCurve(vals: Map<string, PVal> | undefined, n: number, pickCurve?: number[]): { values: number[]; basis: 'rookies' | 'picks' | 'rank' } {
  const last = vals ? [...vals.values()].filter((v) => v.rookie && FANTASY.has(v.pos) && v.value > 0).map((v) => v.value).sort((a, b) => b - a) : [];
  const extend = (base: number[]) => Array.from({ length: n }, (_, i) => Math.round(i < base.length ? base[i] : (base[base.length - 1] ?? 1000) * Math.pow(0.96, i - base.length + 1)));
  if (last.length >= 15) return { values: extend(last), basis: 'rookies' };
  const pc = (pickCurve ?? []).filter((x) => x > 0);
  if (pc.length >= 15) return { values: extend(pc), basis: 'picks' };
  // no values loaded: the ranking order only (the page hides these numbers; the shape keeps the computer's
  // quarterback need from outweighing the ranking)
  return { values: Array.from({ length: n }, (_, i) => Math.round(8000 * Math.pow(0.94, i))), basis: 'rank' };
}

export function prospectPool(list: Prospect[], curve: number[]): PoolPlayer[] {
  return list.map((p, i) => ({ id: `prospect:${p.rank}`, name: p.name, pos: p.pos, from: p.school, value: curve[i] ?? 0, rookie: true, rank: p.rank, lists: p.lists }));
}

/** The draft class in Sleeper: players whose first NFL season is the draft season (the shared rookie rule, so last
 *  year's class never counts), on an NFL team, at a fantasy position. */
const classOf = (players: Record<string, SPlayer>, draftSeason: string, nflSeason: string | undefined) =>
  Object.values(players).filter((p) => !!p.team && FANTASY.has(p.position ?? '') && isRookie(p, draftSeason, nflSeason));

/** After the NFL draft: Sleeper's rookies (not on a GLDL roster), by the site's values. */
export function sleeperRookiePool(players: Record<string, SPlayer>, vals: Map<string, PVal>, rostered: Set<string>, draftSeason: string, nflSeason: string | undefined): PoolPlayer[] {
  return classOf(players, draftSeason, nflSeason)
    .filter((p) => !rostered.has(p.player_id))
    .map((p) => ({ id: p.player_id, pid: p.player_id, name: p.full_name ?? `${p.first_name ?? ''} ${p.last_name ?? ''}`.trim(), pos: p.position!, from: p.team!, value: Math.round(vals.get(p.player_id)?.value ?? 0), rookie: true, age: p.age }))
    .filter((p) => p.value > 0).sort((a, b) => b.value - a.value).map((p, i) => ({ ...p, rank: i + 1 }));
}

export function countSleeperRookies(players: Record<string, SPlayer> | undefined, draftSeason: string, nflSeason: string | undefined) {
  return players ? classOf(players, draftSeason, nflSeason).length : 0;
}

type RosterLike = { roster_id: number; players?: string[] | null; reserve?: string[] | null; taxi?: string[] | null };
export interface KeeperPlan { keep: string[]; cut: string[] }

/** Each roster's likely keepers and likely cuts, by the Keeper tracker's own rule (suggestKeepers): its best 20 by
 *  long-term value within the 5-QB limit, IR and taxi included; kickers and defenses are never auto-kept (D1, D2). */
export function keeperPlans(rosters: RosterLike[], vals: Map<string, PVal> | undefined, players?: Record<string, SPlayer>): Map<number, KeeperPlan> {
  // the same position and value lookups as the Keeper tracker (Keepers.tsx), so both pages name the same cuts
  const pos = (id: string) => vals?.get(id)?.pos ?? playerPositions(players, id)[0] ?? (/^[A-Z]{2,3}$/.test(id) ? 'DEF' : '?');
  const dyn = (id: string) => vals?.get(id)?.dyn ?? 0;
  const out = new Map<number, KeeperPlan>();
  for (const r of rosters) {
    const ids = [...new Set([...(r.players ?? []), ...(r.reserve ?? []), ...(r.taxi ?? [])])];
    const { keep, cut } = suggestKeepers(ids, dyn, pos);
    out.set(r.roster_id, { keep, cut });
  }
  return out;
}

/** The free agents shown with the likely cuts: the most valuable players on an NFL team and no GLDL roster. */
export const FREE_AGENT_COUNT = 120;
const DRAFTABLE = (pos: string) => FANTASY.has(pos) || pos === 'K' || pos === 'DEF';

/** Veterans the GLDL draft allows (G3): every likely keeper cut, and the best current free agents. Only players with
 *  a rating above zero (the ones anyone would draft; most kickers and defenses have none), and nobody already in the
 *  rookie pool (after the NFL draft, Sleeper's rookies). */
export function veteranPool(players: Record<string, SPlayer>, vals: Map<string, PVal>, plans: Map<number, KeeperPlan>, rostered: Set<string>, rookieIds: Set<string> = new Set(), faCount = FREE_AGENT_COUNT): PoolPlayer[] {
  const ok = (v: PVal | undefined): v is PVal => !!v && v.value > 0 && DRAFTABLE(v.pos) && !rookieIds.has(v.pid);
  const row = (v: PVal, from: string, cutRid?: number): PoolPlayer => ({
    id: v.pid, pid: v.pid, name: players[v.pid]?.full_name ?? (`${players[v.pid]?.first_name ?? ''} ${players[v.pid]?.last_name ?? ''}`.trim() || (v.pos === 'DEF' ? `${v.pid} defense` : v.pid)),
    pos: v.pos, from, cut: cutRid != null, cutRid, value: Math.round(v.value), rookie: false, age: v.age,
  });
  const cuts: PoolPlayer[] = [];
  for (const [rid, plan] of plans) for (const id of plan.cut) { const v = vals.get(id); if (ok(v)) cuts.push(row(v, v.team ?? players[id]?.team ?? 'No NFL team', rid)); }
  const free = [...vals.values()].filter((v) => ok(v) && !!v.team && !rostered.has(v.pid)).sort((a, b) => b.value - a.value).slice(0, faCount).map((v) => row(v, v.team!));
  return [...cuts, ...free].sort((a, b) => b.value - a.value);
}

export type TeamCount = Record<'QB' | 'K' | 'DEF', number>;
/** How loose the computer is: 0 follows the board, 1 sometimes takes the second or third best, 2 goes off the board
 *  (4.4: reaches a round early, falls for one player, now and then a pick nobody saw coming). true/false still work. */
export type Surprise = boolean | 0 | 1 | 2;
const level = (s: Surprise) => (s === true ? 1 : s === false ? 0 : s);
/** The computer's pick: the best value it can roster, a little extra for a superflex team short on quarterbacks,
 *  kickers and defenses only in the last round. */
export function cpuPick(pool: PoolPlayer[], taken: Set<string>, has: TeamCount, round: number, rounds: number, surprises: Surprise, rng: () => number): PoolPlayer | null {
  const room = (p: PoolPlayer) => !(p.pos in LIMIT) || has[p.pos as keyof TeamCount] < LIMIT[p.pos];
  const ok = pool.filter((p) => !taken.has(p.id) && room(p) && ((p.pos !== 'K' && p.pos !== 'DEF') || round >= rounds));
  const any = ok.length ? ok : pool.filter((p) => !taken.has(p.id) && room(p));
  if (!any.length) return null;
  const adj = (p: PoolPlayer) => p.value * (p.pos === 'QB' && has.QB < 3 ? 1.12 : 1);
  // the class's No. 1 prospect never falls (Kyle, Dec 24, 2026: "even in full chaos Smith is getting taken first"): while
  // he is there and nobody left is worth more, the team on the clock takes him, whatever the surprise setting and
  // whatever it needs at quarterback
  const one = any.find((p) => p.rookie && p.rank === 1);
  if (one && !any.some((p) => p.value > one.value)) return one;
  const board = [...any].sort((a, b) => adj(b) - adj(a)), top = board.slice(0, 3), lv = level(surprises);
  if (!lv || top.length === 1) return top[0];
  const x = rng();
  if (lv === 1) return x < 0.62 ? top[0] : x < 0.87 || top.length < 3 ? top[1] : top[2];
  // chaos: about a third of the picks are the best player there; the rest reach further and further down the board,
  // and about one in thirty is a pick from anywhere in the top seventy
  const from = (n: number) => board[Math.min(board.length - 1, Math.floor(rng() * Math.min(n, board.length)))];
  return x < 0.35 ? top[0] : x < 0.55 ? from(3) : x < 0.75 ? from(8) : x < 0.9 ? from(16) : x < 0.97 ? from(35) : from(70);
}

/** The draft order as numbered slots (the Draft Central board: rounds of picks with their current owners). */
export function slotsFrom(order: { pick: string; current: string }[][], rounds = order.length): MockSlot[] {
  return order.slice(0, rounds).flatMap((round, r) => round.map((p, i) => ({ overall: r * round.length + i + 1, label: p.pick, round: r + 1, team: p.current })));
}

/** Run the computer until the team's next pick (or the end), from the picks so far. */
export function simulate(slots: MockSlot[], picks: MockPick[], me: string, pool: PoolPlayer[], base: (team: string) => TeamCount, rounds: number, surprises: Surprise, rng: () => number, untilMine = true, steps = Infinity): MockPick[] {
  const out = [...picks];
  const byId = new Map(pool.map((p) => [p.id, p]));
  let n = 0;
  while (out.length < slots.length && n++ < steps) {
    const s = slots[out.length];
    if (untilMine && s.team === me) break;
    const taken = new Set(out.map((p) => p.id));
    const has = { ...base(s.team) };
    for (const p of out) if (slots[p.overall - 1]?.team === s.team) { const pos = byId.get(p.id)?.pos; if (pos && pos in has) has[pos as keyof TeamCount]++; }
    const pick = cpuPick(pool, taken, has, s.round, rounds, surprises, rng);
    if (!pick) break;
    // how many better players it passed on (kickers and defenses aside), so the page can call out a reach
    const passed = pool.filter((p) => !taken.has(p.id) && p.pos !== 'K' && p.pos !== 'DEF' && p.value > pick.value).length;
    out.push({ overall: s.overall, id: pick.id, mine: false, ...(passed >= 4 ? { passed } : {}) });
  }
  return out;
}

/** Undo the team's last pick and everything the computer took after it. */
export function undoMine(picks: MockPick[]): MockPick[] {
  const i = picks.map((p) => p.mine).lastIndexOf(true);
  return i < 0 ? picks : picks.slice(0, i);
}

/** How a team's picks compare with the value expected at those slots (the k-th best player in the starting pool). */
export function gradeOf(mine: { overall: number; value: number }[], pool: PoolPlayer[]) {
  const sorted = [...pool].sort((a, b) => b.value - a.value);
  const exp = (n: number) => sorted[n - 1]?.value ?? sorted[sorted.length - 1]?.value ?? 0;
  const rows = mine.map((m) => ({ ...m, expected: exp(m.overall), diff: m.value - exp(m.overall) }));
  const expected = rows.reduce((s, m) => s + m.expected, 0);
  const got = rows.reduce((s, m) => s + m.value, 0);
  const pct = expected > 0 ? (got - expected) / expected : 0;
  const letter = pct >= 0.15 ? 'A' : pct >= 0.05 ? 'B' : pct >= -0.05 ? 'C' : pct >= -0.15 ? 'D' : 'F';
  return { rows, got, expected, diff: got - expected, pct, letter };
}

/** A small seeded random number generator, so a draft can be replayed in tests. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Without values: how many spots earlier (or later) than each pick number the team's players are ranked. */
export function gradeByRank(mine: { overall: number; rank: number }[]) {
  const rows = mine.map((m) => ({ ...m, diff: m.overall - m.rank }));
  const avg = rows.length ? rows.reduce((s, r) => s + r.diff, 0) / rows.length : 0;
  const letter = avg >= 3 ? 'A' : avg >= 1 ? 'B' : avg > -1 ? 'C' : avg > -3 ? 'D' : 'F';
  return { rows, avg, letter };
}
