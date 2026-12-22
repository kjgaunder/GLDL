// Standings replays: the final playoff field for a season, the same field with one result reversed or two
// teams' divisions swapped, and which teams were mathematically eliminated before a week. Hypothetical
// results never leave these functions; official standings always come from the real games.
import { analyze } from './playoffPicture';
import { memoOn } from './memo';
import { DIVISIONAL_FROM, standings, type Game, type SeasonData, type Team } from './model';
import { rulesForSeason } from '../data/seasonRules';

export interface Ctx { sd: SeasonData; reg: Game[]; divisional: boolean; cut: number; byeCut: number; h2h: boolean }
export function ctxFor(sd: SeasonData, games: Game[]): Ctx {
  const divisional = Number(sd.season) >= DIVISIONAL_FROM;
  const cut = divisional ? 3 : sd.league.settings.playoff_teams || 4;
  return { sd, reg: games.filter((g) => g.season === sd.season && g.type === 'regular' && g.final), divisional, cut, byeCut: divisional ? 1 : cut >= 6 ? 2 : 0, h2h: rulesForSeason(sd.season).headToHead };
}

export interface Field { inKeys: Set<string>; byeKeys: Set<string>; seed: Map<string, { rank: number; div: number | null; w: number; l: number; t: number }> }
/** The playoff field from a set of regular-season games (and optionally different divisions). */
export function field(ctx: Ctx, reg: Game[] = ctx.reg, teams: Team[] = ctx.sd.teams): Field {
  const st = standings(teams, reg);
  const rec = new Map<string, { w: number; l: number; t: number }>(teams.map((t) => [t.key, { w: 0, l: 0, t: 0 }]));
  for (const g of reg) { const a = rec.get(g.a.key), b = rec.get(g.b.key); if (!a || !b) continue; if (g.a.points > g.b.points) { a.w++; b.l++; } else if (g.b.points > g.a.points) { b.w++; a.l++; } else { a.t++; b.t++; } }
  const seed = new Map<string, Field['seed'] extends Map<string, infer V> ? V : never>();
  const inKeys = new Set<string>(), byeKeys = new Set<string>();
  if (ctx.divisional) st.divs.forEach((d, i) => d.forEach((r) => { seed.set(r.team.key, { rank: r.rank, div: i + 1, ...rec.get(r.team.key)! }); if (r.rank <= ctx.cut) inKeys.add(r.team.key); if (r.rank <= ctx.byeCut) byeKeys.add(r.team.key); }));
  else st.overall.forEach((r) => { seed.set(r.team.key, { rank: r.rank, div: null, ...rec.get(r.team.key)! }); if (r.rank <= ctx.cut) inKeys.add(r.team.key); if (r.rank <= ctx.byeCut) byeKeys.add(r.team.key); });
  return { inKeys, byeKeys, seed };
}

/** The game with the result reversed: the loser is given the winner's score plus 0.01 (the winner keeps his). */
export function flipped(g: Game): Game {
  if (g.a.points === g.b.points) return g;
  const aWon = g.a.points > g.b.points;
  return aWon ? { ...g, b: { ...g.b, points: g.a.points + 0.01 }, winner: 'b' } : { ...g, a: { ...g.a, points: g.b.points + 0.01 }, winner: 'a' };
}

export interface Change { key: string; before: number; after: number; div: number | null; inBefore: boolean; inAfter: boolean; byeBefore: boolean; byeAfter: boolean }
export function diffFields(a: Field, b: Field): Change[] {
  const out: Change[] = [];
  for (const [k, s] of a.seed) { const t = b.seed.get(k)!; if (!t) continue; if (s.rank !== t.rank || a.inKeys.has(k) !== b.inKeys.has(k) || a.byeKeys.has(k) !== b.byeKeys.has(k)) out.push({ key: k, before: s.rank, after: t.rank, div: s.div, inBefore: a.inKeys.has(k), inAfter: b.inKeys.has(k), byeBefore: a.byeKeys.has(k), byeAfter: b.byeKeys.has(k) }); }
  return out;
}

/** What reversing one regular-season result would have changed in the final field. */
export function ifReversed(ctx: Ctx, g: Game, base: Field = field(ctx)) {
  const alt = field(ctx, ctx.reg.map((x) => (x.id === g.id ? flipped(x) : x)));
  const ch = diffFields(base, alt);
  return { changes: ch, spots: ch.filter((c) => c.inBefore !== c.inAfter).length, byes: ch.filter((c) => c.byeBefore !== c.byeAfter).length };
}

/** Teams mathematically eliminated before `week` (results through week−1 known). Only when every remaining
 *  combination could be checked (16 games or fewer); otherwise null, so nobody is called eliminated by sampling. */
export function eliminatedBefore(ctx: Ctx, week: number, allReg: Game[]): Set<string> | null {
  const regW = (ctx.sd.league.settings.playoff_week_start || 15) - 1;
  const played = allReg.filter((g) => g.weeks[0] < week).map((g) => ({ a: g.a.key, b: g.b.key, aPts: g.a.points, bPts: g.b.points }));
  const remaining = allReg.filter((g) => g.weeks[0] >= week && g.weeks[0] <= regW).map((g) => ({ a: g.a.key, b: g.b.key, week: g.weeks[0] }));
  if (remaining.length > 16) return null;
  const teams = ctx.sd.teams.map((t) => ({ key: t.key, div: ctx.divisional ? t.division ?? 1 : 1, ppg: 100, sd: 20 }));
  const pic = analyze(teams, played, remaining, ctx.cut, ctx.byeCut, ctx.h2h);
  if (!pic.exact) return null;
  return new Set([...pic.share].filter(([, s]) => s === 0).map(([k]) => k));
}

/** The week after which each team was eliminated (null if never, or not knowable exactly). */
export function eliminationWeeks(ctx: Ctx, allReg: Game[]): Map<string, number> {
  return memoOn([ctx.sd, allReg[0]], `elim:${allReg.length}:${allReg.filter((g) => g.final).length}`, () => {
    // A finished regular season never changes (unless a score is corrected, which changes the fingerprint), so
    // its answer is kept on the device and the slow exact check runs once, not on every visit.
    const done = allReg.length > 0 && allReg.every((g) => g.final);
    const key = done ? `gldl.elim.v1:${ctx.sd.season}:${fingerprint(allReg)}` : null;
    if (key) try { const hit = localStorage.getItem(key); if (hit) return new Map(JSON.parse(hit) as [string, number][]); } catch { /* storage blocked */ }
    const res = eliminationWeeksRaw(ctx, allReg);
    if (key) try { localStorage.setItem(key, JSON.stringify([...res])); } catch { /* storage full or blocked */ }
    return res;
  });
}
/** A short hash of every game's teams, week and score. */
function fingerprint(gs: Game[]): string {
  let h = 2166136261;
  const str = gs.map((g) => `${g.weeks.join('.')}:${g.a.key}=${g.a.points}:${g.b.key}=${g.b.points}`).sort().join('|');
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}
function eliminationWeeksRaw(ctx: Ctx, allReg: Game[]): Map<string, number> {
  const regW = (ctx.sd.league.settings.playoff_week_start || 15) - 1;
  const out = new Map<string, number>();
  for (let w = 2; w <= regW + 1; w++) {
    const e = eliminatedBefore(ctx, w, allReg); if (!e) continue;
    for (const k of e) if (!out.has(k)) out.set(k, w - 1);
  }
  return out;
}

/** Division standings with two teams' divisions swapped (records and head-to-head stay as played). */
export function swapDivisions(ctx: Ctx, a: string, b: string, reg: Game[] = ctx.reg): Field {
  const da = ctx.sd.teams.find((t) => t.key === a)?.division ?? null, db = ctx.sd.teams.find((t) => t.key === b)?.division ?? null;
  const teams = ctx.sd.teams.map((t) => (t.key === a ? { ...t, division: db } : t.key === b ? { ...t, division: da } : t));
  return field(ctx, reg, teams);
}
